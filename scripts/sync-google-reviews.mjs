#!/usr/bin/env node
/**
 * Actualiza data/google-reviews.json desde Google Places (New API).
 * Requiere en .env.local: GOOGLE_PLACES_API_KEY, GOOGLE_PLACE_ID
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');

function loadEnv() {
  const envPath = path.join(root, '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

loadEnv();

const apiKey = process.env.GOOGLE_PLACES_API_KEY;
const placeId = process.env.GOOGLE_PLACE_ID;
if (!apiKey || !placeId) {
  console.error('Faltan GOOGLE_PLACES_API_KEY y GOOGLE_PLACE_ID en .env.local');
  process.exit(1);
}

const url = `https://places.googleapis.com/v1/places/${placeId}`;
const r = await fetch(url, {
  headers: {
    'Content-Type': 'application/json',
    'X-Goog-Api-Key': apiKey,
    'X-Goog-FieldMask': 'displayName,rating,userRatingCount,reviews,googleMapsUri',
  },
});
if (!r.ok) {
  console.error('Places API', r.status, await r.text());
  process.exit(1);
}
const p = await r.json();
const out = {
  businessName: p.displayName?.text || 'Nueva Habitat',
  rating: p.rating || 5,
  totalCount: p.userRatingCount || 0,
  mapsUrl: p.googleMapsUri || '',
  writeReviewUrl: '',
  syncedAt: new Date().toISOString(),
  reviews: (p.reviews || []).map((rev) => ({
    author: rev.authorAttribution?.displayName || 'Cliente Google',
    relativeDate: rev.relativePublishTimeDescription || '',
    rating: rev.rating || 5,
    text: rev.text?.text || rev.originalText?.text || '',
    profilePhotoUrl: rev.authorAttribution?.photoUri || '',
  })),
};

const dest = path.join(root, 'data', 'google-reviews.json');
fs.writeFileSync(dest, `${JSON.stringify(out, null, 2)}\n`);
console.log(`OK ${out.reviews.length} reseñas → ${dest} (${out.totalCount} total en Google)`);