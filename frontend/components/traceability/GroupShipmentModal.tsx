import React, { useEffect, useMemo, useState } from "react";
import { X, Truck, AlertCircle, CheckCircle2 } from "lucide-react";

export interface GroupableBatchOption {
  id: string;
  batchCode?: string;
  productName: string;
  quantityKg: number;
  rawStatus?: string;
}

interface RetailerOption {
  id: string;
  name: string;
  unique_id: string | null;
}

interface GroupShipmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  distributorId: string;
  availableBatches: GroupableBatchOption[];
  onCreated: (shipment: any) => void;
}

export default function GroupShipmentModal({
  isOpen,
  onClose,
  distributorId,
  availableBatches,
  onCreated,
}: GroupShipmentModalProps) {
  const [retailers, setRetailers] = useState<RetailerOption[]>([]);
  const [selectedRetailerId, setSelectedRetailerId] = useState("");
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [destinationAddress, setDestinationAddress] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    fetch("/api/v1/users/by-role?role=RETAILER")
      .then((res) => res.json())
      .then((json) => {
        if (json.success && Array.isArray(json.data)) {
          setRetailers(json.data);
          if (json.data.length > 0 && !selectedRetailerId) {
            setSelectedRetailerId(json.data[0].id);
          }
        }
      })
      .catch(() => {});
  }, [isOpen]);

  const eligibleBatches = useMemo(
    () =>
      availableBatches.filter(
        (b) => b.quantityKg > 0 && b.rawStatus !== "MERGED" && b.rawStatus !== "DISPATCHED"
      ),
    [availableBatches]
  );

  const totalQty = useMemo(
    () =>
      eligibleBatches
        .filter((b) => selectedBatchIds.includes(b.id))
        .reduce((sum, b) => sum + b.quantityKg, 0),
    [eligibleBatches, selectedBatchIds]
  );

  if (!isOpen) return null;

  const toggleBatch = (id: string) => {
    setSelectedBatchIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!selectedRetailerId) {
      setError("Select a destination retailer.");
      return;
    }
    if (selectedBatchIds.length === 0) {
      setError("Select at least 1 batch to group into this shipment.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/distributor/shipments/group", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          distributorId,
          retailerId: selectedRetailerId,
          batchIds: selectedBatchIds,
          destinationAddress: destinationAddress.trim() || undefined,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to create grouped shipment.");
        return;
      }

      onCreated(json.data);
      setSelectedBatchIds([]);
      setDestinationAddress("");
      onClose();
    } catch {
      setError("Network error while creating grouped shipment.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-[#FEFAE0] border border-[#CCD5AE] w-full max-w-2xl rounded-3xl p-6 sm:p-8 space-y-5 max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#CCD5AE] pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-[#7BA05B]/15 border border-[#7BA05B]/30 rounded-2xl text-[#58664C]">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-[#283025]">
                Group Batches into Shipment
              </h3>
              <p className="text-xs text-[#69705E]">
                Generates a Shipment ID (SHIPMENT-XXX) without merging or altering any Batch IDs.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-[#FAEDCD] border border-[#CCD5AE] text-[#69705E] hover:text-[#283025] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs font-bold text-red-600 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div>
            <label className="font-bold text-[#69705E] uppercase block mb-1.5">
              Destination Retailer *
            </label>
            <select
              value={selectedRetailerId}
              onChange={(e) => setSelectedRetailerId(e.target.value)}
              className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-3.5 py-2.5 text-[#283025] font-semibold focus:outline-none focus:border-[#7BA05B]"
            >
              {retailers.length === 0 && <option value="">No retailers found</option>}
              {retailers.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} {r.unique_id ? `(${r.unique_id})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="font-bold text-[#69705E] uppercase block mb-1.5">
              Destination Address
            </label>
            <input
              type="text"
              value={destinationAddress}
              onChange={(e) => setDestinationAddress(e.target.value)}
              placeholder="e.g. FreshMart Store #14, Gurgaon"
              className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-3.5 py-2.5 text-[#283025] focus:outline-none focus:border-[#7BA05B]"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-bold text-[#69705E] uppercase">
                Select Purchased Batches ({selectedBatchIds.length} selected)
              </label>
              <span className="font-bold text-[#58664C]">
                Total Shipment Weight: {totalQty} kg
              </span>
            </div>

            {eligibleBatches.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#FAEDCD] border border-[#CCD5AE] text-[#69705E]">
                No available batches in distributor stock to group into a shipment.
              </div>
            ) : (
              <div className="max-h-52 overflow-y-auto space-y-2 pr-1">
                {eligibleBatches.map((b) => {
                  const checked = selectedBatchIds.includes(b.id);
                  return (
                    <label
                      key={b.id}
                      className={`flex items-center justify-between gap-3 p-3 rounded-xl border cursor-pointer transition ${
                        checked
                          ? "bg-[#7BA05B]/15 border-[#7BA05B]"
                          : "bg-[#FAEDCD] border-[#CCD5AE]"
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleBatch(b.id)}
                          className="accent-[#58664C]"
                        />
                        <div className="min-w-0">
                          <p className="font-mono font-bold text-[#58664C] truncate">
                            {b.batchCode || b.id}
                          </p>
                          <p className="font-semibold text-[#283025] truncate">{b.productName}</p>
                        </div>
                      </div>
                      <span className="font-bold text-[#283025] shrink-0">{b.quantityKg} kg</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#CCD5AE]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-[#FAEDCD] border border-[#CCD5AE] font-bold text-[#69705E] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || selectedBatchIds.length === 0 || !selectedRetailerId}
              className="px-5 py-2.5 rounded-xl bg-[#7BA05B] hover:bg-[#688A4D] text-[#1F2A1A] font-extrabold flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting ? "Dispatching Shipment..." : "Create & Dispatch Shipment"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
