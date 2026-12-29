import React, { useMemo, useState } from "react";
import { X, GitMerge, CheckCircle2, AlertCircle } from "lucide-react";

export interface MergeableBatchOption {
  id: string;
  batchCode?: string;
  productName: string;
  category?: string;
  quantityKg: number;
  rawStatus?: string;
  cropVariety?: string;
}

interface MergeBatchesModalProps {
  isOpen: boolean;
  onClose: () => void;
  actorId: string;
  actorRole: "PROCESSOR" | "DISTRIBUTOR";
  availableBatches: MergeableBatchOption[];
  onMerged: (mergedTrace: any) => void;
}

export default function MergeBatchesModal({
  isOpen,
  onClose,
  actorId,
  actorRole,
  availableBatches,
  onMerged,
}: MergeBatchesModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [productName, setProductName] = useState("");
  const [category, setCategory] = useState("Processed Grains");
  const [outputQuantity, setOutputQuantity] = useState("");
  const [pricePerUnit, setPricePerUnit] = useState("");
  const [processingDate, setProcessingDate] = useState(
    new Date().toISOString().split("T")[0]
  );
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const eligibleBatches = useMemo(
    () =>
      availableBatches.filter(
        (b) => b.quantityKg > 0 && b.rawStatus !== "MERGED" && b.rawStatus !== "DISPATCHED"
      ),
    [availableBatches]
  );

  const selectedBatches = useMemo(
    () => eligibleBatches.filter((b) => selectedIds.includes(b.id)),
    [eligibleBatches, selectedIds]
  );

  const totalInput = useMemo(
    () => selectedBatches.reduce((sum, b) => sum + b.quantityKg, 0),
    [selectedBatches]
  );

  const parsedOutput = parseFloat(outputQuantity) || 0;
  const processingLoss = Math.max(0, Number((totalInput - parsedOutput).toFixed(2)));

  if (!isOpen) return null;

  const toggleBatch = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (selectedIds.length < 2) {
      setError("Select at least 2 batches to physically merge.");
      return;
    }
    if (!productName.trim() || parsedOutput <= 0) {
      setError("Enter a valid output product name and positive output quantity.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/batches/merge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          actorId,
          parentBatchIds: selectedIds,
          productName: productName.trim(),
          category,
          outputQuantity: parsedOutput,
          pricePerUnit: parseFloat(pricePerUnit || "0"),
          processingDate,
          notes: notes.trim() || undefined,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to merge batches.");
        return;
      }

      onMerged(json.data);
      setSelectedIds([]);
      setProductName("");
      setOutputQuantity("");
      setPricePerUnit("");
      setNotes("");
      onClose();
    } catch {
      setError("Network error while merging batches.");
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
              <GitMerge className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-[#283025]">
                Merge Batches ({actorRole === "PROCESSOR" ? "Processor" : "Distributor"})
              </h3>
              <p className="text-xs text-[#69705E]">
                Combine 2 or more owned batches into a new Batch ID while preserving all parent farmer histories.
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
          <div className="space-y-2">
            <label className="font-bold text-[#69705E] uppercase block">
              Select 2+ Source Batches ({selectedIds.length} selected)
            </label>
            {eligibleBatches.length < 2 ? (
              <div className="p-4 rounded-xl bg-[#FAEDCD] border border-[#CCD5AE] text-[#69705E]">
                You need at least 2 available batches in stock to perform a physical merge.
              </div>
            ) : (
              <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                {eligibleBatches.map((b) => {
                  const checked = selectedIds.includes(b.id);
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
                          <p className="font-semibold text-[#283025] truncate">
                            {b.productName}
                            {b.cropVariety ? ` (${b.cropVariety})` : ""}
                          </p>
                        </div>
                      </div>
                      <span className="font-bold text-[#283025] shrink-0">
                        {b.quantityKg} kg
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-[#FAEDCD] border border-[#CCD5AE]">
            <div>
              <span className="text-[10px] font-bold uppercase text-[#69705E] block">
                Total Input
              </span>
              <strong className="text-sm font-black text-[#283025]">{totalInput} kg</strong>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-[#69705E] block">
                Final Output
              </span>
              <strong className="text-sm font-black text-[#58664C]">{parsedOutput} kg</strong>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-[#69705E] block">
                Processing Loss
              </span>
              <strong className="text-sm font-black text-amber-700">{processingLoss} kg</strong>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="font-bold text-[#69705E] uppercase block mb-1.5">
                Merged Product Name *
              </label>
              <input
                type="text"
                required
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="e.g. Blended Aged Basmati Rice"
                className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-3.5 py-2.5 text-[#283025] focus:outline-none focus:border-[#7BA05B]"
              />
            </div>

            <div>
              <label className="font-bold text-[#69705E] uppercase block mb-1.5">
                Category
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-3.5 py-2.5 text-[#283025] focus:outline-none focus:border-[#7BA05B]"
              />
            </div>

            <div>
              <label className="font-bold text-[#69705E] uppercase block mb-1.5">
                Final Output Quantity (kg) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={outputQuantity}
                onChange={(e) => setOutputQuantity(e.target.value)}
                placeholder={totalInput > 0 ? `e.g. ${totalInput}` : "245"}
                className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-3.5 py-2.5 text-[#283025] focus:outline-none focus:border-[#7BA05B]"
              />
            </div>

            <div>
              <label className="font-bold text-[#69705E] uppercase block mb-1.5">
                Price per kg (₹) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={pricePerUnit}
                onChange={(e) => setPricePerUnit(e.target.value)}
                placeholder="e.g. 85"
                className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-3.5 py-2.5 text-[#283025] focus:outline-none focus:border-[#7BA05B]"
              />
            </div>

            <div>
              <label className="font-bold text-[#69705E] uppercase block mb-1.5">
                Mixing / Processing Date
              </label>
              <input
                type="date"
                value={processingDate}
                onChange={(e) => setProcessingDate(e.target.value)}
                className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-3.5 py-2.5 text-[#283025] focus:outline-none focus:border-[#7BA05B]"
              />
            </div>

            <div>
              <label className="font-bold text-[#69705E] uppercase block mb-1.5">
                Processing Notes
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Cleaned, milled & blended"
                className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-3.5 py-2.5 text-[#283025] focus:outline-none focus:border-[#7BA05B]"
              />
            </div>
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
              disabled={submitting || selectedIds.length < 2}
              className="px-5 py-2.5 rounded-xl bg-[#7BA05B] hover:bg-[#688A4D] text-[#1F2A1A] font-extrabold flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting ? "Merging..." : "Create Merged Batch"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
