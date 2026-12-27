import React, { useEffect, useRef, useState } from "react";
import { Building2, CheckCircle2, AlertCircle, Loader2, Search } from "lucide-react";
import {
  extractBranchCodeFromIfsc,
  isValidIndianAccountNumber,
  isValidIndianIfsc,
  sanitizeAccountNumberInput,
  sanitizeIfscInput,
} from "@/utils/profileValidation";

interface BankAccountSectionProps {
  editMode: boolean;
  bankName: string;
  accountHolderName: string;
  accountNumber: string;
  ifscCode: string;
  branchCode: string;
  branchLocation: string;
  onBankNameChange: (val: string) => void;
  onAccountHolderNameChange: (val: string) => void;
  onAccountNumberChange: (val: string) => void;
  onIfscCodeChange: (val: string) => void;
  onBranchCodeChange: (val: string) => void;
  onBranchLocationChange: (val: string) => void;
}

export default function BankAccountSection({
  editMode,
  bankName,
  accountHolderName,
  accountNumber,
  ifscCode,
  branchCode,
  branchLocation,
  onBankNameChange,
  onAccountHolderNameChange,
  onAccountNumberChange,
  onIfscCodeChange,
  onBranchCodeChange,
  onBranchLocationChange,
}: BankAccountSectionProps) {
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupStatus, setLookupStatus] = useState<{
    type: "idle" | "verified" | "error";
    text: string;
  }>({ type: "idle", text: "" });
  const lastFetchedIfscRef = useRef<string>("");

  const lookupIfsc = async (rawCode: string) => {
    const clean = sanitizeIfscInput(rawCode);
    if (!isValidIndianIfsc(clean)) {
      setLookupStatus({
        type: "error",
        text: "IFSC must be 11 characters: 4 letters + 0 + 6 alphanumeric (e.g. SBIN0001234).",
      });
      return;
    }

    setLookingUp(true);
    setLookupStatus({ type: "idle", text: "" });
    try {
      const res = await fetch(`/api/bank/ifsc?code=${encodeURIComponent(clean)}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success || !json.data) {
        setLookupStatus({
          type: "error",
          text: json.message || `No bank branch found for IFSC ${clean}.`,
        });
        return;
      }

      const info = json.data;
      lastFetchedIfscRef.current = clean;
      if (info.bankName) onBankNameChange(info.bankName);
      onBranchCodeChange(info.branchCode || extractBranchCodeFromIfsc(clean));
      if (info.branchLocation) onBranchLocationChange(info.branchLocation);

      setLookupStatus({
        type: "verified",
        text: `Verified: ${info.bankName} — Branch ${info.branchName} (${info.branchCode})`,
      });
    } catch {
      setLookupStatus({
        type: "error",
        text: "Unable to verify IFSC automatically right now. You can enter bank details manually.",
      });
    } finally {
      setLookingUp(false);
    }
  };

  useEffect(() => {
    if (!editMode) {
      setLookupStatus({ type: "idle", text: "" });
      return;
    }
    const clean = sanitizeIfscInput(ifscCode);
    if (clean.length === 11 && isValidIndianIfsc(clean) && lastFetchedIfscRef.current !== clean) {
      onBranchCodeChange(extractBranchCodeFromIfsc(clean));
      lookupIfsc(clean);
    } else if (clean.length < 11) {
      lastFetchedIfscRef.current = "";
      if (clean.length === 0) {
        setLookupStatus({ type: "idle", text: "" });
      }
    }
  }, [ifscCode, editMode]);

  const effectiveBranchCode = branchCode || extractBranchCodeFromIfsc(ifscCode);

  return (
    <div className="bg-[#FEFAE0] p-8 rounded-3xl border border-[#CCD5AE] shadow-2xl space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-lg font-bold text-[#58664C] flex items-center gap-2">
          <Building2 className="w-5 h-5 text-[#7BA05B]" />
          Bank Account Details (Indian Bank Format)
        </h2>
        <span className="text-[11px] font-semibold text-[#69705E] bg-[#FAEDCD] border border-[#CCD5AE] px-3 py-1 rounded-full">
          Auto-fills Bank &amp; Branch from IFSC
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
        <div>
          <label className="text-xs text-[#69705E] font-bold uppercase block mb-2">
            IFSC Code (11 Characters)
          </label>
          {editMode ? (
            <div className="space-y-1.5">
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={11}
                  value={ifscCode}
                  onChange={(e) => {
                    const cleaned = sanitizeIfscInput(e.target.value);
                    onIfscCodeChange(cleaned);
                    onBranchCodeChange(extractBranchCodeFromIfsc(cleaned));
                  }}
                  placeholder="e.g. SBIN0001234"
                  className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-4 py-3 text-[#283025] focus:outline-none focus:border-[#7BA05B] transition font-mono uppercase"
                />
                <button
                  type="button"
                  disabled={lookingUp || ifscCode.length !== 11}
                  onClick={() => lookupIfsc(ifscCode)}
                  className="shrink-0 px-3.5 py-2.5 rounded-xl bg-[#7BA05B]/15 hover:bg-[#7BA05B]/25 border border-[#7BA05B]/30 text-[#58664C] font-bold text-xs flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                >
                  {lookingUp ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Search className="w-4 h-4" />
                  )}
                  Lookup
                </button>
              </div>
              {ifscCode.length > 0 && !isValidIndianIfsc(ifscCode) && (
                <p className="text-[11px] text-amber-700 font-medium">
                  Format: 4 letters + &apos;0&apos; + 6 alphanumeric chars (e.g. HDFC0001234)
                </p>
              )}
              {lookupStatus.type === "verified" && (
                <p className="text-[11px] text-[#58664C] font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#7BA05B] shrink-0" />
                  <span>{lookupStatus.text}</span>
                </p>
              )}
              {lookupStatus.type === "error" && (
                <p className="text-[11px] text-red-600 font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{lookupStatus.text}</span>
                </p>
              )}
            </div>
          ) : (
            <div className="p-4 bg-[#FAEDCD] rounded-2xl border border-[#CCD5AE] font-semibold text-[#283025] font-mono uppercase">
              {ifscCode || "Not Provided"}
            </div>
          )}
        </div>

        <div>
          <label className="text-xs text-[#69705E] font-bold uppercase block mb-2">
            Account Number (9–18 Digits)
          </label>
          {editMode ? (
            <div className="space-y-1.5">
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={18}
                value={accountNumber}
                onChange={(e) => onAccountNumberChange(sanitizeAccountNumberInput(e.target.value))}
                placeholder="9 to 18 digit account number"
                className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-4 py-3 text-[#283025] focus:outline-none focus:border-[#7BA05B] transition font-mono"
              />
              {accountNumber.length > 0 && !isValidIndianAccountNumber(accountNumber) && (
                <p className="text-[11px] text-amber-700 font-medium">
                  Indian bank account numbers must be 9 to 18 numeric digits ({accountNumber.length}/18).
                </p>
              )}
            </div>
          ) : (
            <div className="p-4 bg-[#FAEDCD] rounded-2xl border border-[#CCD5AE] font-semibold text-[#283025] font-mono">
              {accountNumber ? `•••• •••• ${accountNumber.slice(-4)}` : "Not Provided"}
            </div>
          )}
        </div>

        <div>
          <label className="text-xs text-[#69705E] font-bold uppercase block mb-2">Bank Name</label>
          {editMode ? (
            <input
              type="text"
              value={bankName}
              onChange={(e) => onBankNameChange(e.target.value)}
              placeholder="Auto-filled from IFSC or enter manually"
              className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-4 py-3 text-[#283025] focus:outline-none focus:border-[#7BA05B] transition"
            />
          ) : (
            <div className="p-4 bg-[#FAEDCD] rounded-2xl border border-[#CCD5AE] font-semibold text-[#283025]">
              {bankName || "Not Provided"}
            </div>
          )}
        </div>

        <div>
          <label className="text-xs text-[#69705E] font-bold uppercase block mb-2">
            Account Holder Name
          </label>
          {editMode ? (
            <input
              type="text"
              value={accountHolderName}
              onChange={(e) => onAccountHolderNameChange(e.target.value)}
              placeholder="Name as per bank passbook"
              className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-4 py-3 text-[#283025] focus:outline-none focus:border-[#7BA05B] transition"
            />
          ) : (
            <div className="p-4 bg-[#FAEDCD] rounded-2xl border border-[#CCD5AE] font-semibold text-[#283025]">
              {accountHolderName || "Not Provided"}
            </div>
          )}
        </div>

        <div>
          <label className="text-xs text-[#69705E] font-bold uppercase block mb-2">
            Branch Number / Code (From IFSC)
          </label>
          {editMode ? (
            <input
              type="text"
              maxLength={6}
              value={effectiveBranchCode}
              onChange={(e) => onBranchCodeChange(e.target.value.toUpperCase().slice(0, 6))}
              placeholder="6-char branch code (e.g. 001234)"
              className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-4 py-3 text-[#283025] focus:outline-none focus:border-[#7BA05B] transition font-mono uppercase"
            />
          ) : (
            <div className="p-4 bg-[#FAEDCD] rounded-2xl border border-[#CCD5AE] font-semibold text-[#283025] font-mono uppercase">
              {effectiveBranchCode || "Not Provided"}
            </div>
          )}
        </div>

        <div>
          <label className="text-xs text-[#69705E] font-bold uppercase block mb-2">
            Branch Location
          </label>
          {editMode ? (
            <input
              type="text"
              value={branchLocation}
              onChange={(e) => onBranchLocationChange(e.target.value)}
              placeholder="Auto-filled from IFSC (Branch, City, State)"
              className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-4 py-3 text-[#283025] focus:outline-none focus:border-[#7BA05B] transition"
            />
          ) : (
            <div className="p-4 bg-[#FAEDCD] rounded-2xl border border-[#CCD5AE] font-semibold text-[#283025]">
              {branchLocation || "Not Provided"}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
