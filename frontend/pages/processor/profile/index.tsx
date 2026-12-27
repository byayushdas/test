import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/pages/api/auth/[...nextauth]";
import { GetServerSideProps } from "next";
import { useRouter } from "next/router";
import Head from "next/head";
import { User, CheckCircle2, Factory } from "lucide-react";
import MetaMaskWalletConnect from "../../../components/shared/MetaMaskWalletConnect";
import ProfileHeaderCard from "../../../components/profile/ProfileHeaderCard";
import AadhaarKycSection from "../../../components/profile/AadhaarKycSection";
import BankAccountSection from "../../../components/profile/BankAccountSection";
import LocationPickerField from "../../../components/profile/LocationPickerField";
import RatingsSection from "../../../components/profile/RatingsSection";
import { validateBankAndKycForSave } from "../../../utils/profileValidation";

export default function ProcessorProfilePage() {
  const { data: session, status, update: updateSession } = useSession();
  const router = useRouter();

  const targetUserId = (router.query.id as string) || session?.user?.id;

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [editMode, setEditMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });

  const [name, setName] = useState("");
  const [profileImage, setProfileImage] = useState("");
  const [profilePhotoSizeBytes, setProfilePhotoSizeBytes] = useState<number | null>(null);

  const [aadhaarNumber, setAadhaarNumber] = useState("");
  const [aadhaarMasked, setAadhaarMasked] = useState("");
  const [aadhaarPdfPath, setAadhaarPdfPath] = useState("");
  const [aadhaarPdfUrl, setAadhaarPdfUrl] = useState("");
  const [aadhaarPdfSizeBytes, setAadhaarPdfSizeBytes] = useState<number | null>(null);
  const [kycStatus, setKycStatus] = useState("Pending Verification");

  const [facilityName, setFacilityName] = useState("");
  const [facilityLocation, setFacilityLocation] = useState("");
  const [formattedAddress, setFormattedAddress] = useState("");
  const [googlePlaceId, setGooglePlaceId] = useState("");
  const [latitude, setLatitude] = useState<number | undefined>();
  const [longitude, setLongitude] = useState<number | undefined>();
  const [processingCapacity, setProcessingCapacity] = useState("");
  const [mainProcessedProducts, setMainProcessedProducts] = useState("");
  const [complianceStandards, setComplianceStandards] = useState("");

  const [bankName, setBankName] = useState("");
  const [accountHolderName, setAccountHolderName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifscCode, setIfscCode] = useState("");
  const [branchCode, setBranchCode] = useState("");
  const [branchLocation, setBranchLocation] = useState("");

  const [walletAddress, setWalletAddress] = useState("");

  useEffect(() => {
    if (targetUserId) {
      fetchProfile(targetUserId);
    } else if (status !== "loading") {
      setLoading(false);
    }
  }, [targetUserId, status]);

  const fetchProfile = async (userId: string) => {
    try {
      const res = await fetch(`/api/users/${userId}`);
      if (res.ok) {
        const data = await res.json();
        setUser(data);
        populateForm(data);
      } else if (session?.user) {
        const fallbackData = {
          id: session.user.id,
          name: session.user.name || "",
          email: session.user.email || "",
          processorId: (session.user as any)?.processorId || "",
          role: "PROCESSOR",
        };
        setUser(fallbackData);
        populateForm(fallbackData);
      }
    } catch (err) {
      console.error("Error loading processor profile", err);
    } finally {
      setLoading(false);
    }
  };

  const populateForm = (data: any) => {
    const kyc = data.kycDetails || {};
    const bank = data.bankDetails || {};
    const proc = data.processorDetails || {};

    setName(data.name || "");
    setProfileImage(data.profileImage || data.profilePhoto || "");
    setProfilePhotoSizeBytes(data.profilePhotoSizeBytes ?? null);

    setAadhaarNumber("");
    setAadhaarMasked(kyc.aadhaarMasked || kyc.aadhaarNumber || "");
    setAadhaarPdfPath(kyc.aadhaarPdfPath || "");
    setAadhaarPdfUrl(kyc.aadhaarPdfUrl || "");
    setAadhaarPdfSizeBytes(kyc.aadhaarPdfSizeBytes ?? null);
    setKycStatus(kyc.kycStatus || "Pending Verification");

    setBankName(bank.bankName || "");
    setAccountHolderName(bank.accountHolderName || "");
    setAccountNumber(bank.accountNumber || "");
    setIfscCode(bank.ifscCode || "");
    setBranchCode(bank.branchCode || "");
    setBranchLocation(bank.branchLocation || "");

    setWalletAddress(data.walletAddress || "");

    setFacilityName(proc.facilityName || "");
    setFacilityLocation(proc.facilityLocation || "");
    setFormattedAddress(proc.formattedAddress || "");
    setGooglePlaceId(proc.googlePlaceId || "");
    setLatitude(proc.latitude ?? undefined);
    setLongitude(proc.longitude ?? undefined);
    setProcessingCapacity(proc.processingCapacity || "");
    setMainProcessedProducts(proc.mainProcessedProducts || "");
    setComplianceStandards(proc.complianceStandards || "");
  };

  const saveProfile = async (requireCompleteKyc = false) => {
    setMessage({ type: "", text: "" });
    const validationError = validateBankAndKycForSave({
      aadhaarNumber,
      aadhaarPdfPath,
      aadhaarMasked,
      accountNumber,
      ifscCode,
      requireCompleteKyc,
    });
    if (validationError) {
      setMessage({ type: "error", text: validationError });
      return false;
    }

    setSaving(true);
    try {
      if (targetUserId) {
        const payload = {
          name,
          profileImage,
          ...(profilePhotoSizeBytes ? { profilePhotoSizeBytes } : {}),
          kycDetails: {
            ...(aadhaarNumber ? { aadhaarNumber } : {}),
            aadhaarPdfPath,
            ...(aadhaarPdfSizeBytes ? { aadhaarPdfSizeBytes } : {}),
            submitKyc: requireCompleteKyc,
          },
          processorDetails: {
            facilityName,
            facilityLocation,
            formattedAddress,
            googlePlaceId,
            latitude,
            longitude,
            processingCapacity,
            mainProcessedProducts,
            complianceStandards,
          },
          bankDetails: {
            bankName,
            accountHolderName,
            accountNumber,
            ifscCode,
            branchCode,
            branchLocation,
          },
          walletAddress,
        };

        const res = await fetch(`/api/users/${targetUserId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          const updated = await res.json();
          setUser(updated);
          populateForm(updated);
          if (session?.user?.id === targetUserId) {
            await updateSession({ image: updated.profileImage || null });
          }
        } else {
          const errorData = await res.json().catch(() => ({}));
          throw new Error(errorData.message || `Save failed with status ${res.status}`);
        }
      }
      setEditMode(false);
      window.dispatchEvent(
        new CustomEvent("profileUpdated", { detail: { profilePhoto: profileImage } })
      );
      setMessage({
        type: "success",
        text: requireCompleteKyc
          ? "KYC documents submitted successfully! Status is now Pending Admin Approval."
          : "Profile information & KYC documents saved successfully!",
      });
      return true;
    } catch (err) {
      setMessage({
        type: "error",
        text: `Failed to save profile: ${(err as Error).message || "Unknown error"}`,
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (user) populateForm(user);
    setEditMode(false);
    setMessage({ type: "", text: "" });
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-[#283025]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-[#7BA05B] border-t-transparent rounded-full animate-spin"></div>
          <span className="text-sm font-bold text-[#69705E]">Loading Profile...</span>
        </div>
      </div>
    );
  }

  const processorId =
    user?.roleId || user?.processorId || (session?.user as any)?.processorId || "S2S-PRC-0001";

  return (
    <div className="min-h-screen relative text-[#283025] pt-6 pb-20 z-20">
      <Head>
        <title>{name || "Processor Profile"} | Seed2Shelf</title>
      </Head>

      <div className="relative z-10 max-w-4xl mx-auto px-6 py-8 space-y-8">
        {message.text && (
          <div
            className={`p-4 rounded-2xl border text-sm font-bold flex items-center gap-2 ${
              message.type === "success"
                ? "bg-[#7BA05B]/10 border-[#7BA05B]/20 text-[#58664C]"
                : "bg-red-500/10 border-red-500/20 text-red-500"
            }`}
          >
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{message.text}</span>
          </div>
        )}

        <ProfileHeaderCard
          roleLabel="PROCESSOR"
          verifiedLabel="VERIFIED PROCESSOR"
          fallbackInitial="P"
          name={name}
          roleUniqueId={processorId}
          profileImage={profileImage}
          kycStatus={kycStatus}
          averageRating={user?.averageRating}
          reviewCount={user?.reviewCount}
          editMode={editMode}
          saving={saving}
          onEditClick={() => setEditMode(true)}
          onSaveClick={() => saveProfile(false)}
          onCancelClick={handleCancel}
          onProfilePhotoUploaded={({ url, sizeBytes }) => {
            setProfileImage(url);
            setProfilePhotoSizeBytes(sizeBytes);
          }}
          onError={(text) => setMessage({ type: "error", text })}
          onSuccess={(text) => setMessage({ type: "success", text })}
        />

        {/* Public Identity Section */}
        <div className="bg-[#FEFAE0] p-8 rounded-3xl border border-[#CCD5AE] shadow-2xl space-y-6">
          <h2 className="text-lg font-bold text-[#58664C] flex items-center gap-2">
            <User className="w-5 h-5 text-[#7BA05B]" />
            Public Identity
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
            <div>
              <label className="text-xs text-[#69705E] font-bold uppercase block mb-2">Name</label>
              {editMode ? (
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-4 py-3 text-[#283025] focus:outline-none focus:border-[#7BA05B] transition"
                />
              ) : (
                <div className="p-4 bg-[#FAEDCD] rounded-2xl border border-[#CCD5AE] font-semibold text-[#283025]">
                  {name || "N/A"}
                </div>
              )}
            </div>

            <div>
              <label className="text-xs text-[#69705E] font-bold uppercase block mb-2">
                Role ID (Unique ID)
              </label>
              <div className="p-4 bg-[#FAEDCD] rounded-2xl border border-[#CCD5AE] font-bold text-[#7BA05B]">
                {processorId}
              </div>
            </div>
          </div>
        </div>

        <AadhaarKycSection
          editMode={editMode}
          kycStatus={kycStatus}
          aadhaarNumber={aadhaarNumber}
          aadhaarMasked={aadhaarMasked}
          aadhaarPdfPath={aadhaarPdfPath}
          aadhaarPdfUrl={aadhaarPdfUrl}
          aadhaarPdfSizeBytes={aadhaarPdfSizeBytes}
          onAadhaarNumberChange={setAadhaarNumber}
          onPdfUploaded={({ path, url, sizeBytes }) => {
            setAadhaarPdfPath(path);
            setAadhaarPdfUrl(url);
            setAadhaarPdfSizeBytes(sizeBytes);
          }}
          onSubmitForVerification={() => saveProfile(true)}
          onError={(text) => setMessage({ type: "error", text })}
          onSuccess={(text) => setMessage({ type: "success", text })}
        />

        <BankAccountSection
          editMode={editMode}
          bankName={bankName}
          accountHolderName={accountHolderName}
          accountNumber={accountNumber}
          ifscCode={ifscCode}
          branchCode={branchCode}
          branchLocation={branchLocation}
          onBankNameChange={setBankName}
          onAccountHolderNameChange={setAccountHolderName}
          onAccountNumberChange={setAccountNumber}
          onIfscCodeChange={setIfscCode}
          onBranchCodeChange={setBranchCode}
          onBranchLocationChange={setBranchLocation}
        />

        <MetaMaskWalletConnect
          initialWalletAddress={walletAddress}
          onWalletConnected={(addr) => setWalletAddress(addr)}
          onWalletDisconnected={() => setWalletAddress("")}
        />

        {/* Registered Facility Record Section */}
        <div className="bg-[#FEFAE0] p-8 rounded-3xl border border-[#CCD5AE] shadow-2xl space-y-6">
          <h2 className="text-lg font-bold text-[#58664C] flex items-center gap-2">
            <Factory className="w-5 h-5 text-[#7BA05B]" />
            Registered Facility Record
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
            <div>
              <label className="text-xs text-[#69705E] font-bold uppercase block mb-2">
                Facility Name
              </label>
              {editMode ? (
                <input
                  type="text"
                  value={facilityName}
                  onChange={(e) => setFacilityName(e.target.value)}
                  placeholder="Enter facility name"
                  className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-4 py-3 text-[#283025] focus:outline-none focus:border-[#7BA05B] transition"
                />
              ) : (
                <div className="p-4 bg-[#FAEDCD] rounded-2xl border border-[#CCD5AE] font-semibold text-[#283025]">
                  {facilityName || "Not Registered"}
                </div>
              )}
            </div>

            <div>
              <label className="text-xs text-[#69705E] font-bold uppercase block mb-2">
                Processing Capacity
              </label>
              {editMode ? (
                <input
                  type="text"
                  value={processingCapacity}
                  onChange={(e) => setProcessingCapacity(e.target.value)}
                  placeholder="e.g. 100 Tons/day"
                  className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-4 py-3 text-[#283025] focus:outline-none focus:border-[#7BA05B] transition"
                />
              ) : (
                <div className="p-4 bg-[#FAEDCD] rounded-2xl border border-[#CCD5AE] font-semibold text-[#283025]">
                  {processingCapacity || "Not Registered"}
                </div>
              )}
            </div>

            <LocationPickerField
              label="Facility Location (Google Maps Auto-Fill & Preview)"
              editMode={editMode}
              location={facilityLocation}
              formattedAddress={formattedAddress}
              googlePlaceId={googlePlaceId}
              latitude={latitude}
              longitude={longitude}
              onLocationChange={(loc) => {
                setFacilityLocation(loc.location);
                if (loc.formattedAddress !== undefined) setFormattedAddress(loc.formattedAddress);
                if (loc.googlePlaceId !== undefined) setGooglePlaceId(loc.googlePlaceId);
                setLatitude(loc.latitude);
                setLongitude(loc.longitude);
              }}
              onError={(text) => setMessage({ type: "error", text })}
            />

            <div>
              <label className="text-xs text-[#69705E] font-bold uppercase block mb-2">
                Main Processed Products
              </label>
              {editMode ? (
                <input
                  type="text"
                  value={mainProcessedProducts}
                  onChange={(e) => setMainProcessedProducts(e.target.value)}
                  placeholder="e.g. Tomato Puree, Ketchup"
                  className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-4 py-3 text-[#283025] focus:outline-none focus:border-[#7BA05B] transition"
                />
              ) : (
                <div className="p-4 bg-[#FAEDCD] rounded-2xl border border-[#CCD5AE] font-semibold text-[#283025]">
                  {mainProcessedProducts || "Not Registered"}
                </div>
              )}
            </div>

            <div>
              <label className="text-xs text-[#69705E] font-bold uppercase block mb-2">
                Compliance Standards
              </label>
              {editMode ? (
                <input
                  type="text"
                  value={complianceStandards}
                  onChange={(e) => setComplianceStandards(e.target.value)}
                  placeholder="e.g. ISO 9001, HACCP"
                  className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-4 py-3 text-[#283025] focus:outline-none focus:border-[#7BA05B] transition"
                />
              ) : (
                <div className="p-4 bg-[#FAEDCD] rounded-2xl border border-[#CCD5AE] font-semibold text-[#283025]">
                  {complianceStandards || "Not Registered"}
                </div>
              )}
            </div>
          </div>
        </div>

        <RatingsSection
          profileUserId={user?.id || targetUserId}
          currentUserId={session?.user?.id}
          averageRating={user?.averageRating}
          reviewCount={user?.reviewCount}
          ownProfileNote="You cannot review your own profile. Your average rating is calculated based on reviews from farmers and distributors."
          onRatingSubmitted={(avg, count) =>
            setUser((prev: any) => (prev ? { ...prev, averageRating: avg, reviewCount: count } : prev))
          }
        />
      </div>
    </div>
  );
}

export const getServerSideProps: GetServerSideProps = async (context) => {
  try {
    const session = await getServerSession(context.req, context.res, authOptions);
    if (session?.user) {
      return { props: { user: JSON.parse(JSON.stringify(session.user)) } };
    }
  } catch (err) {
    console.error("Session fetch error:", err);
  }
  return {
    props: {
      user: null,
    },
  };
};
