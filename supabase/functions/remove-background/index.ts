// US19 : détourage automatique d'une photo de vêtement (Supabase Edge Function, Deno).
//
// Entrée  : POST { productId, sourcePath } avec l'en-tête Authorization du responsable connecté.
// Sortie  : { url, path, width, height, alphaBox } — PNG détouré envoyé dans le bucket.
// Service : modèle « remove-bg » de Leonardo.ai (l'API Remove.bg a fermé le 1er décembre 2026).
// Secret  : LEONARDO_API_KEY (npx supabase secrets set LEONARDO_API_KEY=...). Jamais dans l'app.
// Option  : LEONARDO_BG_SIZE (preview | auto | full, défaut « auto »). Le PNG est ensuite ramené
//           à ≈ 1,5 Mpx et 5 Mo au plus ; repli « preview » s'il reste trop lourd.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { prepareCutout, type PreparedCutout } from './cutout.ts';
import {
  cutoutSize,
  FALLBACK_SIZE,
  LEONARDO_SYNC_URL,
  readRemoveBgResponse,
  removeBgRequest,
  type CutoutSize,
} from './leonardo.ts';
import { pngSize, type Zlib } from './png.ts';

const BUCKET = 'product-images';
const MAX_SOURCE_BYTES = 12 * 1024 * 1024;
/** The sync API gives up after about 27 s. */
const LEONARDO_TIMEOUT_MS = 35_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function parseBody(raw: unknown): { productId: string; sourcePath: string } {
  if (typeof raw !== 'object' || raw === null) throw new HttpError(400, 'Requête invalide.');
  const { productId, sourcePath } = raw as Record<string, unknown>;
  if (typeof productId !== 'string' || !UUID_PATTERN.test(productId)) {
    throw new HttpError(400, 'Identifiant de produit invalide.');
  }
  // Only the source photo of this product can be processed.
  const allowed = [`${productId}/tryon-source.jpg`, `${productId}/tryon-source.png`];
  if (typeof sourcePath !== 'string' || !allowed.includes(sourcePath)) {
    throw new HttpError(400, 'Chemin de la photo source invalide.');
  }
  return { productId, sourcePath };
}

/** Runs a zlib step through the runtime's native compression streams. */
async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  // The copy gives the Blob a plain ArrayBuffer-backed view.
  const output = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(output).arrayBuffer());
}

const zlib: Zlib = {
  inflate: (bytes) => pipe(bytes, new DecompressionStream('deflate')),
  deflate: (bytes) => pipe(bytes, new CompressionStream('deflate')),
};

async function callLeonardo(apiKey: string, imageUrl: string, size: CutoutSize): Promise<string> {
  let response: Response;
  try {
    response = await fetch(LEONARDO_SYNC_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(removeBgRequest(imageUrl, size)),
      signal: AbortSignal.timeout(LEONARDO_TIMEOUT_MS),
    });
  } catch {
    throw new HttpError(504, 'Le détourage a pris trop de temps : réessayez.');
  }
  const outcome = readRemoveBgResponse(response.status, await response.json().catch(() => null));
  if (outcome.ok) return outcome.url;
  console.error('remove-background: Leonardo', outcome.detail);
  throw new HttpError(outcome.status, outcome.message);
}

async function downloadPng(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) {
    await response.body?.cancel();
    throw new HttpError(502, 'L’image détourée n’a pas pu être récupérée.');
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!pngSize(bytes)) throw new HttpError(502, 'Le détourage n’a pas renvoyé de PNG.');
  return bytes;
}

/** Detours the photo, then retries once in the smallest size if the result stays too heavy. */
async function removeBackground(apiKey: string, imageUrl: string): Promise<PreparedCutout> {
  const preferred = cutoutSize(Deno.env.get('LEONARDO_BG_SIZE'));
  const sizes = preferred === FALLBACK_SIZE ? [preferred] : [preferred, FALLBACK_SIZE];
  for (const size of sizes) {
    const png = await downloadPng(await callLeonardo(apiKey, imageUrl, size));
    const cutout = await prepareCutout(png, zlib);
    if (cutout) return cutout;
  }
  throw new HttpError(502, 'L’image détourée est trop lourde (5 Mo maximum).');
}

async function handle(request: Request): Promise<Response> {
  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) throw new HttpError(401, 'Connexion requise.');

  const apiKey = Deno.env.get('LEONARDO_API_KEY');
  if (!apiKey) throw new HttpError(500, 'Détourage non configuré (secret LEONARDO_API_KEY absent).');

  // Client acting as the caller: RLS and is_admin() apply to every request below.
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const token = authorization.slice('Bearer '.length);
  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData.user) throw new HttpError(401, 'Session expirée : reconnectez-vous.');

  const { data: isAdmin, error: adminError } = await supabase.rpc('is_admin');
  if (adminError || isAdmin !== true) throw new HttpError(403, 'Accès réservé au responsable.');

  const { productId, sourcePath } = parseBody(await request.json().catch(() => null));

  const { data: product } = await supabase.from('products').select('id').eq('id', productId).maybeSingle();
  if (!product) throw new HttpError(404, 'Produit introuvable.');

  const { data: source, error: downloadError } = await supabase.storage.from(BUCKET).download(sourcePath);
  if (downloadError || !source) throw new HttpError(404, 'Photo source introuvable.');
  if (source.size > MAX_SOURCE_BYTES) throw new HttpError(413, 'Photo trop lourde (12 Mo maximum).');

  // The bucket is public: Leonardo fetches the photo itself. The query string skips a stale
  // CDN copy, since a new photo of the same product replaces the file at the same path.
  const sourceUrl = supabase.storage.from(BUCKET).getPublicUrl(sourcePath).data.publicUrl;
  const cutout = await removeBackground(apiKey, `${sourceUrl}?v=${Date.now()}`);

  const path = `${productId}/tryon-cutout-${Date.now()}.png`;
  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, cutout.bytes, { contentType: 'image/png', upsert: false });
  if (uploadError) throw new HttpError(500, 'L’enregistrement du détourage a échoué.');

  const url = supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  return json({ url, path, width: cutout.width, height: cutout.height, alphaBox: cutout.alphaBox });
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (request.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405);
  try {
    return await handle(request);
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status);
    console.error('remove-background', error);
    return json({ error: 'Erreur inattendue pendant le détourage.' }, 500);
  }
});
