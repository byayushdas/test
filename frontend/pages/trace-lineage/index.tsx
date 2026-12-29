import { useState, useEffect } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  Search,
  GitBranch,
  Sprout,
  Factory,
  Truck,
  Clock,
  ExternalLink,
  ArrowDown,
  ArrowUp,
} from "lucide-react";
import TraceDetailsModal, { StageData } from "../../components/common/TraceDetailsModal";

function toStageData(batch: any, events: any[], processingRecord?: any): StageData {
  const batchEvents = (events || []).filter((e: any) => e.batchId === batch.id);
  return {
    stageType: batch.stage,
    stageTitle:
      batch.stage === "FARMER"
        ? "Farm Harvest & Origin"
        : batch.stage === "PROCESSOR"
        ? "Factory Processing"
        : batch.stage === "DISTRIBUTOR"
        ? "Distribution & Logistics"
        : "Retail Store",
    batchId: batch.batchCode,
    productName: batch.productName,
    recordedStatus: batch.status,
    overview: [
      {
        label: "Current Holder",
        value: batch.currentOwner?.name || "Unknown",
      },
      {
        label: "Origin Farmer",
        value: batch.originFarmer?.name || "Merged / Multi-Origin",
      },
      {
        label: "Batch Type",
        value: batch.batchType,
      },
    ],
    location: [
      {
        label: "Origin Farm Location",
        value: batch.originFarmLocation || "See source parents",
      },
    ],
    quantityAndProcessing: [
      {
        label: "Quantity",
        value: `${batch.remainingQuantity} / ${batch.originalQuantity} ${batch.unit}`,
      },
      { label: "Variety", value: batch.cropVariety || "Standard" },
      ...(processingRecord
        ? [
            {
              label: "Merge / Processing",
              value: `Input ${processingRecord.inputQuantity ?? batch.originalQuantity} ${batch.unit} → Output ${processingRecord.outputQuantity} ${batch.unit} (Loss: ${processingRecord.processingLoss} ${batch.unit})`,
            },
          ]
        : []),
    ],
    qualityAndDocuments: batch.qualityGrade
      ? [{ type: "measurement", label: "Quality Grade", value: batch.qualityGrade }]
      : [],
    activity: batchEvents.map((ev: any) => ({
      event: ev.eventType,
      timestamp: new Date(ev.timestamp).toLocaleString("en-IN"),
      responsibleParty: ev.senderName || ev.actorRole || "System",
    })),
  };
}

function RecursiveBranch({
  node,
  direction,
  events,
  onSelectBatch,
}: {
  node: any;
  direction: "BACKWARD" | "FORWARD";
  events: any[];
  onSelectBatch: (data: StageData) => void;
}) {
  if (!node?.batch) return null;
  const b = node.batch;
  const childrenOrParents = direction === "BACKWARD" ? node.parents || [] : node.children || [];

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => onSelectBatch(toStageData(b, events, node.processingRecord))}
        className="w-full text-left p-4 rounded-2xl bg-[#FAEDCD] hover:bg-[#E9EDC9] border border-[#CCD5AE] transition cursor-pointer flex flex-wrap items-center justify-between gap-3"
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-extrabold px-2.5 py-0.5 rounded bg-[#FEFAE0] border border-[#CCD5AE] text-[#58664C]">
              {b.batchCode}
            </span>
            <span className="text-[11px] font-bold uppercase text-[#58664C]">
              {b.stage} • {b.batchType}
            </span>
          </div>
          <p className="text-sm font-bold text-[#283025]">
            {b.productName} ({b.originalQuantity} {b.unit})
          </p>
          <p className="text-xs text-[#69705E]">
            {b.originFarmer
              ? `Origin: ${b.originFarmer.name}${b.originFarmLocation ? ` (${b.originFarmLocation})` : ""}`
              : `Holder: ${b.currentOwner?.name || "N/A"}`}
          </p>
        </div>

        <div className="text-right text-xs">
          {node.quantityUsedFromParent !== undefined && (
            <span className="font-bold text-[#58664C] block">
              Used: {node.quantityUsedFromParent} {b.unit}
            </span>
          )}
          {node.quantityUsed !== undefined && (
            <span className="font-bold text-[#58664C] block">
              Consumed: {node.quantityUsed} {b.unit}
            </span>
          )}
          <span className="text-[11px] text-[#69705E] underline">Click for details</span>
        </div>
      </button>

      {childrenOrParents.length > 0 && (
        <div className="pl-6 border-l-2 border-[#7BA05B]/40 space-y-3">
          {childrenOrParents.map((child: any, idx: number) => (
            <RecursiveBranch
              key={`${child.batch?.id || idx}`}
              node={child}
              direction={direction}
              events={events}
              onSelectBatch={onSelectBatch}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function TraceLineagePage() {
  const router = useRouter();
  const [searchInput, setSearchInput] = useState("");
  const [recentBatches, setRecentBatches] = useState<any[]>([]);
  const [traceData, setTraceData] = useState<any>(null);
  const [direction, setDirection] = useState<"BACKWARD" | "FORWARD">("BACKWARD");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [modalData, setModalData] = useState<StageData | null>(null);

  const loadTrace = async (idOrCode: string) => {
    const clean = idOrCode.trim();
    if (!clean) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/v1/batches/${encodeURIComponent(clean)}/trace`);
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        setError(json.message || `No batch found for "${clean}".`);
        setTraceData(null);
      } else {
        setTraceData(json.data);
      }
    } catch {
      setError("Failed to fetch traceability graph.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch("/api/v1/batches")
      .then((res) => res.json())
      .then((json) => {
        if (json.success && Array.isArray(json.data)) {
          setRecentBatches(json.data.slice(0, 8));
          const initialBatch = (router.query.batchId as string) || json.data[0]?.batchCode;
          if (initialBatch) {
            setSearchInput(initialBatch);
            loadTrace(initialBatch);
          }
        }
      })
      .catch(() => {});
  }, [router.query.batchId]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    loadTrace(searchInput);
  };

  return (
    <div className="min-h-screen bg-[#F5F1E6] text-[#283025] py-10 px-4 sm:px-6 lg:px-8">
      <Head>
        <title>Food Traceability &amp; Lineage | Seed2Shelf</title>
      </Head>

      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-y border-[#DADFCF] py-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-[#EDF0E6] border border-[#6F7D61]/20 rounded-2xl text-[#58664C]">
              <GitBranch className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#283025]">
                Supply Chain Lineage Explorer
              </h1>
              <p className="text-xs text-[#69705E]">
                Recursive Backward (to Farmers) &amp; Forward (to Retailers) Batch Traceability
              </p>
            </div>
          </div>

          <form onSubmit={handleSearch} className="flex gap-2 w-full sm:w-auto">
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Enter Batch ID (e.g. BATCH-2026-...)"
              className="flex-1 sm:w-72 bg-[#FFFCF5] border border-[#DADFCF] rounded-xl px-4 py-2.5 text-xs font-mono text-[#283025] focus:outline-none focus:border-[#7BA05B]"
            />
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2.5 rounded-xl bg-[#7BA05B] hover:bg-[#688A4D] text-[#1F2A1A] font-extrabold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Search className="w-4 h-4" /> Trace
            </button>
          </form>
        </div>

        {recentBatches.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-[#69705E]">Recent Batches:</span>
            {recentBatches.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setSearchInput(b.batchCode);
                  loadTrace(b.batchCode);
                }}
                className="px-3 py-1 rounded-full bg-[#FEFAE0] hover:bg-[#FAEDCD] border border-[#CCD5AE] font-mono text-[11px] font-bold text-[#58664C] cursor-pointer"
              >
                {b.batchCode} ({b.productName})
              </button>
            ))}
          </div>
        )}

        {error && (
          <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-xs font-bold text-red-600">
            {error}
          </div>
        )}

        {traceData?.batch && (
          <div className="space-y-6">
            {/* Direction Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-4 bg-[#FEFAE0] border border-[#CCD5AE] rounded-2xl p-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDirection("BACKWARD")}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition ${
                    direction === "BACKWARD"
                      ? "bg-[#7BA05B] text-[#1F2A1A]"
                      : "bg-[#FAEDCD] text-[#69705E]"
                  }`}
                >
                  <ArrowUp className="w-4 h-4" /> Backward Trace (Origin Farmers)
                </button>
                <button
                  type="button"
                  onClick={() => setDirection("FORWARD")}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition ${
                    direction === "FORWARD"
                      ? "bg-[#7BA05B] text-[#1F2A1A]"
                      : "bg-[#FAEDCD] text-[#69705E]"
                  }`}
                >
                  <ArrowDown className="w-4 h-4" /> Forward Trace (Downstream)
                </button>
              </div>

              <Link
                href={`/trace/${encodeURIComponent(traceData.batch.batchCode)}`}
                className="text-xs font-bold text-[#58664C] hover:underline flex items-center gap-1"
              >
                Open Public QR Page <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Recursive Tree */}
              <div className="lg:col-span-7 bg-[#FEFAE0] border border-[#CCD5AE] rounded-3xl p-6 space-y-4">
                <h2 className="text-base font-extrabold text-[#283025] flex items-center gap-2">
                  {direction === "BACKWARD" ? (
                    <>
                      <Sprout className="w-5 h-5 text-[#7BA05B]" /> Backward Lineage Graph
                    </>
                  ) : (
                    <>
                      <Factory className="w-5 h-5 text-[#7BA05B]" /> Forward Downstream Graph
                    </>
                  )}
                </h2>

                {direction === "BACKWARD" ? (
                  <RecursiveBranch
                    node={traceData.lineageTree}
                    direction="BACKWARD"
                    events={traceData.events || []}
                    onSelectBatch={setModalData}
                  />
                ) : (
                  <RecursiveBranch
                    node={traceData.forward?.downstreamTree}
                    direction="FORWARD"
                    events={traceData.events || []}
                    onSelectBatch={setModalData}
                  />
                )}
              </div>

              {/* Sources / Shipments / Chronological Events */}
              <div className="lg:col-span-5 space-y-6">
                <div className="bg-[#FEFAE0] border border-[#CCD5AE] rounded-3xl p-6 space-y-3">
                  <h3 className="text-sm font-extrabold text-[#283025] flex items-center gap-2">
                    <Sprout className="w-4 h-4 text-[#7BA05B]" />
                    Original Farmers ({(traceData.originalSources || []).length})
                  </h3>
                  {(traceData.originalSources || []).map((s: any) => (
                    <div
                      key={s.id}
                      className="p-3 rounded-xl bg-[#FAEDCD] border border-[#CCD5AE] text-xs space-y-0.5"
                    >
                      <span className="font-mono font-bold text-[#58664C]">{s.batchCode}</span>
                      <p className="font-bold text-[#283025]">
                        {s.originFarmer?.name || s.currentOwner?.name || "Farmer"}
                      </p>
                      {s.originFarmLocation && (
                        <p className="text-[#69705E]">{s.originFarmLocation}</p>
                      )}
                    </div>
                  ))}
                </div>

                {(traceData.shipments || []).length > 0 && (
                  <div className="bg-[#FEFAE0] border border-[#CCD5AE] rounded-3xl p-6 space-y-3">
                    <h3 className="text-sm font-extrabold text-[#283025] flex items-center gap-2">
                      <Truck className="w-4 h-4 text-[#7BA05B]" />
                      Associated Shipments
                    </h3>
                    {(traceData.shipments || []).map((shp: any) => (
                      <Link
                        key={shp.id}
                        href={`/trace/shipment/${shp.shipmentCode}`}
                        className="block p-3 rounded-xl bg-[#FAEDCD] border border-[#CCD5AE] text-xs hover:border-[#7BA05B]"
                      >
                        <span className="font-mono font-bold text-[#58664C]">
                          {shp.shipmentCode}
                        </span>{" "}
                        • {shp.distributorName} → {shp.retailerName} ({shp.receiptStatus})
                      </Link>
                    ))}
                  </div>
                )}

                <div className="bg-[#FEFAE0] border border-[#CCD5AE] rounded-3xl p-6 space-y-3">
                  <h3 className="text-sm font-extrabold text-[#283025] flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#7BA05B]" />
                    Event History ({(traceData.events || []).length})
                  </h3>
                  <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                    {(traceData.events || []).map((ev: any) => (
                      <div
                        key={ev.id}
                        className="p-3 rounded-xl bg-[#FAEDCD] border border-[#CCD5AE] text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-[#58664C]">{ev.batchCode}</span>
                          <span className="font-bold text-[#283025]">{ev.eventType}</span>
                        </div>
                        <p className="text-[11px] text-[#69705E] mt-0.5">
                          {ev.senderName || ev.actorRole || "System"}
                          {ev.receiverName ? ` → ${ev.receiverName}` : ""}
                          {" • "}
                          {new Date(ev.timestamp).toLocaleDateString("en-IN")}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <TraceDetailsModal
        isOpen={Boolean(modalData)}
        onClose={() => setModalData(null)}
        data={modalData}
      />
    </div>
  );
}
