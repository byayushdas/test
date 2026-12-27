import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/router";
import Head from "next/head";
import { User, CheckCircle2, Sprout } from "lucide-react";
import { KYCVerificationStatus } from "../../../types/kyc";
import MetaMaskWalletConnect from "../../../components/shared/MetaMaskWalletConnect";
import ProfileHeaderCard from "../../../components/profile/ProfileHeaderCard";
import AadhaarKycSection from "../../../components/profile/AadhaarKycSection";
import BankAccountSection from "../../../components/profile/BankAccountSection";
import LocationPickerField from "../../../components/profile/LocationPickerField";
import RatingsSection from "../../../components/profile/RatingsSection";
import { validateBankAndKycForSave } from "../../../utils/profileValidation";

export default function FarmerProfilePage() {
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
  const [kycStatus, setKycStatus] = useState<string>(KYCVerificationStatus.PENDING);

  const [farmName, setFarmName] = useState("");
  const [farmLocation, setFarmLocation] = useState("");
  const [formattedAddress, setFormattedAddress] = useState("");
  const [googlePlaceId, setGooglePlaceId] = useState("");
  const [latitude, setLatitude] = useState<number | undefined>();
  const [longitude, setLongitude] = useState<number | undefined>();
  const [totalLandArea, setTotalLandArea] = useState("");
  const [mainCultivatedCrops, setMainCultivatedCrops] = useState("");
  const [farmingPractice, setFarmingPractice] = useState("");

  const [bankName, setBankName] = useState("");
  const [accountHolderName, setAccountHolderName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifscCode, setIfscCode] = useState("");
  const [branchCode, setBranchCode] = useState("");
  const [branchLocation, setBranchLocation] = useState("");

  const [walletAddress, setWalletAddress] = useState("");

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/");
      return;
    }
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
          farmerId: (session.user as any)?.farmerId || "",
          role: "FARMER",
        };
        setUser(fallbackData);
        populateForm(fallbackData);
      }
    } catch (err) {
      console.error("Error loading farmer profile", err);
    } finally {
      setLoading(false);
    }
  };

  const populateForm = (data: any) => {
    const kyc = data.kycDetails || {};
    const bank = data.bankDetails || {};
    const farm = data.farmDetails || {};

    setName(data.name || "");
    setProfileImage(data.profileImage || data.profilePhoto || "");
    setProfilePhotoSizeBytes(data.profilePhotoSizeBytes ?? null);

    setAadhaarNumber("");
    setAadhaarMasked(kyc.aadhaarMasked || kyc.aadhaarNumber || "");
    setAadhaarPdfPath(kyc.aadhaarPdfPath || "");
    setAadhaarPdfUrl(kyc.aadhaarPdfUrl || "");
    setAadhaarPdfSizeBytes(kyc.aadhaarPdfSizeBytes ?? null);
    setKycStatus(kyc.kycStatus || KYCVerificationStatus.PENDING);

    setBankName(bank.bankName || "");
    setAccountHolderName(bank.accountHolderName || "");
    setAccountNumber(bank.accountNumber || "");
    setIfscCode(bank.ifscCode || "");
    setBranchCode(bank.branchCode || "");
    setBranchLocation(bank.branchLocation || "");

    setWalletAddress(data.walletAddress || "");

    setFarmName(farm.farmName || "");
    setFarmLocation(farm.farmLocation || "");
    setFormattedAddress(farm.formattedAddress || "");
    setGooglePlaceId(farm.googlePlaceId || "");
    setLatitude(farm.latitude ?? undefined);
    setLongitude(farm.longitude ?? undefined);
    setTotalLandArea(farm.totalLandArea || "");
    setMainCultivatedCrops(farm.mainCultivatedCrops ? farm.mainCultivatedCrops.join(", ") : "");
    setFarmingPractice(farm.farmingPractice || "");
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
          farmDetails: {
            farmName,
            farmLocation,
            formattedAddress,
            googlePlaceId,
            latitude,
            longitude,
            totalLandArea,
            mainCultivatedCrops:
              typeof mainCultivatedCrops === "string"
                ? mainCultivatedCrops
                    .split(",")
                    .map((c) => c.trim())
                    .filter(Boolean)
                : mainCultivatedCrops,
            farmingPractice,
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
          ? "KYC Aadhaar PDF submitted for Admin review!"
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

  if (loading || status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center text-[#283025]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-[#7BA05B] border-t-transparent rounded-full animate-spin"></div>
          <span className="text-sm font-bold text-[#69705E]">Loading Profile...</span>
        </div>
      </div>
    );
  }

  const farmerId =
    user?.roleId || user?.farmerId || (session?.user as any)?.farmerId || "S2S-FRM-0001";

  return (
    <div className="min-h-screen relative text-[#283025] pt-6 pb-20 z-20">
      <Head>
        <title>{name || "Farmer Profile"} | Seed2Shelf</title>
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
          roleLabel="Farmer"
          verifiedLabel="Verified Farmer"
          fallbackInitial="F"
          name={name}
          roleUniqueId={farmerId}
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
                {farmerId}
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

        {/* Registered Farm Record Section */}
        <div className="bg-[#FEFAE0] p-8 rounded-3xl border border-[#CCD5AE] shadow-2xl space-y-6">
          <h2 className="text-lg font-bold text-[#58664C] flex items-center gap-2">
            <Sprout className="w-5 h-5 text-[#7BA05B]" />
            Registered Farm Record
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
            <div>
              <label className="text-xs text-[#69705E] font-bold uppercase block mb-2">
                Farm Name
              </label>
              {editMode ? (
                <input
                  type="text"
                  value={farmName}
                  onChange={(e) => setFarmName(e.target.value)}
                  placeholder="Enter farm name"
                  className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-4 py-3 text-[#283025] focus:outline-none focus:border-[#7BA05B] transition"
                />
              ) : (
                <div className="p-4 bg-[#FAEDCD] rounded-2xl border border-[#CCD5AE] font-semibold text-[#283025]">
                  {farmName || "Not Registered"}
                </div>
              )}
            </div>

            <div>
              <label className="text-xs text-[#69705E] font-bold uppercase block mb-2">
                Total Land Area
              </label>
              {editMode ? (
                <input
                  type="text"
                  value={totalLandArea}
                  onChange={(e) => setTotalLandArea(e.target.value)}
                  placeholder="e.g. 50 Acres"
                  className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-4 py-3 text-[#283025] focus:outline-none focus:border-[#7BA05B] transition"
                />
              ) : (
                <div className="p-4 bg-[#FAEDCD] rounded-2xl border border-[#CCD5AE] font-semibold text-[#283025]">
                  {totalLandArea ? `${totalLandArea} Acres` : "Not Registered"}
                </div>
              )}
            </div>

            <LocationPickerField
              label="Farm Location (Google Maps Auto-Fill & Preview)"
              editMode={editMode}
              location={farmLocation}
              formattedAddress={formattedAddress}
              googlePlaceId={googlePlaceId}
              latitude={latitude}
              longitude={longitude}
              onLocationChange={(loc) => {
                setFarmLocation(loc.location);
                if (loc.formattedAddress !== undefined) setFormattedAddress(loc.formattedAddress);
                if (loc.googlePlaceId !== undefined) setGooglePlaceId(loc.googlePlaceId);
                setLatitude(loc.latitude);
                setLongitude(loc.longitude);
              }}
              onError={(text) => setMessage({ type: "error", text })}
            />

            <div>
              <label className="text-xs text-[#69705E] font-bold uppercase block mb-2">
                Main Cultivated Crops
              </label>
              {editMode ? (
                <input
                  type="text"
                  value={mainCultivatedCrops}
                  onChange={(e) => setMainCultivatedCrops(e.target.value)}
                  placeholder="Comma separated crops"
                  className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-4 py-3 text-[#283025] focus:outline-none focus:border-[#7BA05B] transition"
                />
              ) : (
                <div className="p-4 bg-[#FAEDCD] rounded-2xl border border-[#CCD5AE] font-semibold text-[#283025]">
                  {mainCultivatedCrops || "Not Registered"}
                </div>
              )}
            </div>

            <div>
              <label className="text-xs text-[#69705E] font-bold uppercase block mb-2">
                Farming Practice
              </label>
              {editMode ? (
                <input
                  type="text"
                  value={farmingPractice}
                  onChange={(e) => setFarmingPractice(e.target.value)}
                  placeholder="e.g. Organic, Conventional"
                  className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-4 py-3 text-[#283025] focus:outline-none focus:border-[#7BA05B] transition"
                />
              ) : (
                <div className="p-4 bg-[#FAEDCD] rounded-2xl border border-[#CCD5AE] font-semibold text-[#283025]">
                  {farmingPractice || "Not Registered"}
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
          ownProfileNote="You cannot review your own profile. Your average rating is calculated based on reviews from processors."
          onRatingSubmitted={(avg, count) =>
            setUser((prev: any) => (prev ? { ...prev, averageRating: avg, reviewCount: count } : prev))
          }
        />
      </div>
    </div>
  );
}
