export const MAX_PROFILE_PHOTO_BYTES = 1 * 1024 * 1024; // 1 MB
export const MAX_AADHAAR_PDF_BYTES = 2 * 1024 * 1024; // 2 MB

export const ALLOWED_PROFILE_PHOTO_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export const AADHAAR_DIGITS_RE = /^[0-9]{12}$/;
export const AADHAAR_PARTIAL_DIGITS_RE = /^[0-9]{1,12}$/;
export const INDIAN_BANK_ACCOUNT_RE = /^[0-9]{9,18}$/;
export const INDIAN_IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export function sanitizeAadhaarInput(value: string): string {
  return String(value || '').replace(/\D/g, '').slice(0, 12);
}

export function isValidAadhaarNumber(value: string): boolean {
  return AADHAAR_DIGITS_RE.test(String(value || '').trim());
}

export function sanitizeAccountNumberInput(value: string): string {
  return String(value || '').replace(/\D/g, '').slice(0, 18);
}

export function isValidIndianAccountNumber(value: string): boolean {
  return INDIAN_BANK_ACCOUNT_RE.test(String(value || '').trim());
}

export function sanitizeIfscInput(value: string): string {
  return String(value || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 11);
}

export function isValidIndianIfsc(value: string): boolean {
  return INDIAN_IFSC_RE.test(sanitizeIfscInput(value));
}

export function extractBranchCodeFromIfsc(ifsc: string): string {
  const clean = sanitizeIfscInput(ifsc);
  return clean.length === 11 ? clean.slice(5) : '';
}

export function validateProfilePhotoFile(file: { type?: string; size: number }): string | null {
  if (!file.type || !ALLOWED_PROFILE_PHOTO_MIME_TYPES.includes(file.type as any)) {
    return 'Profile photo must be a JPG, PNG, WebP, or GIF image.';
  }
  if (file.size > MAX_PROFILE_PHOTO_BYTES) {
    return 'Profile photo must not exceed 1 MB.';
  }
  return null;
}

export function validateAadhaarPdfFile(file: {
  name?: string;
  type?: string;
  size: number;
}): string | null {
  const isPdfMime = file.type === 'application/pdf';
  const isPdfExt = Boolean(file.name && file.name.toLowerCase().endsWith('.pdf'));
  if (!isPdfMime && !isPdfExt) {
    return 'Aadhaar document must be a PDF file (.pdf).';
  }
  if (file.size > MAX_AADHAAR_PDF_BYTES) {
    return 'Aadhaar PDF must not exceed 2 MB.';
  }
  return null;
}

export function formatBytes(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateBankAndKycForSave(input: {
  aadhaarNumber: string;
  aadhaarPdfPath: string;
  aadhaarMasked?: string;
  accountNumber: string;
  ifscCode: string;
  requireCompleteKyc?: boolean;
}): string | null {
  const rawAadhaar = input.aadhaarNumber.trim();
  if (rawAadhaar) {
    if (!AADHAAR_PARTIAL_DIGITS_RE.test(rawAadhaar)) {
      return 'Aadhaar number must contain digits only (maximum 12 digits).';
    }
    if (input.requireCompleteKyc && !isValidAadhaarNumber(rawAadhaar)) {
      return 'Please enter a valid 12-digit Aadhaar number.';
    }
  } else if (input.requireCompleteKyc && !input.aadhaarMasked) {
    return 'Please enter your 12-digit Aadhaar number.';
  }

  if (input.requireCompleteKyc && !input.aadhaarPdfPath) {
    return 'Please upload your Aadhaar PDF document (max 2 MB).';
  }

  const rawAcc = input.accountNumber.trim();
  if (rawAcc && !isValidIndianAccountNumber(rawAcc)) {
    return 'Bank account number must be 9 to 18 numeric digits (Indian bank format).';
  }

  const rawIfsc = input.ifscCode.trim();
  if (rawIfsc && !isValidIndianIfsc(rawIfsc)) {
    return 'IFSC code must match Indian bank format: 11 characters (e.g. SBIN0001234).';
  }

  return null;
}
