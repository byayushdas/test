import React, { useEffect, useState } from "react";
import { Star, Send } from "lucide-react";

interface ReviewItem {
  id: string;
  value: number;
  comment: string | null;
  created_at: string;
  reviewer?: {
    id: string;
    name: string;
    role: string;
    unique_id: string | null;
  } | null;
  order?: {
    id: string;
    order_number: string;
  } | null;
}

interface EligibleOrder {
  id: string;
  orderNumber: string;
  deliveredAt: string | null;
}

interface RatingsSectionProps {
  profileUserId?: string;
  currentUserId?: string;
  averageRating?: number;
  reviewCount?: number;
  ownProfileNote: string;
  onRatingSubmitted?: (newAverage: number, newCount: number) => void;
}

export default function RatingsSection({
  profileUserId,
  currentUserId,
  averageRating = 0,
  reviewCount = 0,
  ownProfileNote,
  onRatingSubmitted,
}: RatingsSectionProps) {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [eligibleOrders, setEligibleOrders] = useState<EligibleOrder[]>([]);
  const [loading, setLoading] = useState(false);

  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [selectedStars, setSelectedStars] = useState(5);
  const [hoverStars, setHoverStars] = useState(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  const isViewingOtherUser = Boolean(
    currentUserId && profileUserId && currentUserId !== profileUserId
  );

  const loadRatings = async () => {
    if (!profileUserId) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ revieweeId: profileUserId });
      if (isViewingOtherUser && currentUserId) {
        qs.set("reviewerId", currentUserId);
      }
      const res = await fetch(`/api/v1/ratings?${qs.toString()}`);
      const json = await res.json().catch(() => ({}));
      if (json.success) {
        setReviews(Array.isArray(json.data) ? json.data : []);
        const eligible = Array.isArray(json.eligibleOrders) ? json.eligibleOrders : [];
        setEligibleOrders(eligible);
        if (eligible.length > 0 && !selectedOrderId) {
          setSelectedOrderId(eligible[0].id);
        }
      }
    } catch {
      // keep existing state
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRatings();
  }, [profileUserId, currentUserId]);

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || !profileUserId || !selectedOrderId) return;
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/ratings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reviewerId: currentUserId,
          revieweeId: profileUserId,
          orderId: selectedOrderId,
          value: selectedStars,
          comment: comment.trim() || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        setFeedback({ type: "error", text: json.message || "Failed to submit rating." });
        return;
      }

      setFeedback({ type: "success", text: `Submitted ${selectedStars}/5 star rating.` });
      setComment("");
      setSelectedOrderId("");
      await loadRatings();
      onRatingSubmitted?.(json.averageRating ?? averageRating, json.reviewCount ?? reviewCount + 1);
    } catch {
      setFeedback({ type: "error", text: "Network error submitting rating." });
    } finally {
      setSubmitting(false);
    }
  };

  const displayCount = reviewCount || reviews.length;

  return (
    <div className="bg-[#FEFAE0] p-8 rounded-3xl border border-[#CCD5AE] shadow-2xl space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <Star className="w-5 h-5 text-[#7BA05B] fill-[#7BA05B]" />
          <h2 className="text-lg font-bold text-[#283025]">Ratings &amp; Reviews</h2>
        </div>

        {displayCount > 0 && (
          <div className="flex items-center gap-2 bg-[#FAEDCD] border border-[#CCD5AE] px-3.5 py-1.5 rounded-full">
            <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
            <span className="text-sm font-black text-[#283025]">
              {Number(averageRating || 0).toFixed(1)} / 5
            </span>
            <span className="text-xs text-[#69705E]">
              ({displayCount} {displayCount === 1 ? "review" : "reviews"})
            </span>
          </div>
        )}
      </div>

      {isViewingOtherUser ? (
        <div className="p-5 bg-[#FAEDCD] border border-[#CCD5AE] rounded-2xl space-y-4">
          <h3 className="text-sm font-bold text-[#283025]">Submit a Rating (Out of 5)</h3>

          {feedback && (
            <div
              className={`p-3 rounded-xl text-xs font-bold border ${
                feedback.type === "success"
                  ? "bg-[#7BA05B]/15 border-[#7BA05B]/30 text-[#58664C]"
                  : "bg-red-500/10 border-red-500/20 text-red-600"
              }`}
            >
              {feedback.text}
            </div>
          )}

          {eligibleOrders.length > 0 ? (
            <form onSubmit={handleSubmitRating} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-[#69705E] font-bold uppercase block mb-1.5">
                    Delivered Order
                  </label>
                  <select
                    value={selectedOrderId}
                    onChange={(e) => setSelectedOrderId(e.target.value)}
                    className="w-full bg-[#FEFAE0] border border-[#CCD5AE] rounded-xl px-3 py-2.5 text-xs font-semibold text-[#283025] focus:outline-none focus:border-[#7BA05B]"
                  >
                    {eligibleOrders.map((ord) => (
                      <option key={ord.id} value={ord.id}>
                        {ord.orderNumber}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs text-[#69705E] font-bold uppercase block mb-1.5">
                    Rating ({selectedStars} / 5)
                  </label>
                  <div className="flex items-center gap-1.5 py-1.5">
                    {[1, 2, 3, 4, 5].map((star) => {
                      const active = (hoverStars || selectedStars) >= star;
                      return (
                        <button
                          key={star}
                          type="button"
                          onMouseEnter={() => setHoverStars(star)}
                          onMouseLeave={() => setHoverStars(0)}
                          onClick={() => setSelectedStars(star)}
                          className="p-1 cursor-pointer transition-transform hover:scale-110"
                          aria-label={`Rate ${star} out of 5`}
                        >
                          <Star
                            className={`w-6 h-6 ${
                              active ? "text-amber-500 fill-amber-500" : "text-[#CCD5AE]"
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs text-[#69705E] font-bold uppercase block mb-1.5">
                  Review Comment (Optional)
                </label>
                <textarea
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share feedback on quality, packaging, or delivery..."
                  className="w-full bg-[#FEFAE0] border border-[#CCD5AE] rounded-xl px-4 py-2.5 text-xs text-[#283025] focus:outline-none focus:border-[#7BA05B]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-[#7BA05B] hover:bg-[#688A4D] text-[#1F2A1A] font-extrabold text-xs transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {submitting ? "Submitting..." : "Submit Rating"}
              </button>
            </form>
          ) : (
            <p className="text-xs text-[#69705E]">
              You can submit a rating (1–5 stars) once you have a delivered order with this partner that hasn&apos;t been rated yet.
            </p>
          )}
        </div>
      ) : (
        <div className="p-4 bg-[#FAEDCD] border border-[#CCD5AE] rounded-2xl text-[#69705E] text-xs leading-relaxed font-medium">
          {ownProfileNote}
        </div>
      )}

      {/* Received Reviews List */}
      <div className="space-y-3">
        <h3 className="font-bold text-[#283025] text-sm">User Reviews</h3>
        {loading ? (
          <p className="text-xs text-[#69705E]">Loading reviews...</p>
        ) : reviews.length === 0 ? (
          <p className="text-[#69705E] text-xs italic">No reviews received yet.</p>
        ) : (
          <div className="space-y-3">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="p-4 rounded-2xl bg-[#FAEDCD] border border-[#CCD5AE] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#283025]">
                      {rev.reviewer?.name || "Supply Chain Partner"}
                    </span>
                    {rev.reviewer?.role && (
                      <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#FEFAE0] border border-[#CCD5AE] text-[#58664C]">
                        {rev.reviewer.role}
                      </span>
                    )}
                    {rev.order?.order_number && (
                      <span className="text-[10px] font-mono text-[#69705E]">
                        • {rev.order.order_number}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-3.5 h-3.5 ${
                          star <= rev.value ? "text-amber-500 fill-amber-500" : "text-[#CCD5AE]"
                        }`}
                      />
                    ))}
                    <span className="text-xs font-bold text-[#283025] ml-1">{rev.value}/5</span>
                  </div>
                </div>
                {rev.comment && <p className="text-xs text-[#283025]">{rev.comment}</p>}
                <p className="text-[10px] text-[#69705E]">
                  {new Date(rev.created_at).toLocaleDateString("en-IN", {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                  })}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
