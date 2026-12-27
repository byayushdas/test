import React, { useState } from "react";
import { Star, X, Send } from "lucide-react";

interface RateOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  reviewerId: string;
  revieweeId: string;
  revieweeName: string;
  orderId: string;
  orderLabel: string;
  onSuccess?: (message: string) => void;
}

export default function RateOrderModal({
  isOpen,
  onClose,
  reviewerId,
  revieweeId,
  revieweeName,
  orderId,
  orderLabel,
  onSuccess,
}: RateOrderModalProps) {
  const [value, setValue] = useState(5);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/ratings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reviewerId,
          revieweeId,
          orderId,
          value,
          comment: comment.trim() || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setError(json.message || "Failed to submit rating.");
        return;
      }
      onSuccess?.(`Rated ${revieweeName} ${value}/5 stars.`);
      setComment("");
      onClose();
    } catch {
      setError("Network error while submitting rating.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-[#FEFAE0] border border-[#CCD5AE] rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-[#283025]">Rate {revieweeName}</h3>
            <p className="text-xs text-[#69705E]">Order {orderLabel}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#FAEDCD] text-[#69705E] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs font-bold text-red-600">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-bold uppercase text-[#69705E] block mb-2">
              Rating ({value} / 5)
            </label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => {
                const active = (hover || value) >= star;
                return (
                  <button
                    key={star}
                    type="button"
                    onMouseEnter={() => setHover(star)}
                    onMouseLeave={() => setHover(0)}
                    onClick={() => setValue(star)}
                    className="p-1 cursor-pointer transition-transform hover:scale-110"
                  >
                    <Star
                      className={`w-7 h-7 ${
                        active ? "text-amber-500 fill-amber-500" : "text-[#CCD5AE]"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold uppercase text-[#69705E] block mb-2">
              Comment (Optional)
            </label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share your experience with this delivery..."
              className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-4 py-3 text-xs text-[#283025] focus:outline-none focus:border-[#7BA05B]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[#FAEDCD] border border-[#CCD5AE] text-xs font-bold text-[#69705E] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-[#7BA05B] hover:bg-[#688A4D] text-[#1F2A1A] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              {submitting ? "Submitting..." : "Submit Rating"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
