/**
 * GET /api/google-reviews — reseñas Google (Places API si hay key; si no, data/google-reviews.json).
 */
import fs from 'fs';
import path from 'path';

function loadStatic() {
  const file = path.join(process.cwd(), 'data', 'google-reviews.json');
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

async function fetchFromPlaces(apiKey, placeId) {
  const url = `https://places.googleapis.com/v1/places/${placeId}`;
  const r = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': 'displayName,rating,userRatingCount,reviews,googleMapsUri',
    },
  });
  if (!r.ok) throw new Error(`Places ${r.status}`);
  const p = await r.json();
  const reviews = (p.reviews || []).slice(0, 12).map((rev) => ({
    author: rev.authorAttribution?.displayName || 'Cliente Google',
    relativeDate: rev.relativePublishTimeDescription || '',
    rating: rev.rating || 5,
    text: rev.text?.text || rev.originalText?.text || '',
    profilePhotoUrl: rev.authorAttribution?.photoUri || '',
  }));
  return {
    businessName: p.displayName?.text || 'Nueva Habitat',
    rating: p.rating || 5,
    totalCount: p.userRatingCount || reviews.length,
    mapsUrl: p.googleMapsUri || loadStatic().mapsUrl,
    writeReviewUrl: '',
    reviews,
    live: true,
  };
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  res.setHeader('Cache-Control', 's-maxage=1800, stale-while-revalidate=86400');

  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  const placeId = process.env.GOOGLE_PLACE_ID;
  if (apiKey && placeId) {
    try {
      const live = await fetchFromPlaces(apiKey, placeId);
      res.status(200).json(live);
      return;
    } catch {
      /* fallback */
    }
  }

  try {
    const data = loadStatic();
    res.status(200).json({ ...data, live: false });
  } catch (e) {
    res.status(500).json({ error: 'No se pudieron cargar las reseñas' });
  }
}