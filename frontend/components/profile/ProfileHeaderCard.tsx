import React, { useRef, useState } from "react";
import { Camera, CheckCircle2, Save, Star, UserCog, X } from "lucide-react";
import { validateProfilePhotoFile } from "@/utils/profileValidation";

interface ProfileHeaderCardProps {
  roleLabel: string;
  verifiedLabel: string;
  fallbackInitial: string;
  name: string;
  roleUniqueId: string;
  profileImage: string;
  kycStatus: string;
  averageRating?: number;
  reviewCount?: number;
  editMode: boolean;
  saving: boolean;
  onEditClick: () => void;
  onSaveClick: () => void;
  onCancelClick: () => void;
  onProfilePhotoUploaded: (payload: { url: string; sizeBytes: number }) => void;
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
}

export default function ProfileHeaderCard({
  roleLabel,
  verifiedLabel,
  fallbackInitial,
  name,
  roleUniqueId,
  profileImage,
  kycStatus,
  averageRating,
  reviewCount,
  editMode,
  saving,
  onEditClick,
  onSaveClick,
  onCancelClick,
  onProfilePhotoUploaded,
  onError,
  onSuccess,
}: ProfileHeaderCardProps) {
  const profileImageInputRef = useRef<HTMLInputElement>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const toBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (err) => reject(err);
    });

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const validationError = validateProfilePhotoFile(file);
    if (validationError) {
      onError(validationError);
      return;
    }

    setUploadingPhoto(true);
    try {
      const base64 = await toBase64(file);
      const res = await fetch("/api/users/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file: base64, type: "profile" }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onError(data.message || "Failed to upload profile photo.");
        return;
      }

      onProfilePhotoUploaded({
        url: data.url,
        sizeBytes: data.sizeBytes || file.size,
      });
      onSuccess("Profile photo uploaded (Max 1 MB). Click Save to apply changes.");
    } catch {
      onError("Network error while uploading profile photo.");
    } finally {
      setUploadingPhoto(false);
    }
  };

  const hasRealRating = Boolean(
    averageRating !== undefined && averageRating !== null && reviewCount && reviewCount > 0
  );
  const isVerified = kycStatus === "Verified" || kycStatus === "Approved";

  return (
    <div className="bg-[#FEFAE0] p-8 md:p-10 rounded-3xl border border-[#CCD5AE] shadow-2xl relative overflow-hidden group">
      <div className="absolute right-0 top-0 w-80 h-80 bg-[#7BA05B]/5 rounded-full blur-3xl"></div>

      <div className="flex flex-col md:flex-row items-center justify-between gap-8 relative z-10">
        <div className="flex flex-col md:flex-row items-center gap-6">
          <div className="flex flex-col items-center shrink-0">
            <div
              className={`relative w-28 h-28 rounded-full border-2 border-[#7BA05B]/40 overflow-hidden bg-gradient-to-br from-[#FEFAE0] to-[#E9EDC9] flex items-center justify-center shadow-lg ${
                editMode ? "cursor-pointer hover:opacity-85 transition" : ""
              }`}
              onClick={() => editMode && !uploadingPhoto && profileImageInputRef.current?.click()}
              title={editMode ? "Upload profile photo (Max 1 MB)" : undefined}
            >
              {profileImage ? (
                <img src={profileImage} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <span className="text-4xl font-black text-[#7BA05B]">
                  {name ? name[0].toUpperCase() : fallbackInitial}
                </span>
              )}
              {editMode && (
                <div className="absolute inset-0 bg-white/70 flex flex-col items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                  <Camera className="w-5 h-5 text-[#1F2A1A]" />
                  <span className="text-[10px] font-bold text-[#1F2A1A] mt-0.5">
                    {uploadingPhoto ? "..." : "Max 1 MB"}
                  </span>
                </div>
              )}
            </div>

            {editMode && (
              <button
                type="button"
                disabled={uploadingPhoto}
                onClick={() => profileImageInputRef.current?.click()}
                className="mt-2 text-[11px] font-bold text-[#58664C] hover:text-[#283025] underline cursor-pointer disabled:opacity-50"
              >
                {uploadingPhoto ? "Uploading..." : "Change Photo (Max 1 MB)"}
              </button>
            )}

            <input
              type="file"
              ref={profileImageInputRef}
              onChange={handlePhotoChange}
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
            />

            {hasRealRating ? (
              <div className="pt-1 flex items-center gap-1.5 bg-[#FAEDCD] border border-[#CCD5AE] px-3 py-1 rounded-full text-center mt-2">
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                <span className="text-xs font-bold text-[#7BA05B]">
                  {Number(averageRating).toFixed(1)}
                </span>
                <span className="text-[10px] text-[#69705E] font-medium">({reviewCount})</span>
              </div>
            ) : (
              <span className="bg-[#FAEDCD] border border-[#CCD5AE] text-[#69705E] text-[11px] italic font-medium px-3.5 py-1 rounded-full text-center mt-2.5 inline-block">
                No reviews yet
              </span>
            )}
          </div>

          <div className="text-center md:text-left space-y-2">
            <div className="flex items-center justify-center md:justify-start gap-2.5 flex-wrap">
              <h1 className="text-3xl font-black text-[#283025]">{name || `${roleLabel} User`}</h1>
              {isVerified && (
                <span className="flex items-center gap-1 bg-[#7BA05B]/15 text-[#7BA05B] border border-[#7BA05B]/20 text-[10px] font-black uppercase px-2.5 py-1 rounded-full">
                  <CheckCircle2 className="w-3 h-3" />
                  {verifiedLabel}
                </span>
              )}
            </div>

            <div className="flex items-center justify-center md:justify-start gap-3">
              <span className="text-xs font-black uppercase tracking-wider text-[#7BA05B]">
                {roleLabel}
              </span>
              <span className="text-[#69705E]">•</span>
              <span className="font-mono text-xs font-extrabold text-[#283025] bg-[#FEFAE0] border border-[#CCD5AE] px-3 py-1 rounded-lg">
                ID: {roleUniqueId}
              </span>
            </div>
          </div>
        </div>

        <div className="shrink-0">
          {editMode ? (
            <div className="flex gap-3">
              <button
                type="button"
                onClick={onCancelClick}
                className="flex items-center gap-1.5 bg-[#FAEDCD] hover:bg-[#E9EDC9] text-[#69705E] border border-[#CCD5AE] px-4 py-2.5 rounded-xl font-bold text-xs transition cursor-pointer"
              >
                <X className="w-4 h-4" /> Cancel
              </button>
              <button
                type="button"
                onClick={onSaveClick}
                disabled={saving}
                className="flex items-center gap-1.5 bg-[#7BA05B] hover:bg-[#688A4D] text-[#1F2A1A] font-extrabold px-5 py-2.5 rounded-xl text-xs transition shadow-lg shadow-[#7BA05B]/20 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" /> {saving ? "Saving..." : "Save"}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onEditClick}
              className="px-4 py-2.5 rounded-xl bg-[#7BA05B]/10 hover:bg-[#7BA05B]/20 border border-[#7BA05B]/30 text-[#7BA05B] font-bold text-xs transition flex items-center gap-2 cursor-pointer shadow-sm"
            >
              <UserCog className="w-4 h-4 text-[#7BA05B]" />
              <span>Edit Profile</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
