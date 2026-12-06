// US19 : détourage automatique d'une photo de vêtement (Supabase Edge Function, Deno).
//
// Entrée  : POST { productId, sourcePath } avec l'en-tête Authorization du responsable connecté.
// Sortie  : { url, path, width, height, alphaBox } — PNG détouré envoyé dans le bucket.
// Secret  : REMOVE_BG_API_KEY (npx supabase secrets set REMOVE_BG_API_KEY=...). Jamais dans l'app.
// Option  : REMOVE_BG_SIZE (défaut « medium » ≈ 1,5 Mpx, repli « preview » si crédits épuisés).
import { createClient } from 'jsr:@supabase/supabase-js@2';

const BUCKET = 'product-images';
const REMOVE_BG_URL = 'https://api.remove.bg/v1.0/removebg';
const DEFAULT_SIZE = 'medium';
const FALLBACK_SIZE = 'preview';
const MAX_SOURCE_BYTES = 12 * 1024 * 1024;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface AlphaBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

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

/** Width and height read from the PNG header (IHDR chunk). */
function pngSize(bytes: Uint8Array): { width: number; height: number } {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const isPng = signature.every((value, index) => bytes[index] === value);
  if (!isPng || bytes.length < 24) throw new HttpError(502, 'Le détourage n’a pas renvoyé de PNG.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/** Foreground box (0..1) when Remove.bg sends it in its response headers, else null. */
function alphaBoxFrom(headers: Headers, size: { width: number; height: number }): AlphaBox | null {
  const read = (name: string) => Number(headers.get(name));
  const top = read('X-Foreground-Top');
  const left = read('X-Foreground-Left');
  const width = read('X-Foreground-Width');
  const height = read('X-Foreground-Height');
  const fullWidth = read('X-Width') || size.width;
  const fullHeight = read('X-Height') || size.height;
  const values = [top, left, width, height, fullWidth, fullHeight];
  if (!values.every((value) => Number.isFinite(value)) || width <= 0 || height <= 0) return null;
  const clamp = (value: number) => Math.min(Math.max(value, 0), 1);
  return {
    x: clamp(left / fullWidth),
    y: clamp(top / fullHeight),
    width: clamp(width / fullWidth),
    height: clamp(height / fullHeight),
  };
}

async function callRemoveBg(apiKey: string, source: Blob, fileName: string, size: string) {
  const form = new FormData();
  form.append('image_file', source, fileName);
  form.append('size', size);
  form.append('type', 'product');
  form.append('format', 'png');
  return fetch(REMOVE_BG_URL, { method: 'POST', headers: { 'X-Api-Key': apiKey }, body: form });
}

function removeBgError(status: number): HttpError {
  if (status === 400) return new HttpError(422, 'Aucun vêtement détecté sur la photo.');
  if (status === 402) return new HttpError(402, 'Crédits Remove.bg épuisés.');
  if (status === 403) return new HttpError(500, 'Clé Remove.bg refusée : vérifiez le secret.');
  if (status === 429) return new HttpError(429, 'Trop de détourages d’affilée : réessayez dans une minute.');
  return new HttpError(502, 'Le service de détourage est indisponible.');
}

/** Calls Remove.bg, falling back to the free preview size when paid credits run out. */
async function removeBackground(apiKey: string, source: Blob, fileName: string) {
  const preferred = Deno.env.get('REMOVE_BG_SIZE') ?? DEFAULT_SIZE;
  let response = await callRemoveBg(apiKey, source, fileName, preferred);
  if (response.status === 402 && preferred !== FALLBACK_SIZE) {
    await response.body?.cancel();
    response = await callRemoveBg(apiKey, source, fileName, FALLBACK_SIZE);
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw removeBgError(response.status);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  const size = pngSize(bytes);
  return { bytes, ...size, alphaBox: alphaBoxFrom(response.headers, size) };
}

async function handle(request: Request): Promise<Response> {
  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) throw new HttpError(401, 'Connexion requise.');

  const apiKey = Deno.env.get('REMOVE_BG_API_KEY');
  if (!apiKey) throw new HttpError(500, 'Détourage non configuré (secret REMOVE_BG_API_KEY absent).');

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

  const cutout = await removeBackground(apiKey, source, sourcePath.split('/').pop()!);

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
