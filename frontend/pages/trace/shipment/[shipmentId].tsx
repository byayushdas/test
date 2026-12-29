import { useEffect, useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { Truck, ArrowLeft, ExternalLink, MapPin, CheckCircle2 } from "lucide-react";

export default function TraceShipmentPage() {
  const router = useRouter();
  const shipmentId = router.query.shipmentId as string | undefined;

  const [loading, setLoading] = useState(true);
  const [shipment, setShipment] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!shipmentId) return;
    setLoading(true);
    fetch(`/api/v1/shipments/${encodeURIComponent(shipmentId)}`)
      .then((res) => res.json())
      .then((json) => {
        if (!json.success || !json.data) {
          setError(json.message || "Shipment not found.");
        } else {
          setShipment(json.data);
        }
      })
      .catch(() => setError("Unable to load shipment manifest."))
      .finally(() => setLoading(false));
  }, [shipmentId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F1E6] flex items-center justify-center text-[#283025]">
        <span className="text-sm font-bold text-[#69705E]">Loading Shipment Manifest...</span>
      </div>
    );
  }

  if (error || !shipment) {
    return (
      <div className="min-h-screen bg-[#F5F1E6] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="text-2xl font-extrabold text-[#283025]">Shipment Not Found</h1>
        <p className="text-sm text-[#69705E]">{error}</p>
        <Link
          href="/trace-lineage"
          className="px-5 py-2.5 rounded-xl bg-[#7BA05B] text-[#1F2A1A] font-bold text-xs"
        >
          Back to Traceability Explorer
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F1E6] text-[#283025] py-12 px-4 sm:px-6 lg:px-8">
      <Head>
        <title>Shipment {shipment.shipment_code} | Seed2Shelf</title>
      </Head>

      <div className="max-w-4xl mx-auto space-y-6">
        <Link
          href="/trace-lineage"
          className="inline-flex items-center gap-2 text-xs font-bold text-[#58664C] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Traceability Explorer
        </Link>

        <div className="bg-[#FEFAE0] border border-[#CCD5AE] rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#CCD5AE] pb-4">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-2xl bg-[#7BA05B]/15 text-[#58664C]">
                <Truck className="w-6 h-6" />
              </div>
              <div>
                <span className="font-mono text-xs font-extrabold text-[#58664C]">
                  {shipment.shipment_code}
                </span>
                <h1 className="text-2xl font-black text-[#283025]">
                  Grouped Shipment Manifest
                </h1>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAEDCD] border border-[#CCD5AE] text-xs font-bold">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#7BA05B]" /> {shipment.status}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-4 rounded-2xl bg-[#FAEDCD] border border-[#CCD5AE]">
              <span className="text-[#69705E] font-bold uppercase block mb-1">Distributor</span>
              <strong className="text-sm text-[#283025]">
                {shipment.distributor?.name || "Distributor"}
              </strong>
            </div>
            <div className="p-4 rounded-2xl bg-[#FAEDCD] border border-[#CCD5AE]">
              <span className="text-[#69705E] font-bold uppercase block mb-1">Retailer</span>
              <strong className="text-sm text-[#283025]">
                {shipment.retailer?.name || "Retailer"}
              </strong>
            </div>
            <div className="p-4 rounded-2xl bg-[#FAEDCD] border border-[#CCD5AE]">
              <span className="text-[#69705E] font-bold uppercase block mb-1">Total Weight</span>
              <strong className="text-sm text-[#283025]">
                {Number(shipment.total_quantity || 0)} kg
              </strong>
            </div>
          </div>

          {shipment.destination_address && (
            <p className="text-xs text-[#69705E] flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#7BA05B]" /> Destination: {shipment.destination_address}
            </p>
          )}

          <div className="space-y-3 pt-2">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#58664C]">
              Contained Batches ({(shipment.items || []).length}) — Separate Batch Histories
            </h2>

            {(shipment.items || []).map((item: any) => {
              const b = item.batch || {};
              return (
                <div
                  key={item.id}
                  className="p-4 rounded-2xl bg-[#FAEDCD] border border-[#CCD5AE] flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-extrabold text-[#58664C]">
                        {b.batch_code || item.batch_id}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#FEFAE0] border border-[#CCD5AE] font-bold">
                        Receipt: {item.receipt_status}
                      </span>
                    </div>
                    <p className="font-bold text-[#283025]">
                      {b.product?.product_name || "Batch"} • {Number(item.quantity)} kg
                      {b.origin_farmer?.name ? ` • Origin Farmer: ${b.origin_farmer.name}` : ""}
                    </p>
                  </div>

                  <Link
                    href={`/trace/${b.batch_code || item.batch_id}`}
                    className="px-4 py-2 rounded-xl bg-[#7BA05B] hover:bg-[#688A4D] text-[#1F2A1A] font-extrabold flex items-center gap-1.5"
                  >
                    Trace Batch <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
