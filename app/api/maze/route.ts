import { connection } from "next/server";

/**
 * Mock backend sampai integrasi: meniru server yang menyiapkan labirin baru.
 * Mengembalikan seed acak; klien menggali labirinnya sendiri dari seed itu.
 * Latensi disimulasikan supaya status loading di UI terasa seperti aslinya.
 */
export async function GET() {
  await connection(); // selalu dijalankan saat request, tidak di-prerender
  const [seed, jitter] = crypto.getRandomValues(new Uint32Array(2));
  await new Promise((resolve) => setTimeout(resolve, 700 + (jitter % 700)));
  return Response.json(
    { seed: seed >>> 1, width: 21, height: 15 },
    { headers: { "Cache-Control": "no-store" } },
  );
}
