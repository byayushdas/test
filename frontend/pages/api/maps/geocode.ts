import type { NextApiRequest, NextApiResponse } from 'next';

function getGoogleMapsKey(): string | undefined {
  return process.env.GOOGLE_MAPS_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  const { lat, lng, placeId, address } = req.query;
  const googleKey = getGoogleMapsKey();

  try {
    // 1. Place ID lookup (Google Places Details)
    if (placeId && typeof placeId === 'string') {
      if (!googleKey) {
        return res.status(400).json({
          success: false,
          message: 'Google Maps API key is required for placeId lookup.',
        });
      }

      const url = new URL('https://maps.googleapis.com/maps/api/place/details/json');
      url.searchParams.set('place_id', placeId);
      url.searchParams.set('fields', 'formatted_address,geometry,place_id,name');
      url.searchParams.set('key', googleKey);

      const resp = await fetch(url.toString());
      const json = await resp.json();
      const result = json?.result;

      if (json.status !== 'OK' || !result) {
        return res.status(404).json({
          success: false,
          message: json?.error_message || 'Place not found via Google Maps.',
        });
      }

      return res.status(200).json({
        success: true,
        data: {
          formattedAddress: result.formatted_address || result.name || '',
          placeId: result.place_id || placeId,
          latitude: result.geometry?.location?.lat ?? null,
          longitude: result.geometry?.location?.lng ?? null,
          provider: 'google',
        },
      });
    }

    // 2. Reverse geocoding (lat & lng)
    if (lat !== undefined && lng !== undefined) {
      const latNum = Number(lat);
      const lngNum = Number(lng);
      if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
        return res.status(400).json({ success: false, message: 'Invalid latitude or longitude.' });
      }

      if (googleKey) {
        const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
        url.searchParams.set('latlng', `${latNum},${lngNum}`);
        url.searchParams.set('key', googleKey);

        const resp = await fetch(url.toString());
        const json = await resp.json();
        const first = json?.results?.[0];

        if (json.status === 'OK' && first) {
          return res.status(200).json({
            success: true,
            data: {
              formattedAddress: first.formatted_address || '',
              placeId: first.place_id || null,
              latitude: latNum,
              longitude: lngNum,
              provider: 'google',
            },
          });
        }
      }

      // OpenStreetMap Nominatim fallback when Google Maps key is not configured
      const osmUrl = new URL('https://nominatim.openstreetmap.org/reverse');
      osmUrl.searchParams.set('format', 'jsonv2');
      osmUrl.searchParams.set('lat', String(latNum));
      osmUrl.searchParams.set('lon', String(lngNum));

      const osmResp = await fetch(osmUrl.toString(), {
        headers: { 'User-Agent': 'Seed2Shelf/1.0 (https://seed2shelf.local)' },
      });
      if (!osmResp.ok) {
        return res.status(200).json({
          success: true,
          data: {
            formattedAddress: `${latNum.toFixed(5)}, ${lngNum.toFixed(5)}`,
            placeId: null,
            latitude: latNum,
            longitude: lngNum,
            provider: 'coordinates',
          },
        });
      }

      const osmJson = await osmResp.json();
      return res.status(200).json({
        success: true,
        data: {
          formattedAddress:
            osmJson?.display_name || `${latNum.toFixed(5)}, ${lngNum.toFixed(5)}`,
          placeId: osmJson?.place_id ? `osm:${osmJson.place_id}` : null,
          latitude: latNum,
          longitude: lngNum,
          provider: 'osm_fallback',
        },
      });
    }

    // 3. Forward geocoding (address string)
    if (address && typeof address === 'string' && address.trim()) {
      const cleanAddress = address.trim();

      if (googleKey) {
        const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
        url.searchParams.set('address', cleanAddress);
        url.searchParams.set('region', 'in');
        url.searchParams.set('key', googleKey);

        const resp = await fetch(url.toString());
        const json = await resp.json();
        const first = json?.results?.[0];

        if (json.status === 'OK' && first) {
          return res.status(200).json({
            success: true,
            data: {
              formattedAddress: first.formatted_address || cleanAddress,
              placeId: first.place_id || null,
              latitude: first.geometry?.location?.lat ?? null,
              longitude: first.geometry?.location?.lng ?? null,
              provider: 'google',
            },
          });
        }
      }

      const osmUrl = new URL('https://nominatim.openstreetmap.org/search');
      osmUrl.searchParams.set('format', 'jsonv2');
      osmUrl.searchParams.set('limit', '1');
      osmUrl.searchParams.set('countrycodes', 'in');
      osmUrl.searchParams.set('q', cleanAddress);

      const osmResp = await fetch(osmUrl.toString(), {
        headers: { 'User-Agent': 'Seed2Shelf/1.0 (https://seed2shelf.local)' },
      });
      const osmList = osmResp.ok ? await osmResp.json() : [];
      const first = Array.isArray(osmList) ? osmList[0] : null;

      if (!first) {
        return res.status(404).json({ success: false, message: 'Location not found.' });
      }

      return res.status(200).json({
        success: true,
        data: {
          formattedAddress: first.display_name || cleanAddress,
          placeId: first.place_id ? `osm:${first.place_id}` : null,
          latitude: Number(first.lat),
          longitude: Number(first.lon),
          provider: 'osm_fallback',
        },
      });
    }

    return res.status(400).json({
      success: false,
      message: 'Provide lat & lng, placeId, or address.',
    });
  } catch (err) {
    console.error('GET /api/maps/geocode error:', err);
    return res.status(500).json({ success: false, message: 'Geocoding service error.' });
  }
}
