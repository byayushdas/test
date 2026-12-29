import { useEffect, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  Sprout,
  Factory,
  Truck,
  Clock,
  GitBranch,
  ArrowLeft,
  CheckCircle2,
  MapPin,
  Award,
  ExternalLink,
} from "lucide-react";

function BackwardNodeCard({ node, depth = 0 }: { node: any; depth?: number }) {
  if (!node?.batch) return null;
  const b = node.batch;
  return (
    <div className={depth > 0 ? "pl-5 border-l-2 border-[#7BA05B]/40 space-y-3 mt-3" : "space-y-3"}>
      <div className="p-4 rounded-2xl bg-[#FAEDCD] border border-[#CCD5AE] space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-extrabold px-2.5 py-1 rounded-lg bg-[#FEFAE0] border border-[#CCD5AE] text-[#58664C]">
              {b.batchCode}
            </span>
            <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-[#7BA05B]/15 text-[#58664C]">
              {b.batchType} • {b.stage}
            </span>
          </div>
          {node.quantityUsedFromParent !== undefined && (
            <span className="text-xs font-bold text-[#283025]">
              Contributed: {node.quantityUsedFromParent} {b.unit}
            </span>
          )}
        </div>

        <p className="text-sm font-bold text-[#283025]">
          {b.productName} ({b.originalQuantity} {b.unit})
          {b.cropVariety ? ` — ${b.cropVariety}` : ""}
        </p>

        {b.originFarmer && (
          <p className="text-xs text-[#69705E]">
            Origin Farmer: <strong className="text-[#283025]">{b.originFarmer.name}</strong>
            {b.originFarmLocation ? ` • ${b.originFarmLocation}` : ""}
          </p>
        )}

        {node.processingRecord && (
          <p className="text-xs text-[#58664C] font-medium">
            Processed/Merged by {node.processingRecord.actorName} ({node.processingRecord.actorRole}) •
            Input: {node.processingRecord.inputQuantity ?? b.originalQuantity} {b.unit} → Output:{" "}
            {node.processingRecord.outputQuantity} {b.unit}
            {node.processingRecord.processingLoss > 0
              ? ` (Loss: ${node.processingRecord.processingLoss} ${b.unit})`
              : ""}
          </p>
        )}
      </div>

      {Array.isArray(node.parents) &&
        node.parents.map((p: any, idx: number) => (
          <BackwardNodeCard key={`${p.batch?.id || idx}`} node={p} depth={depth + 1} />
        ))}
    </div>
  );
}

export default function TraceBatchPage() {
  const router = useRouter();
  const batchId = router.query.batchId as string | undefined;

  const [loading, setLoading] = useState(true);
  const [trace, setTrace] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!batchId) return;
    setLoading(true);
    setError("");
    fetch(`/api/v1/batches/${encodeURIComponent(batchId)}/trace`)
      .then((res) => res.json())
      .then((json) => {
        if (!json.success || !json.data) {
          setError(json.message || "Batch record not found.");
        } else {
          setTrace(json.data);
        }
      })
      .catch(() => setError("Unable to load batch traceability."))
      .finally(() => setLoading(false));
  }, [batchId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F1E6] flex items-center justify-center text-[#283025]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-[#7BA05B] border-t-transparent rounded-full animate-spin" />
          <span className="text-sm font-bold text-[#69705E]">Tracing Batch Lineage...</span>
        </div>
      </div>
    );
  }

  if (error || !trace?.batch) {
    return (
      <div className="min-h-screen bg-[#F5F1E6] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="text-2xl font-extrabold text-[#283025]">Batch Trace Unavailable</h1>
        <p className="text-sm text-[#69705E] max-w-md">{error || "No traceability data found."}</p>
        <Link
          href="/trace-lineage"
          className="px-5 py-2.5 rounded-xl bg-[#7BA05B] text-[#1F2A1A] font-bold text-xs"
        >
          Open Traceability Explorer
        </Link>
      </div>
    );
  }

  const batch = trace.batch;
  const sources = trace.originalSources || [];
  const transformations = trace.transformations || [];
  const shipments = trace.shipments || [];
  const events = trace.events || [];
  const impacted = trace.forward?.impactedBatches || [];

  return (
    <div className="min-h-screen bg-[#F5F1E6] text-[#283025] py-12 px-4 sm:px-6 lg:px-8">
      <Head>
        <title>Trace {batch.batchCode} | Seed2Shelf</title>
      </Head>

      <div className="max-w-5xl mx-auto space-y-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Link
            href="/trace-lineage"
            className="inline-flex items-center gap-2 text-xs font-bold text-[#58664C] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Traceability Explorer
          </Link>

          <Link
            href={`/trace-lineage?batchId=${encodeURIComponent(batch.batchCode)}`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#7BA05B] text-[#1F2A1A] font-bold text-xs"
          >
            <GitBranch className="w-4 h-4" /> Interactive Lineage Graph
          </Link>
        </div>

        {/* Current Batch Header */}
        <div className="bg-[#FEFAE0] border border-[#CCD5AE] rounded-3xl p-6 sm:p-8 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="font-mono text-xs font-extrabold px-3 py-1 rounded-lg bg-[#FAEDCD] border border-[#CCD5AE] text-[#58664C]">
                {batch.batchCode}
              </span>
              <h1 className="text-2xl sm:text-3xl font-black text-[#283025] mt-2">
                {batch.productName}
              </h1>
              {batch.cropVariety && (
                <p className="text-xs font-semibold text-[#69705E]">Variety: {batch.cropVariety}</p>
              )}
            </div>

            <div className="text-right space-y-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#7BA05B]/15 text-[#58664C] text-xs font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" /> {batch.stage} • {batch.status}
              </span>
              <p className="text-xs text-[#69705E]">
                Current Holder:{" "}
                <strong className="text-[#283025]">{batch.currentOwner?.name || "N/A"}</strong>
              </p>
              <p className="text-xs font-bold text-[#283025]">
                Quantity: {batch.remainingQuantity} / {batch.originalQuantity} {batch.unit}
              </p>
            </div>
          </div>
        </div>

        {/* Original Farmer Sources */}
        <div className="bg-[#FEFAE0] border border-[#CCD5AE] rounded-3xl p-6 sm:p-8 shadow-sm space-y-4">
          <h2 className="text-lg font-extrabold text-[#283025] flex items-center gap-2">
            <Sprout className="w-5 h-5 text-[#7BA05B]" />
            Original Farm Sources ({sources.length})
          </h2>
          {sources.length === 0 ? (
            <p className="text-xs text-[#69705E]">No original farmer metadata linked.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {sources.map((src: any) => (
                <div
                  key={src.id}
                  className="p-4 rounded-2xl bg-[#FAEDCD] border border-[#CCD5AE] space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[#58664C]">{src.batchCode}</span>
                    <span className="font-bold text-[#283025]">
                      {src.originalQuantity} {src.unit}
                    </span>
                  </div>
                  <p className="font-bold text-sm text-[#283025]">
                    {src.originFarmer?.name || src.currentOwner?.name || "Farmer"}
                    {src.originFarmer?.uniqueId ? ` (${src.originFarmer.uniqueId})` : ""}
                  </p>
                  {src.originFarmLocation && (
                    <p className="text-[#69705E] flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#7BA05B]" />
                      {src.originFarmLocation}
                    </p>
                  )}
                  <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-[#69705E]">
                    <span>Variety: {src.cropVariety || "Standard"}</span>
                    <span>Grade: {src.qualityGrade || "Standard"}</span>
                    <span>Cultivation: {src.cultivationDate || "N/A"}</span>
                    <span>Harvest: {src.harvestDate || "N/A"}</span>
                  </div>
                  {src.certificationDetails &&
                    Object.keys(src.certificationDetails).length > 0 && (
                      <p className="text-[11px] text-[#58664C] font-semibold flex items-center gap-1 pt-1">
                        <Award className="w-3.5 h-3.5" />
                        {src.certificationDetails.summary || JSON.stringify(src.certificationDetails)}
                      </p>
                    )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recursive Backward Lineage */}
        <div className="bg-[#FEFAE0] border border-[#CCD5AE] rounded-3xl p-6 sm:p-8 shadow-sm space-y-4">
          <h2 className="text-lg font-extrabold text-[#283025] flex items-center gap-2">
            <Factory className="w-5 h-5 text-[#7BA05B]" />
            Backward Lineage Tree &amp; Merge History
          </h2>
          <BackwardNodeCard node={trace.lineageTree} />

          {transformations.length > 0 && (
            <div className="pt-3 space-y-2">
              <h3 className="text-xs font-bold uppercase text-[#69705E]">
                Processing &amp; Merge Summaries
              </h3>
              {transformations.map((t: any, i: number) => (
                <div
                  key={i}
                  className="p-3.5 rounded-xl bg-[#FAEDCD]/70 border border-[#CCD5AE] text-xs flex flex-wrap justify-between gap-2"
                >
                  <span>
                    <strong>{t.outputBatchCode}</strong> ({t.productName}) by{" "}
                    <strong>{t.actorName}</strong>
                  </span>
                  <span className="font-mono text-[#58664C]">
                    In: {t.inputQuantity ?? t.outputQuantity} kg | Out: {t.outputQuantity} kg | Loss:{" "}
                    {t.processingLoss} kg
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Grouped Shipments & Forward Downstream */}
        {(shipments.length > 0 || impacted.length > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {shipments.length > 0 && (
              <div className="bg-[#FEFAE0] border border-[#CCD5AE] rounded-3xl p-6 space-y-3 shadow-sm">
                <h2 className="text-base font-extrabold text-[#283025] flex items-center gap-2">
                  <Truck className="w-5 h-5 text-[#7BA05B]" />
                  Shipments
                </h2>
                {shipments.map((s: any) => (
                  <div
                    key={s.id}
                    className="p-3 rounded-xl bg-[#FAEDCD] border border-[#CCD5AE] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <Link
                        href={`/trace/shipment/${s.shipmentCode}`}
                        className="font-mono font-bold text-[#58664C] hover:underline flex items-center gap-1"
                      >
                        {s.shipmentCode} <ExternalLink className="w-3 h-3" />
                      </Link>
                      <span className="font-bold">{s.receiptStatus}</span>
                    </div>
                    <p className="text-[#69705E]">
                      {s.distributorName} → {s.retailerName} ({s.quantity} kg)
                    </p>
                  </div>
                ))}
              </div>
            )}

            {impacted.length > 0 && (
              <div className="bg-[#FEFAE0] border border-[#CCD5AE] rounded-3xl p-6 space-y-3 shadow-sm">
                <h2 className="text-base font-extrabold text-[#283025] flex items-center gap-2">
                  <GitBranch className="w-5 h-5 text-[#7BA05B]" />
                  Forward Downstream Batches ({impacted.length})
                </h2>
                {impacted.map((child: any) => (
                  <Link
                    key={child.id}
                    href={`/trace/${child.batchCode}`}
                    className="block p-3 rounded-xl bg-[#FAEDCD] border border-[#CCD5AE] text-xs hover:border-[#7BA05B]"
                  >
                    <span className="font-mono font-bold text-[#58664C]">{child.batchCode}</span> —{" "}
                    <strong className="text-[#283025]">{child.productName}</strong> ({child.stage})
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Chronological Audit Timeline */}
        <div className="bg-[#FEFAE0] border border-[#CCD5AE] rounded-3xl p-6 sm:p-8 shadow-sm space-y-4">
          <h2 className="text-lg font-extrabold text-[#283025] flex items-center gap-2">
            <Clock className="w-5 h-5 text-[#7BA05B]" />
            Chronological Event History ({events.length})
          </h2>
          <div className="space-y-3">
            {events.map((ev: any) => (
              <div
                key={ev.id}
                className="p-4 rounded-2xl bg-[#FAEDCD] border border-[#CCD5AE] flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-[#58664C]">{ev.batchCode}</span>
                    <span className="font-extrabold uppercase px-2 py-0.5 rounded bg-[#FEFAE0] border border-[#CCD5AE] text-[#283025]">
                      {ev.eventType}
                    </span>
                  </div>
                  <p className="text-[#283025]">
                    {ev.senderName ? `By: ${ev.senderName}` : ""}
                    {ev.receiverName ? ` → ${ev.receiverName}` : ""}
                    {ev.location ? ` • Location: ${ev.location}` : ""}
                    {ev.quantityTransferred ? ` • Qty: ${ev.quantityTransferred} kg` : ""}
                  </p>
                </div>
                <span className="text-[11px] text-[#69705E]">
                  {new Date(ev.timestamp).toLocaleString("en-IN")}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
