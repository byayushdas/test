-- ============================================================================
-- Seed2Shelf: Food Traceability System (Full-Batch Transfer, Merge Lineage,
-- Distributor Shipment Grouping, Backward & Forward Traceability)
-- Run in Supabase SQL Editor (Project: Seed2Shelf)
-- ============================================================================

BEGIN;

-- 1. BATCHES: Immutable Original Farmer Metadata & Merge Support
ALTER TABLE public.batches
  ADD COLUMN IF NOT EXISTS origin_farmer_id uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS origin_farm_location text,
  ADD COLUMN IF NOT EXISTS crop_variety text,
  ADD COLUMN IF NOT EXISTS cultivation_date date,
  ADD COLUMN IF NOT EXISTS quality_grade text,
  ADD COLUMN IF NOT EXISTS certification_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS batch_type text NOT NULL DEFAULT 'ORIGINAL';

ALTER TABLE public.batches
  DROP CONSTRAINT IF EXISTS batches_status_check,
  DROP CONSTRAINT IF EXISTS batches_batch_type_check;

ALTER TABLE public.batches
  ADD CONSTRAINT batches_status_check
    CHECK (status = ANY (ARRAY['UNLISTED'::text, 'LISTED'::text, 'IN_STOCK'::text, 'DISPATCHED'::text, 'SOLD'::text, 'ARCHIVED'::text, 'MERGED'::text])),
  ADD CONSTRAINT batches_batch_type_check
    CHECK (batch_type = ANY (ARRAY['ORIGINAL'::text, 'MERGED'::text]));

-- Backfill origin_farmer_id on existing farmer batches
UPDATE public.batches
SET origin_farmer_id = current_owner_id
WHERE origin_farmer_id IS NULL AND stage = 'FARMER';

CREATE INDEX IF NOT EXISTS idx_batches_origin_farmer_id ON public.batches (origin_farmer_id);
CREATE INDEX IF NOT EXISTS idx_batches_current_owner_stage ON public.batches (current_owner_id, stage);
CREATE INDEX IF NOT EXISTS idx_batches_batch_type ON public.batches (batch_type);


-- 2. BATCH LINEAGE: Physical Merge Only (No Splitting Allowed)
ALTER TABLE public.batch_lineage
  ADD COLUMN IF NOT EXISTS transformation_type text NOT NULL DEFAULT 'MERGE';

ALTER TABLE public.batch_lineage
  DROP CONSTRAINT IF EXISTS batch_lineage_transformation_type_check;

ALTER TABLE public.batch_lineage
  ADD CONSTRAINT batch_lineage_transformation_type_check
    CHECK (transformation_type = 'MERGE');

CREATE INDEX IF NOT EXISTS idx_batch_lineage_parent_id ON public.batch_lineage (parent_batch_id);
CREATE INDEX IF NOT EXISTS idx_batch_lineage_child_id ON public.batch_lineage (child_batch_id);

-- Allow both PROCESSOR and DISTRIBUTOR to insert merge lineage records
DROP POLICY IF EXISTS "batch_lineage_insert_processor_owned" ON public.batch_lineage;
CREATE POLICY "batch_lineage_insert_processor_owned"
  ON public.batch_lineage FOR INSERT
  TO authenticated
  WITH CHECK (
    current_user_role() = ANY (ARRAY['PROCESSOR'::text, 'DISTRIBUTOR'::text])
    AND EXISTS (
      SELECT 1 FROM public.batches p
      WHERE p.id = batch_lineage.parent_batch_id
        AND p.current_owner_id = (SELECT auth.uid())
    )
    AND EXISTS (
      SELECT 1 FROM public.batches c
      WHERE c.id = batch_lineage.child_batch_id
        AND c.current_owner_id = (SELECT auth.uid())
    )
  );


-- 3. PROCESSING RECORDS: Track Total Input, Output, Processing Loss & Actor Role
ALTER TABLE public.processing_records
  ADD COLUMN IF NOT EXISTS actor_role text NOT NULL DEFAULT 'PROCESSOR',
  ADD COLUMN IF NOT EXISTS input_quantity numeric,
  ADD COLUMN IF NOT EXISTS processing_loss numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS transformation_notes text;

ALTER TABLE public.processing_records
  DROP CONSTRAINT IF EXISTS processing_records_actor_role_check,
  DROP CONSTRAINT IF EXISTS processing_records_input_qty_check,
  DROP CONSTRAINT IF EXISTS processing_records_loss_check;

ALTER TABLE public.processing_records
  ADD CONSTRAINT processing_records_actor_role_check
    CHECK (actor_role = ANY (ARRAY['PROCESSOR'::text, 'DISTRIBUTOR'::text])),
  ADD CONSTRAINT processing_records_input_qty_check
    CHECK (input_quantity IS NULL OR input_quantity > 0),
  ADD CONSTRAINT processing_records_loss_check
    CHECK (processing_loss >= 0);

DROP POLICY IF EXISTS "processing_records_insert_processor" ON public.processing_records;
CREATE POLICY "processing_records_insert_processor"
  ON public.processing_records FOR INSERT
  TO authenticated
  WITH CHECK (
    processor_id = (SELECT auth.uid())
    AND current_user_role() = ANY (ARRAY['PROCESSOR'::text, 'DISTRIBUTOR'::text])
    AND EXISTS (
      SELECT 1 FROM public.batches b
      WHERE b.id = processing_records.output_batch_id
        AND b.current_owner_id = (SELECT auth.uid())
    )
  );


-- 4. DISTRIBUTOR SHIPMENT GROUPING: SHIPMENTS & SHIPMENT_ITEMS
-- Groups multiple batches into SHIPMENT-XXX without physically mixing them
CREATE TABLE IF NOT EXISTS public.shipments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_code text UNIQUE NOT NULL DEFAULT (
    'SHIPMENT-' || to_char(now(), 'YYYYMMDD') || '-' ||
    upper(substring(replace(gen_random_uuid()::text, '-', '') FROM 1 FOR 6))
  ),
  distributor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  retailer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  total_quantity numeric NOT NULL DEFAULT 0 CHECK (total_quantity >= 0),
  status text NOT NULL DEFAULT 'CREATED'
    CHECK (status = ANY (ARRAY['CREATED'::text, 'DISPATCHED'::text, 'PARTIALLY_RECEIVED'::text, 'DELIVERED'::text, 'CANCELLED'::text])),
  qr_code_path text,
  trace_url text,
  destination_address text,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shipments_distributor_retailer_different CHECK (distributor_id <> retailer_id)
);

CREATE TABLE IF NOT EXISTS public.shipment_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id uuid NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  batch_id uuid NOT NULL REFERENCES public.batches(id) ON DELETE RESTRICT,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  quantity numeric NOT NULL CHECK (quantity > 0),
  receipt_status text NOT NULL DEFAULT 'PENDING'
    CHECK (receipt_status = ANY (ARRAY['PENDING'::text, 'ACCEPTED'::text, 'REJECTED'::text])),
  rejection_reason text,
  received_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shipment_items_unique_batch UNIQUE (shipment_id, batch_id)
);

CREATE INDEX IF NOT EXISTS idx_shipments_distributor_id ON public.shipments (distributor_id);
CREATE INDEX IF NOT EXISTS idx_shipments_retailer_id ON public.shipments (retailer_id);
CREATE INDEX IF NOT EXISTS idx_shipment_items_shipment_id ON public.shipment_items (shipment_id);
CREATE INDEX IF NOT EXISTS idx_shipment_items_batch_id ON public.shipment_items (batch_id);

DROP TRIGGER IF EXISTS trg_shipments_updated_at ON public.shipments;
CREATE TRIGGER trg_shipments_updated_at
  BEFORE UPDATE ON public.shipments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipment_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "shipments_select_participants" ON public.shipments;
DROP POLICY IF EXISTS "shipments_insert_distributor" ON public.shipments;
DROP POLICY IF EXISTS "shipments_update_distributor" ON public.shipments;

CREATE POLICY "shipments_select_participants"
  ON public.shipments FOR SELECT
  TO authenticated
  USING (
    distributor_id = (SELECT auth.uid())
    OR retailer_id = (SELECT auth.uid())
    OR public.is_admin()
  );

CREATE POLICY "shipments_insert_distributor"
  ON public.shipments FOR INSERT
  TO authenticated
  WITH CHECK (
    distributor_id = (SELECT auth.uid())
    AND public.current_user_role() = 'DISTRIBUTOR'
  );

CREATE POLICY "shipments_update_distributor"
  ON public.shipments FOR UPDATE
  TO authenticated
  USING (distributor_id = (SELECT auth.uid()) OR retailer_id = (SELECT auth.uid()))
  WITH CHECK (distributor_id = (SELECT auth.uid()) OR retailer_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "shipment_items_select_participants" ON public.shipment_items;
DROP POLICY IF EXISTS "shipment_items_insert_distributor" ON public.shipment_items;
DROP POLICY IF EXISTS "shipment_items_update_retailer" ON public.shipment_items;

CREATE POLICY "shipment_items_select_participants"
  ON public.shipment_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_items.shipment_id
        AND (
          s.distributor_id = (SELECT auth.uid())
          OR s.retailer_id = (SELECT auth.uid())
          OR public.is_admin()
        )
    )
  );

CREATE POLICY "shipment_items_insert_distributor"
  ON public.shipment_items FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_items.shipment_id
        AND s.distributor_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "shipment_items_update_retailer"
  ON public.shipment_items FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_items.shipment_id
        AND (s.retailer_id = (SELECT auth.uid()) OR s.distributor_id = (SELECT auth.uid()))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.shipments s
      WHERE s.id = shipment_items.shipment_id
        AND (s.retailer_id = (SELECT auth.uid()) OR s.distributor_id = (SELECT auth.uid()))
    )
  );


-- 5. BATCH EVENTS: Chronological Audit Trail Enhancements
ALTER TABLE public.batch_events
  ADD COLUMN IF NOT EXISTS actor_role text,
  ADD COLUMN IF NOT EXISTS location text,
  ADD COLUMN IF NOT EXISTS quantity_transferred numeric,
  ADD COLUMN IF NOT EXISTS order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS shipment_id uuid REFERENCES public.shipments(id) ON DELETE SET NULL;

ALTER TABLE public.batch_events
  DROP CONSTRAINT IF EXISTS batch_events_event_type_check;

ALTER TABLE public.batch_events
  ADD CONSTRAINT batch_events_event_type_check
    CHECK (event_type = ANY (ARRAY[
      'CREATED'::text,
      'LISTED'::text,
      'UNLISTED'::text,
      'OWNERSHIP_TRANSFERRED'::text,
      'DISPATCHED'::text,
      'DELIVERED'::text,
      'PROCESSED'::text,
      'MERGED'::text,
      'SHIPMENT_GROUPED'::text,
      'SOLD'::text,
      'ARCHIVED'::text,
      'UPDATED'::text
    ]));

CREATE INDEX IF NOT EXISTS idx_batch_events_batch_ts ON public.batch_events (batch_id, event_timestamp);

COMMIT;
