import QRCode from 'qrcode';
import { supabaseAdmin } from '../lib/supabaseServer';
import type { BatchStatus, SupplyChainStage } from '../types/database';
import {
  BatchEventRepo,
  BatchLineageRepo,
  BatchRepo,
  ProcessingRecordRepo,
  ShipmentItemRepo,
  ShipmentRepo,
} from './dbModels';
import {
  UUID_RE,
  findOrCreateProduct,
  resolveBatch,
  resolveUser,
  toDisplayBatchStatus,
} from './supplyChain';

export class TraceabilityError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'TraceabilityError';
    this.statusCode = statusCode;
  }
}

export interface TraceBatchSummary {
  id: string;
  batchCode: string;
  batchType: string;
  productName: string;
  category: string;
  unit: string;
  stage: SupplyChainStage;
  status: string;
  rawStatus: BatchStatus;
  quantity: number;
  originalQuantity: number;
  remainingQuantity: number;
  pricePerUnit: number;
  cropVariety: string | null;
  cultivationDate: string | null;
  harvestDate: string | null;
  qualityGrade: string | null;
  certificationDetails: Record<string, any>;
  originFarmLocation: string | null;
  originFarmer: {
    id: string;
    name: string;
    uniqueId: string | null;
    farmName?: string | null;
    farmLocation?: string | null;
  } | null;
  currentOwner: {
    id: string;
    name: string;
    role: string;
    uniqueId: string | null;
  } | null;
  qrCodeUrl: string | null;
  traceUrl: string | null;
  createdAt: string;
}

export interface BackwardTreeNode {
  batch: TraceBatchSummary;
  quantityUsedFromParent?: number;
  transformationType?: string;
  processingRecord: {
    actorName: string;
    actorRole: string;
    inputQuantity: number | null;
    outputQuantity: number;
    processingLoss: number;
    processingDate: string | null;
    notes: string | null;
  } | null;
  parents: BackwardTreeNode[];
}

export interface ForwardTreeNode {
  batch: TraceBatchSummary;
  quantityUsed?: number;
  transformationType?: string;
  children: ForwardTreeNode[];
}

function getBaseUrl(): string {
  return process.env.NEXT_PUBLIC_BASE_URL || 'https://seed2shelf.app';
}

async function generateQrDataUrl(targetUrl: string): Promise<string | null> {
  try {
    return await QRCode.toDataURL(targetUrl, { width: 256, margin: 1 });
  } catch {
    return null;
  }
}

export async function resolveShipment(idOrCode?: string | null): Promise<any | null> {
  if (!idOrCode) return null;
  const col = UUID_RE.test(String(idOrCode)) ? 'id' : 'shipment_code';
  const { data, error } = await supabaseAdmin
    .from('shipments')
    .select(
      `
      *,
      distributor:profiles!shipments_distributor_id_fkey(id, name, unique_id, role),
      retailer:profiles!shipments_retailer_id_fkey(id, name, unique_id, role),
      items:shipment_items(
        *,
        batch:batches(
          *,
          product:products(*),
          owner:profiles!batches_current_owner_id_fkey(id, name, unique_id, role),
          origin_farmer:profiles!batches_origin_farmer_id_fkey(id, name, unique_id, role)
        )
      )
      `
    )
    .eq(col, String(idOrCode))
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function hydrateBatchesByIds(batchIds: string[]) {
  if (batchIds.length === 0) return new Map<string, any>();

  const [{ data: batchRows, error: batchErr }, { data: procRows }, { data: eventRows }, { data: shipItems }] =
    await Promise.all([
      supabaseAdmin
        .from('batches')
        .select(
          `
          *,
          product:products(*),
          owner:profiles!batches_current_owner_id_fkey(id, name, unique_id, role),
          origin_farmer:profiles!batches_origin_farmer_id_fkey(
            id, name, unique_id, role,
            farmer_profiles(farm_name, farm_location)
          )
          `
        )
        .in('id', batchIds),
      supabaseAdmin
        .from('processing_records')
        .select('*, processor:profiles!processing_records_processor_id_fkey(id, name, unique_id, role)')
        .in('output_batch_id', batchIds),
      supabaseAdmin
        .from('batch_events')
        .select(
          `
          *,
          sender:profiles!batch_events_sender_id_fkey(id, name, unique_id, role),
          receiver:profiles!batch_events_receiver_id_fkey(id, name, unique_id, role)
          `
        )
        .in('batch_id', batchIds)
        .order('event_timestamp', { ascending: true }),
      supabaseAdmin
        .from('shipment_items')
        .select(
          `
          *,
          shipment:shipments(
            *,
            distributor:profiles!shipments_distributor_id_fkey(id, name, unique_id, role),
            retailer:profiles!shipments_retailer_id_fkey(id, name, unique_id, role)
          )
          `
        )
        .in('batch_id', batchIds),
    ]);

  if (batchErr) throw batchErr;

  const procByBatch = new Map<string, any>();
  (procRows || []).forEach((p: any) => procByBatch.set(p.output_batch_id, p));

  const eventsByBatch = new Map<string, any[]>();
  (eventRows || []).forEach((ev: any) => {
    const list = eventsByBatch.get(ev.batch_id) || [];
    list.push(ev);
    eventsByBatch.set(ev.batch_id, list);
  });

  const shipmentsByBatch = new Map<string, any[]>();
  (shipItems || []).forEach((si: any) => {
    const list = shipmentsByBatch.get(si.batch_id) || [];
    list.push(si);
    shipmentsByBatch.set(si.batch_id, list);
  });

  const map = new Map<string, any>();
  (batchRows || []).forEach((b: any) => {
    const fp = Array.isArray(b.origin_farmer?.farmer_profiles)
      ? b.origin_farmer.farmer_profiles[0]
      : b.origin_farmer?.farmer_profiles;

    const summary: TraceBatchSummary = {
      id: b.id,
      batchCode: b.batch_code,
      batchType: b.batch_type || 'ORIGINAL',
      productName: b.product?.product_name || 'Crop Batch',
      category: b.product?.category || 'General',
      unit: b.product?.unit || 'kg',
      stage: b.stage,
      status: toDisplayBatchStatus(b.status),
      rawStatus: b.status,
      quantity: Number(b.quantity),
      originalQuantity: Number(b.original_quantity ?? b.quantity),
      remainingQuantity: Number(b.remaining_quantity),
      pricePerUnit: Number(b.price_per_unit),
      cropVariety: b.crop_variety || null,
      cultivationDate: b.cultivation_date || null,
      harvestDate: b.harvest_date || null,
      qualityGrade: b.quality_grade || null,
      certificationDetails: (b.certification_details as Record<string, any>) || {},
      originFarmLocation: b.origin_farm_location || fp?.farm_location || null,
      originFarmer: b.origin_farmer
        ? {
            id: b.origin_farmer.id,
            name: b.origin_farmer.name,
            uniqueId: b.origin_farmer.unique_id,
            farmName: fp?.farm_name || null,
            farmLocation: fp?.farm_location || b.origin_farm_location || null,
          }
        : null,
      currentOwner: b.owner
        ? {
            id: b.owner.id,
            name: b.owner.name,
            role: b.owner.role,
            uniqueId: b.owner.unique_id,
          }
        : null,
      qrCodeUrl: b.qr_code_path || null,
      traceUrl: b.trace_url || null,
      createdAt: b.created_at,
    };

    map.set(b.id, {
      summary,
      processing: procByBatch.get(b.id) || null,
      events: eventsByBatch.get(b.id) || [],
      shipmentItems: shipmentsByBatch.get(b.id) || [],
    });
  });

  return map;
}

export async function getBackwardTrace(batchIdOrCode: string) {
  const target = await resolveBatch(batchIdOrCode);
  if (!target) return null;

  const { data: allLinks, error: linksErr } = await supabaseAdmin
    .from('batch_lineage')
    .select('*');
  if (linksErr) throw linksErr;

  const parentsMap = new Map<string, any[]>();
  (allLinks || []).forEach((l: any) => {
    const arr = parentsMap.get(l.child_batch_id) || [];
    arr.push(l);
    parentsMap.set(l.child_batch_id, arr);
  });

  // BFS upward to collect all ancestor batch IDs safely
  const visitedIds = new Set<string>([target.id]);
  const queue = [target.id];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    const pLinks = parentsMap.get(curr) || [];
    for (const link of pLinks) {
      if (!visitedIds.has(link.parent_batch_id)) {
        visitedIds.add(link.parent_batch_id);
        queue.push(link.parent_batch_id);
      }
    }
  }

  const hydrated = await hydrateBatchesByIds(Array.from(visitedIds));

  const buildNode = (
    batchId: string,
    edge?: { quantity_used: number; transformation_type?: string },
    trail = new Set<string>()
  ): BackwardTreeNode | null => {
    if (trail.has(batchId)) return null;
    const nextTrail = new Set(trail);
    nextTrail.add(batchId);

    const record = hydrated.get(batchId);
    if (!record) return null;

    const pLinks = parentsMap.get(batchId) || [];
    const parents = pLinks
      .map((l: any) =>
        buildNode(
          l.parent_batch_id,
          { quantity_used: Number(l.quantity_used), transformation_type: l.transformation_type },
          nextTrail
        )
      )
      .filter(Boolean) as BackwardTreeNode[];

    const proc = record.processing;
    return {
      batch: record.summary,
      ...(edge ? { quantityUsedFromParent: edge.quantity_used, transformationType: edge.transformation_type || 'MERGE' } : {}),
      processingRecord: proc
        ? {
            actorName: proc.processor?.name || 'Processor',
            actorRole: proc.actor_role || proc.processor?.role || 'PROCESSOR',
            inputQuantity: proc.input_quantity ? Number(proc.input_quantity) : null,
            outputQuantity: Number(proc.processing_quantity),
            processingLoss: Number(proc.processing_loss || 0),
            processingDate: proc.processing_date,
            notes: proc.transformation_notes || null,
          }
        : null,
      parents,
    };
  };

  const lineageTree = buildNode(target.id);

  // Collect original sources (leaf farmer-created batches), transformations, shipments, and events
  const originalSourcesMap = new Map<string, TraceBatchSummary>();
  const transformations: any[] = [];
  const allEvents: any[] = [];
  const shipmentsMap = new Map<string, any>();
  const stakeholdersMap = new Map<string, { id: string; name: string; role: string; uniqueId: string | null }>();

  for (const id of visitedIds) {
    const rec = hydrated.get(id);
    if (!rec) continue;
    const b: TraceBatchSummary = rec.summary;

    const hasParents = (parentsMap.get(id) || []).length > 0;
    if (!hasParents || b.batchType === 'ORIGINAL') {
      if (b.originFarmer || !hasParents) {
        originalSourcesMap.set(b.id, b);
      }
    }

    if (b.originFarmer) {
      stakeholdersMap.set(b.originFarmer.id, {
        id: b.originFarmer.id,
        name: b.originFarmer.name,
        role: 'FARMER',
        uniqueId: b.originFarmer.uniqueId,
      });
    }
    if (b.currentOwner) {
      stakeholdersMap.set(b.currentOwner.id, b.currentOwner);
    }

    if (rec.processing) {
      const p = rec.processing;
      transformations.push({
        outputBatchId: b.id,
        outputBatchCode: b.batchCode,
        productName: b.productName,
        actorName: p.processor?.name || 'Stakeholder',
        actorRole: p.actor_role || p.processor?.role || 'PROCESSOR',
        inputQuantity: p.input_quantity ? Number(p.input_quantity) : null,
        outputQuantity: Number(p.processing_quantity),
        processingLoss: Number(p.processing_loss || 0),
        processingDate: p.processing_date,
        notes: p.transformation_notes || null,
        parents: (parentsMap.get(id) || []).map((l: any) => ({
          batchId: l.parent_batch_id,
          batchCode: hydrated.get(l.parent_batch_id)?.summary.batchCode || l.parent_batch_id,
          quantityUsed: Number(l.quantity_used),
        })),
      });
    }

    for (const ev of rec.events) {
      if (ev.sender) stakeholdersMap.set(ev.sender.id, { id: ev.sender.id, name: ev.sender.name, role: ev.sender.role, uniqueId: ev.sender.unique_id });
      if (ev.receiver) stakeholdersMap.set(ev.receiver.id, { id: ev.receiver.id, name: ev.receiver.name, role: ev.receiver.role, uniqueId: ev.receiver.unique_id });

      allEvents.push({
        id: ev.id,
        batchId: b.id,
        batchCode: b.batchCode,
        eventType: ev.event_type,
        actorRole: ev.actor_role || ev.sender?.role || null,
        senderName: ev.sender?.name || null,
        senderUniqueId: ev.sender?.unique_id || null,
        receiverName: ev.receiver?.name || null,
        receiverUniqueId: ev.receiver?.unique_id || null,
        location: ev.location || null,
        quantityTransferred: ev.quantity_transferred ? Number(ev.quantity_transferred) : null,
        details: ev.event_details || {},
        timestamp: ev.event_timestamp || ev.created_at,
      });
    }

    for (const si of rec.shipmentItems) {
      if (si.shipment) {
        const s = si.shipment;
        shipmentsMap.set(s.id, {
          id: s.id,
          shipmentCode: s.shipment_code,
          status: s.status,
          distributorName: s.distributor?.name || 'Distributor',
          retailerName: s.retailer?.name || 'Retailer',
          destinationAddress: s.destination_address || null,
          dispatchedAt: s.dispatched_at,
          deliveredAt: s.delivered_at,
          batchCode: b.batchCode,
          quantity: Number(si.quantity),
          receiptStatus: si.receipt_status,
        });
      }
    }
  }

  allEvents.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  return {
    batch: hydrated.get(target.id)?.summary || null,
    lineageTree,
    originalSources: Array.from(originalSourcesMap.values()),
    stakeholders: Array.from(stakeholdersMap.values()),
    transformations,
    shipments: Array.from(shipmentsMap.values()),
    events: allEvents,
  };
}

export async function getForwardTrace(batchIdOrCode: string) {
  const target = await resolveBatch(batchIdOrCode);
  if (!target) return null;

  const { data: allLinks, error: linksErr } = await supabaseAdmin
    .from('batch_lineage')
    .select('*');
  if (linksErr) throw linksErr;

  const childrenMap = new Map<string, any[]>();
  (allLinks || []).forEach((l: any) => {
    const arr = childrenMap.get(l.parent_batch_id) || [];
    arr.push(l);
    childrenMap.set(l.parent_batch_id, arr);
  });

  // BFS downward to collect all descendant batch IDs
  const visitedIds = new Set<string>([target.id]);
  const queue = [target.id];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    const cLinks = childrenMap.get(curr) || [];
    for (const link of cLinks) {
      if (!visitedIds.has(link.child_batch_id)) {
        visitedIds.add(link.child_batch_id);
        queue.push(link.child_batch_id);
      }
    }
  }

  const hydrated = await hydrateBatchesByIds(Array.from(visitedIds));

  const buildForwardNode = (
    batchId: string,
    edge?: { quantity_used: number; transformation_type?: string },
    trail = new Set<string>()
  ): ForwardTreeNode | null => {
    if (trail.has(batchId)) return null;
    const nextTrail = new Set(trail);
    nextTrail.add(batchId);

    const rec = hydrated.get(batchId);
    if (!rec) return null;

    const cLinks = childrenMap.get(batchId) || [];
    const children = cLinks
      .map((l: any) =>
        buildForwardNode(
          l.child_batch_id,
          { quantity_used: Number(l.quantity_used), transformation_type: l.transformation_type },
          nextTrail
        )
      )
      .filter(Boolean) as ForwardTreeNode[];

    return {
      batch: rec.summary,
      ...(edge ? { quantityUsed: edge.quantity_used, transformationType: edge.transformation_type || 'MERGE' } : {}),
      children,
    };
  };

  const downstreamTree = buildForwardNode(target.id);
  const impactedBatches: TraceBatchSummary[] = [];
  const downstreamShipmentsMap = new Map<string, any>();
  const distributorsMap = new Map<string, any>();
  const retailersMap = new Map<string, any>();

  for (const id of visitedIds) {
    const rec = hydrated.get(id);
    if (!rec) continue;
    const b: TraceBatchSummary = rec.summary;
    if (id !== target.id) {
      impactedBatches.push(b);
    }

    if (b.currentOwner?.role === 'DISTRIBUTOR') {
      distributorsMap.set(b.currentOwner.id, b.currentOwner);
    } else if (b.currentOwner?.role === 'RETAILER') {
      retailersMap.set(b.currentOwner.id, b.currentOwner);
    }

    for (const ev of rec.events) {
      if (ev.sender?.role === 'DISTRIBUTOR') distributorsMap.set(ev.sender.id, { id: ev.sender.id, name: ev.sender.name, role: ev.sender.role, uniqueId: ev.sender.unique_id });
      if (ev.receiver?.role === 'DISTRIBUTOR') distributorsMap.set(ev.receiver.id, { id: ev.receiver.id, name: ev.receiver.name, role: ev.receiver.role, uniqueId: ev.receiver.unique_id });
      if (ev.receiver?.role === 'RETAILER') retailersMap.set(ev.receiver.id, { id: ev.receiver.id, name: ev.receiver.name, role: ev.receiver.role, uniqueId: ev.receiver.unique_id });
    }

    for (const si of rec.shipmentItems) {
      if (si.shipment) {
        const s = si.shipment;
        if (s.distributor) distributorsMap.set(s.distributor.id, { id: s.distributor.id, name: s.distributor.name, role: s.distributor.role, uniqueId: s.distributor.unique_id });
        if (s.retailer) retailersMap.set(s.retailer.id, { id: s.retailer.id, name: s.retailer.name, role: s.retailer.role, uniqueId: s.retailer.unique_id });
        downstreamShipmentsMap.set(s.id, {
          id: s.id,
          shipmentCode: s.shipment_code,
          status: s.status,
          distributorName: s.distributor?.name || 'Distributor',
          retailerName: s.retailer?.name || 'Retailer',
          batchCode: b.batchCode,
          quantity: Number(si.quantity),
          receiptStatus: si.receipt_status,
          dispatchedAt: s.dispatched_at,
        });
      }
    }
  }

  return {
    rootBatch: hydrated.get(target.id)?.summary || null,
    downstreamTree,
    impactedBatches,
    downstreamShipments: Array.from(downstreamShipmentsMap.values()),
    downstreamDistributors: Array.from(distributorsMap.values()),
    downstreamRetailers: Array.from(retailersMap.values()),
  };
}

export async function getFullTrace(batchIdOrCode: string) {
  const [backward, forward] = await Promise.all([
    getBackwardTrace(batchIdOrCode),
    getForwardTrace(batchIdOrCode),
  ]);
  if (!backward) return null;
  return {
    ...backward,
    forward,
  };
}

export async function mergeBatches(params: {
  actorId: string;
  parentBatchIds: string[];
  productName: string;
  category?: string;
  outputQuantity: number;
  pricePerUnit: number;
  processingDate?: string;
  notes?: string;
  imagePath?: string | null;
  batchCode?: string;
}) {
  const actor = await resolveUser(params.actorId);
  if (!actor) throw new TraceabilityError('User not found', 404);

  if (actor.role !== 'PROCESSOR' && actor.role !== 'DISTRIBUTOR') {
    throw new TraceabilityError(
      'Only Processors and Distributors are allowed to merge batches.',
      403
    );
  }

  const uniqueParentInputs = Array.from(new Set(params.parentBatchIds.filter(Boolean)));
  if (uniqueParentInputs.length < 2) {
    throw new TraceabilityError(
      'Batch merging requires at least 2 distinct batches. Single-batch transfers keep the original Batch ID.'
    );
  }

  const outQty = Number(params.outputQuantity);
  if (!Number.isFinite(outQty) || outQty <= 0) {
    throw new TraceabilityError('Valid positive output quantity is required.');
  }

  const resolvedParents: any[] = [];
  for (const pId of uniqueParentInputs) {
    const parent = await resolveBatch(pId);
    if (!parent) throw new TraceabilityError(`Parent batch ${pId} not found.`, 404);
    if (parent.current_owner_id !== actor.id) {
      throw new TraceabilityError(
        `You do not own batch ${parent.batch_code}. Only owned batches can be merged.`,
        403
      );
    }
    if (parent.status === 'MERGED' || parent.status === 'DISPATCHED' || Number(parent.remaining_quantity) <= 0) {
      throw new TraceabilityError(
        `Batch ${parent.batch_code} is already ${parent.status} and cannot be merged.`
      );
    }
    resolvedParents.push(parent);
  }

  const totalInputQuantity = resolvedParents.reduce(
    (sum, p) => sum + Number(p.remaining_quantity),
    0
  );
  const processingLoss = Math.max(0, Number((totalInputQuantity - outQty).toFixed(4)));

  const product = await findOrCreateProduct(
    params.productName,
    params.category || resolvedParents[0].product?.category || 'Processed Goods',
    resolvedParents[0].product?.unit || 'kg'
  );

  const generatedBatchCode =
    params.batchCode ||
    `BATCH-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random()
      .toString(36)
      .substring(2, 8)
      .toUpperCase()}`;

  const traceUrl = `${getBaseUrl()}/trace/${generatedBatchCode}`;
  const qrCodeDataUrl = await generateQrDataUrl(traceUrl);

  const created = await BatchRepo.create({
    batch_code: generatedBatchCode,
    product_id: product.id,
    current_owner_id: actor.id,
    origin_farmer_id: null,
    batch_type: 'MERGED',
    stage: actor.role as SupplyChainStage,
    quantity: outQty,
    original_quantity: outQty,
    remaining_quantity: outQty,
    price_per_unit: Number(params.pricePerUnit || 0),
    crop_variety: resolvedParents.map((p) => p.crop_variety).filter(Boolean).join(', ') || null,
    quality_grade: resolvedParents.map((p) => p.quality_grade).filter(Boolean).join(' / ') || null,
    status: 'IN_STOCK',
    image_path: params.imagePath || resolvedParents[0].image_path || null,
    qr_code_path: qrCodeDataUrl,
    trace_url: traceUrl,
  });

  // Link every parent batch and mark each parent batch MERGED (never delete or overwrite parents)
  for (const parent of resolvedParents) {
    const consumedQty = Number(parent.remaining_quantity);

    await BatchLineageRepo.create({
      parent_batch_id: parent.id,
      child_batch_id: created.id,
      quantity_used: consumedQty,
      transformation_type: 'MERGE',
    });

    await BatchRepo.updateById(parent.id, {
      remaining_quantity: 0,
      status: 'MERGED',
    });

    await BatchEventRepo.create({
      batch_id: parent.id,
      sender_id: actor.id,
      actor_role: actor.role,
      quantity_transferred: consumedQty,
      event_type: 'MERGED',
      event_details: {
        action: 'CONSUMED_IN_MERGE',
        childBatchId: created.id,
        childBatchCode: created.batch_code,
        quantityUsed: consumedQty,
      },
    });
  }

  const procDateIso = params.processingDate
    ? new Date(params.processingDate).toISOString()
    : new Date().toISOString();

  await ProcessingRecordRepo.create({
    processor_id: actor.id,
    actor_role: actor.role,
    output_batch_id: created.id,
    input_quantity: totalInputQuantity,
    processing_quantity: outQty,
    processing_loss: processingLoss,
    transformation_notes: params.notes || null,
    processing_status: 'COMPLETED',
    processing_date: procDateIso,
  });

  await BatchEventRepo.create({
    batch_id: created.id,
    sender_id: actor.id,
    actor_role: actor.role,
    quantity_transferred: outQty,
    event_type: 'CREATED',
    event_details: {
      batchType: 'MERGED',
      itemType: actor.role === 'PROCESSOR' ? 'PROCESSED' : 'DISTRIBUTED',
      totalInputQuantity,
      outputQuantity: outQty,
      processingLoss,
      processingDate: procDateIso,
      parentBatchCodes: resolvedParents.map((p) => p.batch_code),
      parentBatchIds: resolvedParents.map((p) => p.id),
      notes: params.notes || null,
    },
  });

  return getFullTrace(created.id);
}

export async function createDistributorShipment(params: {
  distributorId: string;
  retailerId: string;
  batchIds: string[];
  destinationAddress?: string;
}) {
  const [distributor, retailer] = await Promise.all([
    resolveUser(params.distributorId),
    resolveUser(params.retailerId),
  ]);

  if (!distributor) throw new TraceabilityError('Distributor not found', 404);
  if (distributor.role !== 'DISTRIBUTOR') {
    throw new TraceabilityError('Only Distributors can create grouped shipments.', 403);
  }
  if (!retailer) throw new TraceabilityError('Retailer not found', 404);
  if (retailer.role !== 'RETAILER') {
    throw new TraceabilityError('Destination stakeholder must be a Retailer.', 400);
  }

  const uniqueBatchInputs = Array.from(new Set((params.batchIds || []).filter(Boolean)));
  if (uniqueBatchInputs.length === 0) {
    throw new TraceabilityError('Select at least one batch to include in the shipment.');
  }

  const batches: any[] = [];
  for (const bId of uniqueBatchInputs) {
    const batch = await resolveBatch(bId);
    if (!batch) throw new TraceabilityError(`Batch ${bId} not found`, 404);
    if (batch.current_owner_id !== distributor.id || batch.stage !== 'DISTRIBUTOR') {
      throw new TraceabilityError(`You do not currently hold batch ${batch.batch_code}.`, 403);
    }
    if (batch.status === 'MERGED' || batch.status === 'DISPATCHED' || Number(batch.remaining_quantity) <= 0) {
      throw new TraceabilityError(
        `Batch ${batch.batch_code} is ${batch.status} and cannot be added to a shipment.`
      );
    }
    batches.push(batch);
  }

  const totalQuantity = batches.reduce((sum, b) => sum + Number(b.remaining_quantity), 0);
  const shipmentCode = `SHIPMENT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.random()
    .toString(36)
    .substring(2, 8)
    .toUpperCase()}`;

  const traceUrl = `${getBaseUrl()}/trace/shipment/${shipmentCode}`;
  const qrCodeDataUrl = await generateQrDataUrl(traceUrl);

  const shipment = await ShipmentRepo.create({
    shipment_code: shipmentCode,
    distributor_id: distributor.id,
    retailer_id: retailer.id,
    total_quantity: totalQuantity,
    status: 'DISPATCHED',
    qr_code_path: qrCodeDataUrl,
    trace_url: traceUrl,
    destination_address: params.destinationAddress || null,
    dispatched_at: new Date().toISOString(),
  });

  for (const batch of batches) {
    const qty = Number(batch.remaining_quantity);

    await ShipmentItemRepo.create({
      shipment_id: shipment.id,
      batch_id: batch.id,
      quantity: qty,
      receipt_status: 'PENDING',
    });

    await BatchRepo.updateById(batch.id, {
      status: 'DISPATCHED',
    });

    await BatchEventRepo.create({
      batch_id: batch.id,
      sender_id: distributor.id,
      receiver_id: retailer.id,
      actor_role: 'DISTRIBUTOR',
      location: params.destinationAddress || null,
      quantity_transferred: qty,
      shipment_id: shipment.id,
      event_type: 'SHIPMENT_GROUPED',
      event_details: {
        shipmentCode,
        batchCode: batch.batch_code,
        retailerName: retailer.name,
        totalShipmentBatches: batches.length,
      },
    });
  }

  return resolveShipment(shipment.id);
}

export async function confirmShipmentItemReceipt(params: {
  shipmentIdOrCode: string;
  batchIdOrCode: string;
  retailerId: string;
  action: 'ACCEPT' | 'REJECT';
  rejectionReason?: string;
}) {
  const [shipment, batch, retailer] = await Promise.all([
    resolveShipment(params.shipmentIdOrCode),
    resolveBatch(params.batchIdOrCode),
    resolveUser(params.retailerId),
  ]);

  if (!shipment) throw new TraceabilityError('Shipment not found', 404);
  if (!batch) throw new TraceabilityError('Batch not found', 404);
  if (!retailer || shipment.retailer_id !== retailer.id) {
    throw new TraceabilityError('Unauthorized: only the receiving retailer can confirm this batch.', 403);
  }

  const item = (shipment.items || []).find((i: any) => i.batch_id === batch.id);
  if (!item) {
    throw new TraceabilityError('Batch is not part of this shipment', 404);
  }
  if (item.receipt_status !== 'PENDING') {
    throw new TraceabilityError(`Batch ${batch.batch_code} was already ${item.receipt_status}.`);
  }

  const now = new Date().toISOString();

  if (params.action === 'ACCEPT') {
    await ShipmentItemRepo.updateById(item.id, {
      receipt_status: 'ACCEPTED',
      received_at: now,
    });

    // Normal ownership transfer inside grouped shipment: Batch ID remains unchanged!
    await BatchRepo.updateById(batch.id, {
      current_owner_id: retailer.id,
      stage: 'RETAILER',
      remaining_quantity: Number(batch.quantity),
      status: 'IN_STOCK',
    });

    await BatchEventRepo.create({
      batch_id: batch.id,
      sender_id: shipment.distributor_id,
      receiver_id: retailer.id,
      actor_role: 'RETAILER',
      location: shipment.destination_address || null,
      quantity_transferred: Number(item.quantity),
      shipment_id: shipment.id,
      event_type: 'OWNERSHIP_TRANSFERRED',
      event_details: {
        shipmentCode: shipment.shipment_code,
        batchCode: batch.batch_code,
        distributorName: shipment.distributor?.name || 'Distributor',
        retailerName: retailer.name,
        fromStage: 'DISTRIBUTOR',
        toStage: 'RETAILER',
      },
    });
  } else {
    await ShipmentItemRepo.updateById(item.id, {
      receipt_status: 'REJECTED',
      rejection_reason: params.rejectionReason || 'Rejected by retailer',
      received_at: now,
    });

    await BatchRepo.updateById(batch.id, {
      status: 'IN_STOCK',
    });

    await BatchEventRepo.create({
      batch_id: batch.id,
      sender_id: retailer.id,
      receiver_id: shipment.distributor_id,
      actor_role: 'RETAILER',
      location: shipment.destination_address || null,
      quantity_transferred: Number(item.quantity),
      shipment_id: shipment.id,
      event_type: 'UPDATED',
      event_details: {
        action: 'SHIPMENT_ITEM_REJECTED',
        shipmentCode: shipment.shipment_code,
        rejectionReason: params.rejectionReason || 'Rejected by retailer',
      },
    });
  }

  // Recompute parent shipment status
  const refreshed = await resolveShipment(shipment.id);
  const items = refreshed?.items || [];
  const pendingCount = items.filter((i: any) => i.receipt_status === 'PENDING').length;
  const acceptedCount = items.filter((i: any) => i.receipt_status === 'ACCEPTED').length;

  let nextShipmentStatus = shipment.status;
  if (pendingCount === 0) {
    nextShipmentStatus = acceptedCount > 0 ? 'DELIVERED' : 'CANCELLED';
  } else if (acceptedCount > 0 || items.some((i: any) => i.receipt_status === 'REJECTED')) {
    nextShipmentStatus = 'PARTIALLY_RECEIVED';
  }

  await ShipmentRepo.updateById(shipment.id, {
    status: nextShipmentStatus,
    ...(pendingCount === 0 ? { delivered_at: now } : {}),
  });

  return resolveShipment(shipment.id);
}
