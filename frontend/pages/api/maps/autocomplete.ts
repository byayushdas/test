import type { NextApiRequest, NextApiResponse } from 'next';

function getGoogleMapsKey(): string | undefined {
  return process.env.GOOGLE_MAPS_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
}

export interface LocationSuggestion {
  description: string;
  placeId: string | null;
  latitude?: number;
  longitude?: number;
  provider: 'google' | 'osm_fallback';
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  const query = String(req.query.q || '').trim();
  if (query.length < 2) {
    return res.status(200).json({ success: true, data: [] });
  }

  const googleKey = getGoogleMapsKey();

  try {
    if (googleKey) {
      const url = new URL('https://maps.googleapis.com/maps/api/place/autocomplete/json');
      url.searchParams.set('input', query);
      url.searchParams.set('components', 'country:in');
      url.searchParams.set('key', googleKey);

      const resp = await fetch(url.toString());
      const json = await resp.json();

      if (json.status === 'OK' && Array.isArray(json.predictions)) {
        const suggestions: LocationSuggestion[] = json.predictions.slice(0, 6).map((p: any) => ({
          description: p.description,
          placeId: p.place_id || null,
          provider: 'google',
        }));
        return res.status(200).json({ success: true, data: suggestions });
      }
    }

    // Fallback to OpenStreetMap Nominatim search when Google API key is not configured
    const osmUrl = new URL('https://nominatim.openstreetmap.org/search');
    osmUrl.searchParams.set('format', 'jsonv2');
    osmUrl.searchParams.set('limit', '6');
    osmUrl.searchParams.set('countrycodes', 'in');
    osmUrl.searchParams.set('q', query);

    const osmResp = await fetch(osmUrl.toString(), {
      headers: { 'User-Agent': 'Seed2Shelf/1.0 (https://seed2shelf.local)' },
    });
    if (!osmResp.ok) {
      return res.status(200).json({ success: true, data: [] });
    }

    const osmJson = await osmResp.json();
    const suggestions: LocationSuggestion[] = (Array.isArray(osmJson) ? osmJson : []).map(
      (item: any) => ({
        description: item.display_name,
        placeId: item.place_id ? `osm:${item.place_id}` : null,
        latitude: Number(item.lat),
        longitude: Number(item.lon),
        provider: 'osm_fallback',
      })
    );

    return res.status(200).json({ success: true, data: suggestions });
  } catch (err) {
    console.error('GET /api/maps/autocomplete error:', err);
    return res.status(200).json({ success: true, data: [] });
  }
}
