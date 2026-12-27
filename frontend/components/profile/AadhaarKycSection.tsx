import React, { useRef, useState } from "react";
import { ShieldCheck, FileText, ExternalLink, Upload, Eye, EyeOff } from "lucide-react";
import { getKycStatusLabel } from "@/types/kyc";
import {
  formatBytes,
  isValidAadhaarNumber,
  sanitizeAadhaarInput,
  validateAadhaarPdfFile,
} from "@/utils/profileValidation";

interface AadhaarKycSectionProps {
  editMode: boolean;
  kycStatus: string;
  aadhaarNumber: string;
  aadhaarMasked: string;
  aadhaarPdfPath: string;
  aadhaarPdfUrl: string;
  aadhaarPdfSizeBytes: number | null;
  onAadhaarNumberChange: (val: string) => void;
  onPdfUploaded: (payload: { path: string; url: string; sizeBytes: number }) => void;
  onSubmitForVerification: () => void;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

export default function AadhaarKycSection({
  editMode,
  kycStatus,
  aadhaarNumber,
  aadhaarMasked,
  aadhaarPdfPath,
  aadhaarPdfUrl,
  aadhaarPdfSizeBytes,
  onAadhaarNumberChange,
  onPdfUploaded,
  onSubmitForVerification,
  onError,
  onSuccess,
}: AadhaarKycSectionProps) {
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [showInlinePreview, setShowInlinePreview] = useState(false);

  const toBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (err) => reject(err);
    });

  const handlePdfSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const validationError = validateAadhaarPdfFile(file);
    if (validationError) {
      onError(validationError);
      return;
    }

    setUploadingPdf(true);
    try {
      const base64 = await toBase64(file);
      const res = await fetch("/api/users/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file: base64, type: "aadhaar_pdf" }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onError(data.message || "Failed to upload Aadhaar PDF.");
        return;
      }

      onPdfUploaded({
        path: data.path,
        url: data.url,
        sizeBytes: data.sizeBytes || file.size,
      });
      onSuccess("Aadhaar PDF uploaded successfully (Max 2 MB).");
    } catch {
      onError("Network error while uploading Aadhaar PDF.");
    } finally {
      setUploadingPdf(false);
    }
  };

  const normalized = kycStatus?.toUpperCase() || "";
  const statusBadgeClass =
    normalized.includes("VERIFIED") || normalized.includes("APPROVED")
      ? "bg-[#7BA05B]/15 text-[#7BA05B] border-[#7BA05B]/20"
      : normalized.includes("REJECT")
      ? "bg-red-500/15 text-red-500 border-red-500/20"
      : normalized.includes("RE_UPLOAD") || normalized.includes("RE-UPLOAD")
      ? "bg-amber-500/15 text-amber-600 border-amber-500/20"
      : "bg-amber-100 text-amber-700 border-amber-300 shadow-sm";

  const hasPdf = Boolean(aadhaarPdfUrl || aadhaarPdfPath);
  const fileLabel = aadhaarPdfPath ? aadhaarPdfPath.split("/").pop() : "Aadhaar_Document.pdf";

  return (
    <div className="bg-[#FEFAE0] p-8 rounded-3xl border border-[#CCD5AE] shadow-2xl space-y-6">
      <div className="flex justify-between items-center gap-3 flex-wrap">
        <h2 className="text-lg font-bold text-[#58664C] flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#7BA05B]" />
          KYC Verification (Aadhaar PDF Only)
        </h2>
        <span
          className={`text-xs px-3 py-1.5 rounded-full font-black border uppercase tracking-wider ${statusBadgeClass}`}
        >
          {getKycStatusLabel(kycStatus)}
        </span>
      </div>

      <div className="space-y-6">
        <div>
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs text-[#69705E] font-bold uppercase">
              12-Digit Aadhaar Number (Numbers Only)
            </label>
            {editMode && (
              <span className="text-[11px] font-semibold text-[#69705E]">
                {aadhaarNumber.length}/12 digits
              </span>
            )}
          </div>

          {editMode ? (
            <div className="space-y-1.5">
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={12}
                value={aadhaarNumber}
                onChange={(e) => onAadhaarNumberChange(sanitizeAadhaarInput(e.target.value))}
                placeholder={
                  aadhaarMasked
                    ? `Current: ${aadhaarMasked} (enter 12 digits to update)`
                    : "Enter 12-digit numeric Aadhaar number"
                }
                className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-4 py-3 text-[#283025] font-mono tracking-wider focus:outline-none focus:border-[#7BA05B] transition"
              />
              {aadhaarNumber.length > 0 && !isValidAadhaarNumber(aadhaarNumber) && (
                <p className="text-xs text-amber-700 font-medium">
                  Aadhaar number must be exactly 12 numeric digits.
                </p>
              )}
            </div>
          ) : (
            <div className="p-4 bg-[#FAEDCD] rounded-2xl border border-[#CCD5AE] font-bold font-mono text-[#283025]">
              {aadhaarNumber
                ? `XXXX-XXXX-${aadhaarNumber.slice(-4)}`
                : aadhaarMasked || "Not Provided"}
            </div>
          )}
        </div>

        {/* Single Aadhaar PDF Upload Card */}
        <div className="p-5 bg-[#FAEDCD] border border-[#CCD5AE] rounded-2xl space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <span className="text-xs font-bold text-[#283025] block">
                Upload Aadhaar Card (PDF Only, Max 2 MB)
              </span>
              <span className="text-[11px] text-[#69705E]">
                Combine front and back of your Aadhaar card into a single PDF file (up to 2 MB).
              </span>
            </div>
            {aadhaarPdfSizeBytes ? (
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#FEFAE0] border border-[#CCD5AE] text-[#58664C]">
                {formatBytes(aadhaarPdfSizeBytes)}
              </span>
            ) : null}
          </div>

          {hasPdf ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 p-4 rounded-xl bg-[#FEFAE0] border border-[#CCD5AE]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#7BA05B]/15 text-[#58664C] flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#283025] truncate">{fileLabel}</p>
                    <p className="text-[11px] text-[#69705E]">
                      PDF Document Uploaded{aadhaarPdfSizeBytes ? ` • ${formatBytes(aadhaarPdfSizeBytes)}` : ""}
                    </p>
                  </div>
                </div>

                {aadhaarPdfUrl && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowInlinePreview((prev) => !prev)}
                      className="px-3 py-1.5 rounded-lg bg-[#FAEDCD] border border-[#CCD5AE] text-xs font-bold text-[#58664C] hover:bg-[#E9EDC9] transition flex items-center gap-1.5 cursor-pointer"
                    >
                      {showInlinePreview ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" /> Hide
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" /> Preview
                        </>
                      )}
                    </button>
                    <a
                      href={aadhaarPdfUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-[#7BA05B]/15 border border-[#7BA05B]/30 text-xs font-bold text-[#58664C] hover:bg-[#7BA05B]/25 transition flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Open PDF
                    </a>
                  </div>
                )}
              </div>

              {showInlinePreview && aadhaarPdfUrl && (
                <div className="rounded-xl overflow-hidden border border-[#CCD5AE] bg-white h-64">
                  <iframe
                    src={aadhaarPdfUrl}
                    title="Aadhaar PDF Preview"
                    className="w-full h-full"
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="h-28 border-2 border-dashed border-[#CCD5AE] rounded-xl flex flex-col items-center justify-center gap-1 text-xs text-[#69705E] font-medium">
              <FileText className="w-5 h-5 text-[#7BA05B]" />
              <span>No Aadhaar PDF Uploaded</span>
            </div>
          )}

          {editMode && (
            <button
              type="button"
              disabled={uploadingPdf}
              onClick={() => pdfInputRef.current?.click()}
              className="w-full py-2.5 bg-[#FEFAE0] hover:bg-[#E9EDC9] border border-[#CCD5AE] rounded-xl text-xs font-bold text-[#58664C] transition cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Upload className="w-4 h-4 text-[#7BA05B]" />
              {uploadingPdf
                ? "Uploading PDF..."
                : hasPdf
                ? "Replace Aadhaar PDF (Max 2 MB)"
                : "Select Aadhaar PDF (Max 2 MB)"}
            </button>
          )}

          <input
            type="file"
            ref={pdfInputRef}
            onChange={handlePdfSelect}
            accept="application/pdf,.pdf"
            className="hidden"
          />
        </div>

        {editMode && (
          <div className="pt-2">
            <button
              type="button"
              onClick={onSubmitForVerification}
              className="w-full py-3 rounded-xl bg-[#7BA05B] hover:bg-[#688A4D] text-[#1F2A1A] font-extrabold text-xs transition shadow-lg shadow-[#7BA05B]/20 cursor-pointer"
            >
              Submit for Verification
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
