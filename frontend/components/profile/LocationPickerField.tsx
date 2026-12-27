import React, { useEffect, useRef, useState } from "react";
import { LocateFixed, MapPin, ExternalLink, Search, Loader2 } from "lucide-react";

interface Suggestion {
  description: string;
  placeId: string | null;
  latitude?: number;
  longitude?: number;
  provider?: string;
}

interface LocationPickerFieldProps {
  label: string;
  editMode: boolean;
  location: string;
  formattedAddress: string;
  googlePlaceId: string;
  latitude?: number;
  longitude?: number;
  onLocationChange: (payload: {
    location: string;
    formattedAddress?: string;
    googlePlaceId?: string;
    latitude?: number;
    longitude?: number;
  }) => void;
  onError?: (msg: string) => void;
}

export default function LocationPickerField({
  label,
  editMode,
  location,
  formattedAddress,
  googlePlaceId,
  latitude,
  longitude,
  onLocationChange,
  onError,
}: LocationPickerFieldProps) {
  const [isLocating, setIsLocating] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const skipNextAutocompleteRef = useRef(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    if (!editMode) {
      setSuggestions([]);
      setShowDropdown(false);
      return;
    }

    if (skipNextAutocompleteRef.current) {
      skipNextAutocompleteRef.current = false;
      return;
    }

    const q = location.trim();
    if (q.length < 3) {
      setSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/maps/autocomplete?q=${encodeURIComponent(q)}`);
        const json = await res.json().catch(() => ({}));
        if (json.success && Array.isArray(json.data)) {
          setSuggestions(json.data);
          setShowDropdown(json.data.length > 0);
        }
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [location, editMode]);

  const handleSelectSuggestion = async (item: Suggestion) => {
    skipNextAutocompleteRef.current = true;
    setShowDropdown(false);

    if (item.latitude !== undefined && item.longitude !== undefined) {
      onLocationChange({
        location: item.description,
        formattedAddress: item.description,
        googlePlaceId: item.placeId || "",
        latitude: Number(item.latitude.toFixed(6)),
        longitude: Number(item.longitude.toFixed(6)),
      });
      return;
    }

    if (item.placeId) {
      try {
        const res = await fetch(`/api/maps/geocode?placeId=${encodeURIComponent(item.placeId)}`);
        const json = await res.json().catch(() => ({}));
        if (json.success && json.data) {
          onLocationChange({
            location: json.data.formattedAddress || item.description,
            formattedAddress: json.data.formattedAddress || item.description,
            googlePlaceId: json.data.placeId || item.placeId,
            latitude: json.data.latitude ?? latitude,
            longitude: json.data.longitude ?? longitude,
          });
          return;
        }
      } catch {
        // fallback below
      }
    }

    onLocationChange({
      location: item.description,
      formattedAddress: item.description,
      googlePlaceId: item.placeId || "",
      latitude,
      longitude,
    });
  };

  const handleDetectCurrentLocation = () => {
    if (!navigator.geolocation) {
      onError?.("Geolocation is not supported by your browser.");
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        try {
          const res = await fetch(`/api/maps/geocode?lat=${lat}&lng=${lng}`);
          const json = await res.json().catch(() => ({}));
          skipNextAutocompleteRef.current = true;
          if (json.success && json.data) {
            onLocationChange({
              location: json.data.formattedAddress || `${lat}, ${lng}`,
              formattedAddress: json.data.formattedAddress || `${lat}, ${lng}`,
              googlePlaceId: json.data.placeId || "",
              latitude: lat,
              longitude: lng,
            });
          } else {
            onLocationChange({
              location: `${lat}, ${lng}`,
              formattedAddress: `${lat}, ${lng}`,
              googlePlaceId: "",
              latitude: lat,
              longitude: lng,
            });
          }
        } catch {
          skipNextAutocompleteRef.current = true;
          onLocationChange({
            location: `${lat}, ${lng}`,
            formattedAddress: `${lat}, ${lng}`,
            googlePlaceId: "",
            latitude: lat,
            longitude: lng,
          });
        } finally {
          setIsLocating(false);
        }
      },
      (err) => {
        setIsLocating(false);
        onError?.(
          err?.message || "Unable to access your GPS location. Please allow location access or search manually."
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleManualGeocode = async () => {
    if (!location.trim()) return;
    setSearching(true);
    try {
      const res = await fetch(`/api/maps/geocode?address=${encodeURIComponent(location.trim())}`);
      const json = await res.json().catch(() => ({}));
      if (json.success && json.data) {
        skipNextAutocompleteRef.current = true;
        onLocationChange({
          location: json.data.formattedAddress || location.trim(),
          formattedAddress: json.data.formattedAddress || location.trim(),
          googlePlaceId: json.data.placeId || "",
          latitude: json.data.latitude ?? latitude,
          longitude: json.data.longitude ?? longitude,
        });
      } else {
        onError?.(json.message || "Could not locate that address on the map.");
      }
    } catch {
      onError?.("Failed to geocode address.");
    } finally {
      setSearching(false);
    }
  };

  const hasCoords =
    typeof latitude === "number" &&
    Number.isFinite(latitude) &&
    typeof longitude === "number" &&
    Number.isFinite(longitude);

  const publicGoogleMapsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const mapQuery = hasCoords
    ? `${latitude},${longitude}`
    : formattedAddress || location.trim();

  const embedUrl = mapQuery
    ? publicGoogleMapsKey
      ? `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(
          publicGoogleMapsKey
        )}&q=${encodeURIComponent(mapQuery)}&zoom=14`
      : `https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&t=&z=14&ie=UTF8&iwloc=&output=embed`
    : "";

  const externalMapsUrl = mapQuery
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`
    : "";

  return (
    <div ref={containerRef} className="md:col-span-2 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <label className="text-xs text-[#69705E] font-bold uppercase">{label}</label>
        {hasCoords && (
          <span className="text-[11px] font-mono font-bold text-[#58664C] bg-[#FAEDCD] border border-[#CCD5AE] px-2.5 py-0.5 rounded-full">
            GPS: {latitude?.toFixed(5)}, {longitude?.toFixed(5)}
          </span>
        )}
      </div>

      {editMode ? (
        <div className="relative space-y-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={location}
                onFocus={() => suggestions.length > 0 && setShowDropdown(true)}
                onChange={(e) =>
                  onLocationChange({
                    location: e.target.value,
                    formattedAddress,
                    googlePlaceId,
                    latitude,
                    longitude,
                  })
                }
                placeholder="Search address, village, city, or pin via GPS..."
                className="w-full bg-[#FAEDCD] border border-[#CCD5AE] rounded-xl px-4 py-3 pr-9 text-[#283025] focus:outline-none focus:border-[#7BA05B] transition"
              />
              {searching && (
                <Loader2 className="w-4 h-4 text-[#7BA05B] animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
              )}
            </div>

            <button
              type="button"
              onClick={handleManualGeocode}
              disabled={searching || !location.trim()}
              className="shrink-0 px-4 py-3 bg-[#FAEDCD] hover:bg-[#E9EDC9] border border-[#CCD5AE] text-[#58664C] rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              <Search className="w-4 h-4" />
              Pin Address
            </button>

            <button
              type="button"
              onClick={handleDetectCurrentLocation}
              disabled={isLocating}
              className="shrink-0 px-4 py-3 bg-[#7BA05B]/15 hover:bg-[#7BA05B]/25 border border-[#7BA05B]/30 text-[#58664C] rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
            >
              <LocateFixed className="w-4 h-4 text-[#7BA05B]" />
              {isLocating ? "Detecting..." : "Current Location"}
            </button>
          </div>

          {showDropdown && suggestions.length > 0 && (
            <div className="absolute left-0 right-0 z-30 bg-[#FEFAE0] border border-[#CCD5AE] rounded-xl shadow-xl overflow-hidden max-h-60 overflow-y-auto">
              {suggestions.map((item, idx) => (
                <button
                  key={`${item.placeId || idx}`}
                  type="button"
                  onClick={() => handleSelectSuggestion(item)}
                  className="w-full text-left px-4 py-2.5 text-xs text-[#283025] hover:bg-[#FAEDCD] transition flex items-start gap-2 border-b last:border-b-0 border-[#CCD5AE]/50 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#7BA05B] shrink-0 mt-0.5" />
                  <span>{item.description}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="p-4 bg-[#FAEDCD] rounded-2xl border border-[#CCD5AE] font-semibold text-[#283025] flex items-start gap-2">
          <MapPin className="w-4 h-4 text-[#7BA05B] shrink-0 mt-0.5" />
          <span>{formattedAddress || location || "Not Registered"}</span>
        </div>
      )}

      {/* Little Map Preview */}
      {embedUrl && (
        <div className="rounded-2xl overflow-hidden border border-[#CCD5AE] bg-[#FAEDCD]">
          <div className="flex items-center justify-between px-4 py-2 bg-[#E9EDC9]/70 border-b border-[#CCD5AE] text-[11px]">
            <span className="font-bold text-[#58664C] flex items-center gap-1.5 truncate">
              <MapPin className="w-3.5 h-3.5 text-[#7BA05B] shrink-0" />
              <span className="truncate">{formattedAddress || location}</span>
            </span>
            {externalMapsUrl && (
              <a
                href={externalMapsUrl}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 font-bold text-[#58664C] hover:text-[#283025] flex items-center gap-1 ml-3"
              >
                Open in Google Maps <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
          <div className="h-48 w-full bg-[#E9EDC9]">
            <iframe
              title={`${label} Map Preview`}
              src={embedUrl}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="w-full h-full border-0"
              allowFullScreen
            />
          </div>
        </div>
      )}
    </div>
  );
}
