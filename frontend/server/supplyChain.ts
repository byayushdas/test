import crypto from 'crypto';
import Razorpay from 'razorpay';
import { supabaseAdmin } from '../lib/supabaseServer';
import type {
  BatchStatus,
  DeliveryStatus,
  SupplyChainStage,
  TableRow,
  UserRole,
} from '../types/database';
import {
  AADHAAR_PARTIAL_DIGITS_RE,
  MAX_AADHAAR_PDF_BYTES,
  MAX_PROFILE_PHOTO_BYTES,
  extractBranchCodeFromIfsc,
  isValidAadhaarNumber,
  isValidIndianAccountNumber,
  isValidIndianIfsc,
  sanitizeAccountNumberInput,
  sanitizeAadhaarInput,
  sanitizeIfscInput,
} from '../utils/profileValidation';
import {
  BankAccountRepo,
  BatchEventRepo,
  BatchLineageRepo,
  BatchRepo,
  DistributorProfileRepo,
  FarmerProfileRepo,
  FinancialTransactionRepo,
  KycRecordRepo,
  OrderRepo,
  OrderStatusHistoryRepo,
  PaymentRepo,
  ProcessorProfileRepo,
  ProductRepo,
  ProfileRepo,
  RetailerProfileRepo,
} from './dbModels';

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ROLE_PREFIX: Record<string, string> = {
  FARMER: 'S2S-FRM-',
  PROCESSOR: 'S2S-PRC-',
  DISTRIBUTOR: 'S2S-DST-',
  RETAILER: 'S2S-RET-',
};

const BATCH_STATUS_DISPLAY: Record<string, string> = {
  UNLISTED: 'Unlisted',
  LISTED: 'Listed',
  IN_STOCK: 'In Stock',
  DISPATCHED: 'Dispatched',
  SOLD: 'Sold',
  ARCHIVED: 'Archived',
  MERGED: 'Merged',
};

const BATCH_STATUS_SQL: Record<string, BatchStatus> = {
  Unlisted: 'UNLISTED',
  UNLISTED: 'UNLISTED',
  Listed: 'LISTED',
  LISTED: 'LISTED',
  'In Stock': 'IN_STOCK',
  IN_STOCK: 'IN_STOCK',
  Dispatched: 'DISPATCHED',
  DISPATCHED: 'DISPATCHED',
  Sold: 'SOLD',
  SOLD: 'SOLD',
  Archived: 'ARCHIVED',
  ARCHIVED: 'ARCHIVED',
  Merged: 'MERGED',
  MERGED: 'MERGED',
};

export function toDisplayBatchStatus(status?: string | null): string {
  return (status && BATCH_STATUS_DISPLAY[status]) || status || 'Unlisted';
}

export function toSqlBatchStatus(status?: string | null): BatchStatus {
  return (status && BATCH_STATUS_SQL[status]) || 'UNLISTED';
}

export function toDisplayKycStatus(status?: string | null): string {
  if (status === 'VERIFIED') return 'Verified';
  if (status === 'REJECTED') return 'Rejected';
  return 'Pending Verification';
}

export function toSqlKycStatus(status?: string | null): 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED' {
  const norm = String(status || '').toUpperCase();
  if (norm === 'VERIFIED' || norm === 'APPROVED') return 'VERIFIED';
  if (norm === 'REJECTED') return 'REJECTED';
  return 'PENDING_VERIFICATION';
}

export function getRazorpayClient() {
  const keyId = process.env.RAZORPAY_KEY_ID || 'rzp_test_TAwi9UQj2Q7wP5';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || 'j41TrOzQZEd9WL9Mmu6oYahb';
  return {
    keyId,
    keySecret,
    client: new Razorpay({ key_id: keyId, key_secret: keySecret }),
  };
}

export function verifyRazorpaySignature(
  orderId?: string | null,
  paymentId?: string | null,
  signature?: string | null
): boolean {
  const { keySecret } = getRazorpayClient();
  if (!orderId || !signature || !keySecret) return true;
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return expected === signature;
}

export async function resolveUser(idOrUniqueId?: string | null): Promise<TableRow<'profiles'> | null> {
  if (!idOrUniqueId) return null;
  if (UUID_RE.test(String(idOrUniqueId))) {
    return ProfileRepo.findById(String(idOrUniqueId));
  }
  return ProfileRepo.findByUniqueId(String(idOrUniqueId));
}

export async function generateUniqueId(role: UserRole | string): Promise<string> {
  const normalizedRole = String(role || 'FARMER').toUpperCase() as UserRole;
  const prefix = ROLE_PREFIX[normalizedRole] || 'S2S-USR-';

  const { data } = await supabaseAdmin
    .from('profiles')
    .select('unique_id')
    .eq('role', normalizedRole)
    .not('unique_id', 'is', null)
    .order('unique_id', { ascending: false })
    .limit(1);

  let nextNum = 1;
  const lastUniqueId = data?.[0]?.unique_id;
  if (lastUniqueId) {
    const match = lastUniqueId.match(/(\d+)$/);
    if (match) nextNum = parseInt(match[1], 10) + 1;
  }

  return `${prefix}${String(nextNum).padStart(4, '0')}`;
}

export class ProfileValidationError extends Error {
  statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = 'ProfileValidationError';
  }
}

const KYC_BUCKET = process.env.SUPABASE_KYC_BUCKET || 'kyc-documents';

async function resolveKycPdfUrl(storedPath?: string | null): Promise<string> {
  if (!storedPath) return '';
  if (/^https?:\/\//i.test(storedPath)) return storedPath;
  const { data, error } = await supabaseAdmin.storage
    .from(KYC_BUCKET)
    .createSignedUrl(storedPath, 3600);
  if (error || !data?.signedUrl) return '';
  return data.signedUrl;
}

export async function getFullProfile(idOrUniqueId: string) {
  const profile = await resolveUser(idOrUniqueId);
  if (!profile) return null;

  let roleProfile: any = null;
  if (profile.role === 'FARMER') roleProfile = await FarmerProfileRepo.findByUserId(profile.id);
  else if (profile.role === 'PROCESSOR') roleProfile = await ProcessorProfileRepo.findByUserId(profile.id);
  else if (profile.role === 'DISTRIBUTOR') roleProfile = await DistributorProfileRepo.findByUserId(profile.id);
  else if (profile.role === 'RETAILER') roleProfile = await RetailerProfileRepo.findByUserId(profile.id);

  const [kycRecord, bankAccounts] = await Promise.all([
    KycRecordRepo.findLatestByUserId(profile.id),
    BankAccountRepo.findByUserId(profile.id),
  ]);

  const primaryBank = bankAccounts.find((b) => b.is_primary) || bankAccounts[0] || null;
  const displayKycStatus = toDisplayKycStatus(kycRecord?.kyc_status);
  const aadhaarPdfUrl = await resolveKycPdfUrl(kycRecord?.aadhaar_pdf_path);

  const farmDetails =
    profile.role === 'FARMER' && roleProfile
      ? {
          farmName: roleProfile.farm_name || '',
          farmLocation: roleProfile.farm_location || '',
          formattedAddress: roleProfile.formatted_address || '',
          googlePlaceId: roleProfile.google_place_id || '',
          latitude: roleProfile.latitude ?? undefined,
          longitude: roleProfile.longitude ?? undefined,
          totalLandArea:
            roleProfile.total_land_area != null ? String(roleProfile.total_land_area) : '',
          mainCultivatedCrops: roleProfile.main_cultivated_crops || [],
          farmingPractice: roleProfile.farming_practice || '',
        }
      : undefined;

  const processorDetails =
    profile.role === 'PROCESSOR' && roleProfile
      ? {
          facilityName: roleProfile.facility_name || '',
          facilityLocation: roleProfile.facility_location || '',
          formattedAddress: roleProfile.formatted_address || '',
          googlePlaceId: roleProfile.google_place_id || '',
          latitude: roleProfile.latitude ?? undefined,
          longitude: roleProfile.longitude ?? undefined,
          processingCapacity:
            roleProfile.processing_capacity != null ? String(roleProfile.processing_capacity) : '',
          mainProcessedProducts: roleProfile.main_processed_products || '',
          complianceStandards: roleProfile.compliance_standards || '',
        }
      : undefined;

  const distributorDetails =
    profile.role === 'DISTRIBUTOR' && roleProfile
      ? {
          companyName: roleProfile.company_name || '',
          location: roleProfile.location || '',
          formattedAddress: roleProfile.formatted_address || '',
          googlePlaceId: roleProfile.google_place_id || '',
          latitude: roleProfile.latitude ?? undefined,
          longitude: roleProfile.longitude ?? undefined,
          storageCapacity:
            roleProfile.storage_capacity != null ? String(roleProfile.storage_capacity) : '',
          operatingFacilities: roleProfile.operating_facilities || '',
          transportFleet: roleProfile.transport_fleet || '',
        }
      : undefined;

  const retailerDetails =
    profile.role === 'RETAILER' && roleProfile
      ? {
          storeName: roleProfile.store_name || '',
          storeLocation: roleProfile.store_location || '',
          formattedAddress: roleProfile.formatted_address || '',
          googlePlaceId: roleProfile.google_place_id || '',
          latitude: roleProfile.latitude ?? undefined,
          longitude: roleProfile.longitude ?? undefined,
          shelfCapacity:
            roleProfile.shelf_capacity != null ? String(roleProfile.shelf_capacity) : '',
          storeTypeFocus: roleProfile.store_type_focus || '',
          employeeCount:
            roleProfile.employee_count != null ? String(roleProfile.employee_count) : '',
        }
      : undefined;

  const aadhaarMasked = kycRecord?.aadhaar_last4 ? `XXXX-XXXX-${kycRecord.aadhaar_last4}` : '';

  const kycDetails = kycRecord
    ? {
        aadhaarNumber: aadhaarMasked,
        aadhaarMasked,
        aadhaarLast4: kycRecord.aadhaar_last4 || '',
        aadhaarPdfPath: kycRecord.aadhaar_pdf_path || '',
        aadhaarPdfUrl,
        aadhaarPdfSizeBytes: kycRecord.aadhaar_pdf_size_bytes ?? null,
        kycStatus: displayKycStatus,
        rejectionReason: kycRecord.rejection_reason || '',
        verificationDate: kycRecord.verification_date || null,
      }
    : { kycStatus: 'Pending Verification' };

  const bankDetails = primaryBank
    ? {
        bankName: primaryBank.bank_name || '',
        accountHolderName: primaryBank.account_holder_name || '',
        accountNumber: primaryBank.account_number_encrypted || '',
        ifscCode: primaryBank.ifsc_code || '',
        branchCode: primaryBank.branch_code || extractBranchCodeFromIfsc(primaryBank.ifsc_code || ''),
        branchLocation: primaryBank.branch_location || '',
      }
    : undefined;

  return {
    _id: profile.id,
    id: profile.id,
    name: profile.name,
    email: profile.email,
    role: profile.role,
    roleId: profile.unique_id,
    uniqueId: profile.unique_id,
    profileImage: profile.profile_photo_url || '',
    profilePhoto: profile.profile_photo_url || '',
    profilePhotoSizeBytes: profile.profile_photo_size_bytes ?? null,
    averageRating: Number(profile.average_rating || 0),
    reviewCount: profile.review_count || 0,
    kycStatus: displayKycStatus,
    farmDetails,
    processorDetails,
    distributorDetails,
    retailerDetails,
    kycDetails,
    bankDetails,
    ...(farmDetails || {}),
    ...(processorDetails || {}),
    ...(distributorDetails || {}),
    ...(retailerDetails || {}),
    regDate: profile.created_at,
    createdAt: profile.created_at,
    updatedAt: profile.updated_at,
  };
}

function sanitizeStorageField(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed || trimmed.startsWith('data:')) return '';
  return trimmed;
}

function parseOptionalNumber(val: unknown): number | null {
  if (val === undefined || val === null || val === '') return null;
  const num = parseFloat(String(val).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(num) ? num : null;
}

function parseOptionalInt(val: unknown): number | null {
  if (val === undefined || val === null || val === '') return null;
  const num = parseInt(String(val).replace(/[^0-9-]/g, ''), 10);
  return Number.isFinite(num) ? num : null;
}

export async function updateFullProfile(idOrUniqueId: string, updateData: Record<string, any>) {
  const profile = await resolveUser(idOrUniqueId);
  if (!profile) return null;

  const profileUpdates: Record<string, any> = {};
  if (typeof updateData.name === 'string') {
    profileUpdates.name = updateData.name.trim();
  }

  const incomingPhoto = updateData.profileImage ?? updateData.profilePhoto;
  if (incomingPhoto !== undefined) {
    if (typeof incomingPhoto === 'string' && incomingPhoto.startsWith('data:')) {
      throw new ProfileValidationError(
        'Profile photo must be uploaded via /api/users/upload before saving.'
      );
    }
    const cleanPhoto = sanitizeStorageField(incomingPhoto);
    profileUpdates.profile_photo_url = cleanPhoto || null;
  }

  if (updateData.profilePhotoSizeBytes !== undefined && updateData.profilePhotoSizeBytes !== null) {
    const sizeBytes = Number(updateData.profilePhotoSizeBytes);
    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_PROFILE_PHOTO_BYTES) {
      throw new ProfileValidationError('Profile photo must not exceed 1 MB.');
    }
    profileUpdates.profile_photo_size_bytes = Math.trunc(sizeBytes);
  } else if (profileUpdates.profile_photo_url === null) {
    profileUpdates.profile_photo_size_bytes = null;
  }

  if (Object.keys(profileUpdates).length > 0) {
    await ProfileRepo.updateById(profile.id, profileUpdates);
  }

  if (profile.role === 'FARMER' && updateData.farmDetails) {
    const f = updateData.farmDetails;
    const crops = Array.isArray(f.mainCultivatedCrops)
      ? f.mainCultivatedCrops
      : typeof f.mainCultivatedCrops === 'string'
        ? f.mainCultivatedCrops
            .split(',')
            .map((s: string) => s.trim())
            .filter(Boolean)
        : undefined;

    await FarmerProfileRepo.upsertByUserId({
      user_id: profile.id,
      ...(f.farmName !== undefined && { farm_name: f.farmName }),
      ...(f.farmLocation !== undefined && { farm_location: f.farmLocation }),
      ...(f.formattedAddress !== undefined && { formatted_address: f.formattedAddress || null }),
      ...(f.googlePlaceId !== undefined && { google_place_id: f.googlePlaceId || null }),
      ...(f.latitude !== undefined && { latitude: parseOptionalNumber(f.latitude) }),
      ...(f.longitude !== undefined && { longitude: parseOptionalNumber(f.longitude) }),
      ...(f.totalLandArea !== undefined && {
        total_land_area: parseOptionalNumber(f.totalLandArea),
      }),
      ...(crops !== undefined && { main_cultivated_crops: crops }),
      ...(f.farmingPractice !== undefined && { farming_practice: f.farmingPractice }),
    });
  } else if (profile.role === 'PROCESSOR' && updateData.processorDetails) {
    const p = updateData.processorDetails;
    await ProcessorProfileRepo.upsertByUserId({
      user_id: profile.id,
      ...(p.facilityName !== undefined && { facility_name: p.facilityName }),
      ...(p.facilityLocation !== undefined && { facility_location: p.facilityLocation }),
      ...(p.formattedAddress !== undefined && { formatted_address: p.formattedAddress || null }),
      ...(p.googlePlaceId !== undefined && { google_place_id: p.googlePlaceId || null }),
      ...(p.latitude !== undefined && { latitude: parseOptionalNumber(p.latitude) }),
      ...(p.longitude !== undefined && { longitude: parseOptionalNumber(p.longitude) }),
      ...(p.processingCapacity !== undefined && {
        processing_capacity: parseOptionalNumber(p.processingCapacity),
      }),
      ...(p.mainProcessedProducts !== undefined && {
        main_processed_products: p.mainProcessedProducts,
      }),
      ...(p.complianceStandards !== undefined && {
        compliance_standards: p.complianceStandards,
      }),
    });
  } else if (profile.role === 'DISTRIBUTOR' && updateData.distributorDetails) {
    const d = updateData.distributorDetails;
    await DistributorProfileRepo.upsertByUserId({
      user_id: profile.id,
      ...(d.companyName !== undefined && { company_name: d.companyName }),
      ...(d.location !== undefined && { location: d.location }),
      ...(d.formattedAddress !== undefined && { formatted_address: d.formattedAddress || null }),
      ...(d.googlePlaceId !== undefined && { google_place_id: d.googlePlaceId || null }),
      ...(d.latitude !== undefined && { latitude: parseOptionalNumber(d.latitude) }),
      ...(d.longitude !== undefined && { longitude: parseOptionalNumber(d.longitude) }),
      ...(d.storageCapacity !== undefined && {
        storage_capacity: parseOptionalNumber(d.storageCapacity),
      }),
      ...(d.operatingFacilities !== undefined && {
        operating_facilities: d.operatingFacilities,
      }),
      ...(d.transportFleet !== undefined && { transport_fleet: d.transportFleet }),
    });
  } else if (profile.role === 'RETAILER' && updateData.retailerDetails) {
    const r = updateData.retailerDetails;
    await RetailerProfileRepo.upsertByUserId({
      user_id: profile.id,
      ...(r.storeName !== undefined && { store_name: r.storeName }),
      ...(r.storeLocation !== undefined && { store_location: r.storeLocation }),
      ...(r.formattedAddress !== undefined && { formatted_address: r.formattedAddress || null }),
      ...(r.googlePlaceId !== undefined && { google_place_id: r.googlePlaceId || null }),
      ...(r.latitude !== undefined && { latitude: parseOptionalNumber(r.latitude) }),
      ...(r.longitude !== undefined && { longitude: parseOptionalNumber(r.longitude) }),
      ...(r.shelfCapacity !== undefined && {
        shelf_capacity: parseOptionalNumber(r.shelfCapacity),
      }),
      ...(r.storeTypeFocus !== undefined && { store_type_focus: r.storeTypeFocus }),
      ...(r.employeeCount !== undefined && {
        employee_count: parseOptionalInt(r.employeeCount),
      }),
    });
  }

  if (updateData.kycDetails) {
    const k = updateData.kycDetails;
    const rawAadhaar = String(k.aadhaarNumber || '').trim();
    const isMaskedAadhaar = /X/i.test(rawAadhaar);

    let digitsOnly = '';
    if (rawAadhaar && !isMaskedAadhaar) {
      if (/[^0-9]/.test(rawAadhaar)) {
        throw new ProfileValidationError('Aadhaar number must contain digits only.');
      }
      if (rawAadhaar.length > 12) {
        throw new ProfileValidationError('Aadhaar number must be at most 12 digits.');
      }
      digitsOnly = sanitizeAadhaarInput(rawAadhaar);
      if (digitsOnly && !AADHAAR_PARTIAL_DIGITS_RE.test(digitsOnly)) {
        throw new ProfileValidationError('Invalid Aadhaar number format.');
      }
    }

    const existingKyc = await KycRecordRepo.findLatestByUserId(profile.id);
    const pdfPathInput = k.aadhaarPdfPath ?? k.aadhaarPdf;
    if (typeof pdfPathInput === 'string' && pdfPathInput.startsWith('data:')) {
      throw new ProfileValidationError('Aadhaar PDF must be uploaded before saving.');
    }

    const cleanPdfPath = sanitizeStorageField(pdfPathInput);
    if (cleanPdfPath && !cleanPdfPath.toLowerCase().includes('.pdf')) {
      throw new ProfileValidationError('Aadhaar KYC document must be a PDF file.');
    }

    if (k.aadhaarPdfSizeBytes !== undefined && k.aadhaarPdfSizeBytes !== null) {
      const pdfBytes = Number(k.aadhaarPdfSizeBytes);
      if (!Number.isFinite(pdfBytes) || pdfBytes <= 0 || pdfBytes > MAX_AADHAAR_PDF_BYTES) {
        throw new ProfileValidationError('Aadhaar PDF must not exceed 2 MB.');
      }
    }

    if (k.submitKyc) {
      const finalAadhaar = digitsOnly || existingKyc?.aadhaar_number_encrypted || '';
      const finalPdf = cleanPdfPath || existingKyc?.aadhaar_pdf_path || '';
      if (!isValidAadhaarNumber(finalAadhaar)) {
        throw new ProfileValidationError('Please enter a valid 12-digit numeric Aadhaar number.');
      }
      if (!finalPdf) {
        throw new ProfileValidationError('Please upload your Aadhaar PDF (max 2 MB) for verification.');
      }
    }

    const last4 = digitsOnly.length >= 4 ? digitsOnly.slice(-4) : undefined;
    const kycPayload = {
      user_id: profile.id,
      ...(digitsOnly && { aadhaar_number_encrypted: digitsOnly }),
      ...(last4 && { aadhaar_last4: last4 }),
      ...(pdfPathInput !== undefined && { aadhaar_pdf_path: cleanPdfPath || null }),
      ...(k.aadhaarPdfSizeBytes !== undefined && {
        aadhaar_pdf_size_bytes: k.aadhaarPdfSizeBytes ? Math.trunc(Number(k.aadhaarPdfSizeBytes)) : null,
      }),
      ...(k.kycStatus !== undefined && { kyc_status: toSqlKycStatus(k.kycStatus) }),
      ...(k.rejectionReason !== undefined && { rejection_reason: k.rejectionReason }),
    };

    if (existingKyc) {
      await KycRecordRepo.updateById(existingKyc.id, kycPayload);
    } else if (digitsOnly || cleanPdfPath || k.kycStatus !== undefined) {
      await KycRecordRepo.create(kycPayload);
    }
  }

  if (updateData.bankDetails) {
    const b = updateData.bankDetails;
    const rawAcc = b.accountNumber !== undefined ? String(b.accountNumber).trim() : undefined;
    const rawIfsc = b.ifscCode !== undefined ? String(b.ifscCode).trim() : undefined;

    let cleanAcc: string | undefined;
    if (rawAcc !== undefined && rawAcc !== '') {
      if (/[^0-9]/.test(rawAcc)) {
        throw new ProfileValidationError('Bank account number must contain digits only.');
      }
      cleanAcc = sanitizeAccountNumberInput(rawAcc);
      if (!isValidIndianAccountNumber(cleanAcc)) {
        throw new ProfileValidationError(
          'Invalid Indian bank account number. Must be 9 to 18 digits.'
        );
      }
    } else if (rawAcc === '') {
      cleanAcc = '';
    }

    let cleanIfsc: string | undefined;
    if (rawIfsc !== undefined && rawIfsc !== '') {
      cleanIfsc = sanitizeIfscInput(rawIfsc);
      if (!isValidIndianIfsc(cleanIfsc)) {
        throw new ProfileValidationError(
          'Invalid Indian IFSC code. Expected 11 characters (e.g. SBIN0001234).'
        );
      }
    } else if (rawIfsc === '') {
      cleanIfsc = '';
    }

    const derivedBranchCode =
      b.branchCode !== undefined
        ? String(b.branchCode).trim().toUpperCase() || null
        : cleanIfsc
          ? extractBranchCodeFromIfsc(cleanIfsc) || null
          : undefined;

    const existingBanks = await BankAccountRepo.findByUserId(profile.id);
    const primaryBank = existingBanks.find((acc) => acc.is_primary) || existingBanks[0];

    const bankPayload = {
      user_id: profile.id,
      ...(b.bankName !== undefined && { bank_name: b.bankName || null }),
      ...(b.accountHolderName !== undefined && {
        account_holder_name: b.accountHolderName || null,
      }),
      ...(cleanAcc !== undefined && { account_number_encrypted: cleanAcc || null }),
      ...(cleanIfsc !== undefined && { ifsc_code: cleanIfsc || null }),
      ...(derivedBranchCode !== undefined && { branch_code: derivedBranchCode }),
      ...(b.branchLocation !== undefined && { branch_location: b.branchLocation || null }),
      is_primary: true,
    };

    if (primaryBank) {
      await BankAccountRepo.updateById(primaryBank.id, bankPayload);
    } else if (
      b.bankName ||
      b.accountHolderName ||
      cleanAcc ||
      cleanIfsc ||
      b.branchLocation
    ) {
      await BankAccountRepo.create(bankPayload);
    }
  }

  return getFullProfile(profile.id);
}

export async function findOrCreateProduct(
  productName: string,
  category = 'General',
  unit = 'kg'
): Promise<TableRow<'products'>> {
  const cleanName = String(productName || '').trim();
  const cleanCategory = String(category || 'General').trim();

  const { data: existing, error: findErr } = await supabaseAdmin
    .from('products')
    .select('*')
    .ilike('product_name', cleanName)
    .ilike('category', cleanCategory)
    .limit(1)
    .maybeSingle();

  if (findErr) throw findErr;
  if (existing) return existing;

  return ProductRepo.create({
    product_name: cleanName,
    category: cleanCategory,
    unit: unit || 'kg',
  });
}

export async function resolveBatch(idOrBatchCode?: string | null): Promise<any | null> {
  if (!idOrBatchCode) return null;
  const col = UUID_RE.test(String(idOrBatchCode)) ? 'id' : 'batch_code';
  const { data, error } = await supabaseAdmin
    .from('batches')
    .select('*, product:products(*), owner:profiles!batches_current_owner_id_fkey(id, name, unique_id, role)')
    .eq(col, String(idOrBatchCode))
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function resolveOrder(idOrOrderNumber?: string | null): Promise<any | null> {
  if (!idOrOrderNumber) return null;
  const col = UUID_RE.test(String(idOrOrderNumber)) ? 'id' : 'order_number';
  const { data, error } = await supabaseAdmin
    .from('orders')
    .select(
      `
      *,
      buyer:profiles!orders_buyer_id_fkey(id, name, role, unique_id),
      seller:profiles!orders_seller_id_fkey(id, name, role, unique_id),
      items:order_items(*, batch:batches(*, product:products(*))),
      payments(*)
      `
    )
    .eq(col, String(idOrOrderNumber))
    .maybeSingle();

  if (error) throw error;
  return data;
}

export function formatBatch(
  b: any,
  extras: {
    parentLinks?: TableRow<'batch_lineage'>[];
    childLinks?: TableRow<'batch_lineage'>[];
    procRecord?: TableRow<'processing_records'> | null;
    events?: TableRow<'batch_events'>[];
  } = {}
) {
  const product = b.product || {};
  const parentLinks = extras.parentLinks || [];
  const childLinks = extras.childLinks || [];
  const procRecord = extras.procRecord || null;
  const events = extras.events || [];

  const createdEvent = events.find(
    (e) => e.event_type === 'CREATED' || e.event_type === 'DELIVERED'
  );
  const soldEvent = events.find((e) => e.event_type === 'SOLD' || e.event_type === 'DISPATCHED');
  const eventMeta = (createdEvent?.event_details as Record<string, any>) || {};
  const metaWithItemType =
    (events.find((e) => (e.event_details as any)?.itemType)?.event_details as Record<string, any>) ||
    eventMeta;

  const parentIds = parentLinks.map((l) => l.parent_batch_id);
  const consumedQuantity = Number(b.quantity) - Number(b.remaining_quantity);

  let processingStatus: string | undefined;
  if (b.stage === 'PROCESSOR') {
    processingStatus =
      Number(b.remaining_quantity) <= 0
        ? 'Fully Processed'
        : consumedQuantity > 0
          ? 'Sent for Processing'
          : 'Available for Processing';
  } else if (b.stage === 'DISTRIBUTOR') {
    processingStatus =
      Number(b.remaining_quantity) <= 0
        ? 'Fully Distributed'
        : consumedQuantity > 0
          ? 'Sent for Distribution'
          : 'Available for Distribution';
  }

  const itemType =
    metaWithItemType.itemType ||
    (b.stage === 'FARMER'
      ? 'RAW'
      : b.stage === 'PROCESSOR'
        ? 'PROCESSED'
        : b.stage === 'DISTRIBUTOR'
          ? 'DISTRIBUTED'
          : 'RETAIL');

  const soldMeta = (soldEvent?.event_details as Record<string, any>) || {};

  return {
    _id: b.id,
    id: b.id,
    batchId: b.batch_code,
    batchCode: b.batch_code,
    batchType: b.batch_type || 'ORIGINAL',
    stage: b.stage,
    itemType,
    originFarmerId: b.origin_farmer_id || undefined,
    originFarmLocation: b.origin_farm_location || undefined,
    cropVariety: b.crop_variety || undefined,
    cultivationDate: b.cultivation_date || undefined,
    qualityGrade: b.quality_grade || undefined,
    certificationDetails: b.certification_details || {},
    farmerId: b.stage === 'FARMER' ? b.current_owner_id : b.origin_farmer_id || undefined,
    processorId: b.stage === 'PROCESSOR' ? b.current_owner_id : undefined,
    distributorId: b.stage === 'DISTRIBUTOR' ? b.current_owner_id : undefined,
    retailerId: b.stage === 'RETAILER' ? b.current_owner_id : undefined,
    roleId: b.owner?.unique_id || '',
    ownerName: b.owner?.name || undefined,
    cropName: product.product_name || '',
    productName: product.product_name || '',
    category: product.category || 'General',
    unit: product.unit || 'kg',
    quantity: Number(b.remaining_quantity),
    totalQuantity: Number(b.quantity),
    originalQuantity: Number(b.original_quantity ?? b.quantity),
    remainingStock: Number(b.remaining_quantity),
    consumedQuantity: Math.max(0, consumedQuantity),
    pricePerKg: Number(b.price_per_unit),
    pricePerUnit: Number(b.price_per_unit),
    harvestDate: b.harvest_date,
    processingDate: procRecord?.processing_date || b.created_at,
    date: b.harvest_date || b.created_at,
    cropImage: b.image_path,
    productImage: b.image_path,
    qrCode: b.qr_code_path,
    qrCodeUrl: b.qr_code_path,
    traceUrl: b.trace_url,
    status: toDisplayBatchStatus(b.status),
    rawStatus: b.status,
    processingStatus: eventMeta.processingStatus || processingStatus,
    processingQuantity: procRecord ? Number(procRecord.processing_quantity) : 0,
    processingInputQuantity: procRecord?.input_quantity ? Number(procRecord.input_quantity) : undefined,
    processingLoss: procRecord?.processing_loss ? Number(procRecord.processing_loss) : 0,
    processingHistory: childLinks.map((c) => ({
      processedBatchId: c.child_batch_id,
      quantityUsed: Number(c.quantity_used),
      date: c.created_at,
    })),
    parentRawBatchId: parentIds[0] || null,
    parentRawBatchIds: parentIds,
    parentProcessedBatchId: parentIds[0] || null,
    parentProcessedBatchIds: parentIds,
    parentDistBatchId: parentIds[0] || null,
    parentDistBatchIds: parentIds,
    originDetails: eventMeta.originDetails || {},
    soldTo: soldMeta.buyerName || undefined,
    soldDate: soldEvent?.event_timestamp || undefined,
    totalSaleValue: soldMeta.totalAmount || undefined,
    createdAt: b.created_at,
    updatedAt: b.updated_at,
  };
}

export async function enrichBatchesWithLineage(batches: any[]) {
  if (!batches || batches.length === 0) return [];
  const batchIds = batches.map((b) => b.id);

  const [{ data: parentLinks }, { data: childLinks }, { data: procRecords }, { data: events }] =
    await Promise.all([
      supabaseAdmin.from('batch_lineage').select('*').in('child_batch_id', batchIds),
      supabaseAdmin.from('batch_lineage').select('*').in('parent_batch_id', batchIds),
      supabaseAdmin.from('processing_records').select('*').in('output_batch_id', batchIds),
      supabaseAdmin
        .from('batch_events')
        .select('*')
        .in('batch_id', batchIds)
        .order('event_timestamp', { ascending: false }),
    ]);

  const parentsByChild: Record<string, TableRow<'batch_lineage'>[]> = {};
  (parentLinks || []).forEach((l) => {
    if (!parentsByChild[l.child_batch_id]) parentsByChild[l.child_batch_id] = [];
    parentsByChild[l.child_batch_id].push(l);
  });

  const childrenByParent: Record<string, TableRow<'batch_lineage'>[]> = {};
  (childLinks || []).forEach((l) => {
    if (!childrenByParent[l.parent_batch_id]) childrenByParent[l.parent_batch_id] = [];
    childrenByParent[l.parent_batch_id].push(l);
  });

  const procByBatch: Record<string, TableRow<'processing_records'>> = {};
  (procRecords || []).forEach((r) => {
    procByBatch[r.output_batch_id] = r;
  });

  const eventsByBatch: Record<string, TableRow<'batch_events'>[]> = {};
  (events || []).forEach((e) => {
    if (!eventsByBatch[e.batch_id]) eventsByBatch[e.batch_id] = [];
    eventsByBatch[e.batch_id].push(e);
  });

  return batches.map((b) =>
    formatBatch(b, {
      parentLinks: parentsByChild[b.id] || [],
      childLinks: childrenByParent[b.id] || [],
      procRecord: procByBatch[b.id] || null,
      events: eventsByBatch[b.id] || [],
    })
  );
}

export function formatOrder(o: any) {
  const firstItem = o.items?.[0] || null;
  const batch = firstItem?.batch || null;
  const product = batch?.product || null;
  const payment = o.payments?.[0] || null;

  return {
    _id: o.id,
    id: o.id,
    orderNumber: o.order_number,
    buyerId: o.buyer_id,
    buyerName: o.buyer?.name || 'Buyer',
    buyerRole: o.buyer?.role || '',
    buyerRoleId: o.buyer?.unique_id || '',
    sellerId: o.seller_id,
    sellerName: o.seller?.name || 'Seller',
    sellerRole: o.seller?.role || '',
    sellerRoleId: o.seller?.unique_id || '',
    batchId: firstItem?.batch_id || null,
    batchCode: batch?.batch_code || null,
    cropName: product?.product_name || 'Crop Batch',
    quantityKg: firstItem ? Number(firstItem.quantity) : 0,
    pricePerUnit: firstItem ? Number(firstItem.price_per_unit) : 0,
    totalAmount: Number(o.total_amount || 0),
    deliveryAddress: o.delivery_address,
    deliveryDate: o.delivery_date,
    deliveryStatus: o.delivery_status as DeliveryStatus,
    escrowStatus: o.escrow_status,
    paymentMode: o.payment_mode,
    razorpayPaymentId: payment?.gateway_payment_id || null,
    razorpayRefundId: payment?.gateway_refund_id || null,
    rejectionReason: o.rejection_reason,
    dispatchedAt: o.dispatched_at,
    deliveredAt: o.delivered_at,
    createdAt: o.created_at,
    updatedAt: o.updated_at,
  };
}

export async function queryOrdersForParticipant(
  userIdOrRoleId: string,
  field: 'seller_id' | 'buyer_id',
  roleFilter?: SupplyChainStage,
  extraFilterFn?: (order: ReturnType<typeof formatOrder>) => boolean
) {
  const user = await resolveUser(userIdOrRoleId);
  if (!user) return [];

  const { data, error } = await supabaseAdmin
    .from('orders')
    .select(
      `
      *,
      buyer:profiles!orders_buyer_id_fkey(id, name, role, unique_id),
      seller:profiles!orders_seller_id_fkey(id, name, role, unique_id),
      items:order_items(*, batch:batches(*, product:products(*))),
      payments(*)
      `
    )
    .eq(field, user.id)
    .order('created_at', { ascending: false });

  if (error) throw error;

  let formatted = (data || []).map(formatOrder);
  if (roleFilter) {
    const roleField = field === 'seller_id' ? 'sellerRole' : 'buyerRole';
    formatted = formatted.filter((o) => o[roleField] === roleFilter);
  }
  if (extraFilterFn) {
    formatted = formatted.filter(extraFilterFn);
  }
  return formatted;
}

export async function acceptOrder(idOrOrderNumber: string, actorUserId?: string) {
  const order = await resolveOrder(idOrOrderNumber);
  if (!order) return null;

  const updated = await OrderRepo.updateById(order.id, {
    delivery_status: 'ACCEPTED',
    escrow_status: 'LOCKED',
  });

  await OrderStatusHistoryRepo.create({
    order_id: order.id,
    previous_status: order.delivery_status,
    new_status: 'ACCEPTED',
    changed_by: actorUserId || order.seller_id,
    remarks: 'Order accepted by seller',
  });

  for (const item of order.items || []) {
    const batch = item.batch;
    if (batch && Number(batch.remaining_quantity) <= 0) {
      const nextStatus: BatchStatus = batch.stage === 'FARMER' ? 'SOLD' : 'ARCHIVED';
      await BatchRepo.updateById(batch.id, { status: nextStatus });
    }
  }

  return formatOrder({ ...order, ...updated });
}

export async function dispatchOrder(idOrOrderNumber: string, actorUserId?: string) {
  const order = await resolveOrder(idOrOrderNumber);
  if (!order) return null;

  const now = new Date().toISOString();
  const updated = await OrderRepo.updateById(order.id, {
    delivery_status: 'DISPATCHED',
    dispatched_at: now,
  });

  await OrderStatusHistoryRepo.create({
    order_id: order.id,
    previous_status: order.delivery_status,
    new_status: 'DISPATCHED',
    changed_by: actorUserId || order.seller_id,
    remarks: 'Order dispatched by seller',
  });

  for (const item of order.items || []) {
    const batch = item.batch;
    if (batch) {
      const nextStatus: BatchStatus =
        batch.stage === 'FARMER' || batch.stage === 'RETAILER' ? 'SOLD' : 'DISPATCHED';
      await BatchRepo.updateById(batch.id, { status: nextStatus });
      await BatchEventRepo.create({
        batch_id: batch.id,
        sender_id: order.seller_id,
        receiver_id: order.buyer_id,
        event_type: 'DISPATCHED',
        event_details: {
          orderNumber: order.order_number,
          buyerName: order.buyer?.name,
          quantity: Number(item.quantity),
          totalAmount: Number(item.subtotal),
        },
      });
    }
  }

  return formatOrder({ ...order, ...updated });
}

export async function rejectOrderOrDelivery(
  idOrOrderNumber: string,
  {
    reason,
    isDeliveryRejection = false,
    actorUserId,
  }: { reason?: string; isDeliveryRejection?: boolean; actorUserId?: string } = {}
) {
  const order = await resolveOrder(idOrOrderNumber);
  if (!order) return null;

  const payment = (order.payments || []).find((p: any) => p.gateway_payment_id);
  let refundId: string | null = null;

  if (payment?.gateway_payment_id) {
    try {
      const { client } = getRazorpayClient();
      const refund = await client.payments.refund(payment.gateway_payment_id, {
        amount: Math.round(Number(order.total_amount) * 100),
        notes: {
          reason:
            reason ||
            (isDeliveryRejection ? 'Delivery rejected by buyer' : 'Order rejected by seller'),
        },
      });
      refundId = refund.id;
      await PaymentRepo.updateById(payment.id, {
        gateway_refund_id: refundId,
        payment_status: 'REFUNDED',
      });
    } catch (rzpErr: any) {
      console.error('Razorpay refund error:', rzpErr?.message || rzpErr);
    }
  }

  const updated = await OrderRepo.updateById(order.id, {
    delivery_status: 'REJECTED',
    escrow_status: 'REFUNDED',
    rejection_reason:
      reason || (isDeliveryRejection ? 'Delivery rejected by buyer' : 'No reason provided'),
  });

  await OrderStatusHistoryRepo.create({
    order_id: order.id,
    previous_status: order.delivery_status,
    new_status: 'REJECTED',
    changed_by: actorUserId || (isDeliveryRejection ? order.buyer_id : order.seller_id),
    remarks: updated.rejection_reason,
  });

  const txs = await FinancialTransactionRepo.findByOrderId(order.id);
  for (const tx of txs) {
    if (tx.user_id === order.buyer_id && tx.transaction_type === 'DEBIT_HOLD') {
      await FinancialTransactionRepo.updateById(tx.id, {
        transaction_type: 'REFUND',
        status: 'COMPLETED',
        transaction_id: refundId || `ref_${Date.now()}_${tx.id.slice(0, 6)}`,
        description: isDeliveryRejection ? 'Refund (Delivery Rejected)' : 'Refund (Order Rejected)',
      });
    } else if (tx.user_id === order.seller_id && tx.transaction_type === 'ESCROW_HOLD') {
      await FinancialTransactionRepo.updateById(tx.id, {
        status: 'FAILED',
        description: isDeliveryRejection
          ? 'Escrow Cancelled (Delivery Rejected)'
          : 'Escrow Cancelled (Order Rejected)',
      });
    }
  }

  if (!isDeliveryRejection) {
    for (const item of order.items || []) {
      const batch = item.batch;
      if (batch) {
        await BatchRepo.updateById(batch.id, {
          remaining_quantity: Number(batch.quantity),
          status: 'LISTED',
        });
      }
    }
  } else {
    for (const item of order.items || []) {
      const batch = item.batch;
      if (batch) {
        await BatchRepo.updateById(batch.id, {
          remaining_quantity: Number(batch.quantity),
          status: 'IN_STOCK',
        });
      }
    }
  }

  return formatOrder({ ...order, ...updated });
}

export async function receiveShipment(
  idOrOrderNumber: string,
  buyerStage: SupplyChainStage,
  { requireDispatched = false, actorUserId }: { requireDispatched?: boolean; actorUserId?: string } = {}
) {
  const order = await resolveOrder(idOrOrderNumber);
  if (!order) return { error: 'Order not found', statusCode: 404 };

  if (requireDispatched && order.delivery_status !== 'DISPATCHED') {
    return {
      error: `Cannot accept delivery — order is in status: ${order.delivery_status}`,
      statusCode: 400,
    };
  }

  const now = new Date().toISOString();
  const updated = await OrderRepo.updateById(order.id, {
    delivery_status: 'DELIVERED',
    escrow_status: 'RELEASED',
    delivered_at: now,
  });

  await OrderStatusHistoryRepo.create({
    order_id: order.id,
    previous_status: order.delivery_status,
    new_status: 'DELIVERED',
    changed_by: actorUserId || order.buyer_id,
    remarks: 'Delivery confirmed and escrow released',
  });

  const txs = await FinancialTransactionRepo.findByOrderId(order.id);
  for (const tx of txs) {
    if (tx.user_id === order.seller_id && tx.transaction_type === 'ESCROW_HOLD') {
      await FinancialTransactionRepo.updateById(tx.id, {
        transaction_type: 'CREDIT',
        status: 'COMPLETED',
        description: `Payout (Order ${order.order_number} Delivered)`,
      });
    } else if (tx.user_id === order.buyer_id && tx.transaction_type === 'DEBIT_HOLD') {
      await FinancialTransactionRepo.updateById(tx.id, {
        transaction_type: order.seller?.role === 'FARMER' ? 'FARMER_PAYMENT' : 'DEBIT',
        status: 'COMPLETED',
        description: `Payment Released (Order ${order.order_number} Delivered)`,
      });
    }
  }

  for (const item of order.items || []) {
    const parentBatch = item.batch;
    if (!parentBatch) continue;

    // Normal ownership transfer: Batch ID remains unchanged!
    // Transfer current_owner_id and stage on the existing batch row without creating a new Batch ID.
    const previousStage = parentBatch.stage;
    await BatchRepo.updateById(parentBatch.id, {
      current_owner_id: order.buyer_id,
      stage: buyerStage,
      remaining_quantity: Number(parentBatch.quantity),
      status: 'IN_STOCK',
    });

    await BatchEventRepo.create({
      batch_id: parentBatch.id,
      sender_id: order.seller_id,
      receiver_id: order.buyer_id,
      actor_role: buyerStage,
      location: order.delivery_address || null,
      quantity_transferred: Number(item.quantity),
      order_id: order.id,
      event_type: 'OWNERSHIP_TRANSFERRED',
      event_details: {
        orderNumber: order.order_number,
        sellerName: order.seller?.name || '',
        buyerName: order.buyer?.name || '',
        fromStage: previousStage,
        toStage: buyerStage,
        batchCode: parentBatch.batch_code,
      },
    });
  }

  return { data: formatOrder({ ...order, ...updated }) };
}
