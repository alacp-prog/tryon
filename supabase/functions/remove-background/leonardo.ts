// Leonardo.ai « remove-bg » model, which replaces the Remove.bg API (closed on 1 December 2026).
// https://docs.leonardo.ai/docs/migrate-from-the-removebg-api-to-leonardoai

export const LEONARDO_SYNC_URL = 'https://cloud.leonardo.ai/api/rest/v2/generationssync';

/** Maximum output resolution; PNG output is capped at 10 MP by Leonardo whatever the size. */
export const CUTOUT_SIZES = ['preview', 'auto', 'full'] as const;
export type CutoutSize = (typeof CUTOUT_SIZES)[number];
export const DEFAULT_SIZE: CutoutSize = 'auto';
/** Smallest output, used when the full-size result cannot be made light enough. */
export const FALLBACK_SIZE: CutoutSize = 'preview';

export type RemoveBgOutcome =
  | { ok: true; url: string }
  | { ok: false; status: number; message: string; detail: string };

interface ErrorDetail {
  message: string;
  code: string;
  statusCode: number | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
const text = (value: unknown) => (typeof value === 'string' ? value : '');

/** LEONARDO_BG_SIZE, when set to a known value; DEFAULT_SIZE otherwise. */
export function cutoutSize(value: string | undefined): CutoutSize {
  return CUTOUT_SIZES.find((size) => size === value) ?? DEFAULT_SIZE;
}

/** Body of the sync request: one image by URL, PNG out, nothing kept in the Leonardo library. */
export function removeBgRequest(imageUrl: string, size: CutoutSize) {
  return {
    model: 'remove-bg',
    ephemeral: true,
    public: false,
    parameters: {
      size,
      type: 'product',
      format: 'png',
      guidances: { image_reference: [{ image: { type: 'URL', url: imageUrl } }] },
    },
  };
}

/** Reads both error shapes of the API: `{ error, code }` and `{ errors: [{ message, extensions }] }`. */
function errorDetail(body: unknown): ErrorDetail | null {
  if (!isRecord(body)) return null;
  if (typeof body.error === 'string') {
    return { message: body.error, code: text(body.code), statusCode: null };
  }
  if (!Array.isArray(body.errors) || body.errors.length === 0) return null;
  const first: unknown = body.errors[0];
  const extensions = isRecord(first) && isRecord(first.extensions) ? first.extensions : {};
  return {
    message: isRecord(first) ? text(first.message) : '',
    code: text(extensions.code),
    statusCode: typeof extensions.statusCode === 'number' ? extensions.statusCode : null,
  };
}

function failure(status: number, message: string, detail: string): RemoveBgOutcome {
  return { ok: false, status, message, detail };
}

/** Maps an API error to the status and French message sent back to the app. */
export function removeBgFailure(httpStatus: number, error: ErrorDetail | null): RemoveBgOutcome {
  const status = error?.statusCode ?? httpStatus;
  const detail = `${status} ${error?.code ?? ''} ${error?.message ?? ''}`.trim();
  const words = detail.toLowerCase();
  if (/moderation|inappropriate|nsfw/.test(words)) {
    return failure(422, 'La photo a été refusée par le filtre de contenu du service de détourage.', detail);
  }
  if (status === 401 || status === 403 || /access-denied|authori[sz]ation hook|unauthori[sz]ed/.test(words)) {
    return failure(500, 'Clé Leonardo.ai refusée : vérifiez le secret LEONARDO_API_KEY.', detail);
  }
  if (status === 402 || /insufficient|not enough|balance|credit|top.?up/.test(words)) {
    return failure(402, 'Crédit Leonardo.ai épuisé : rechargez le compte API.', detail);
  }
  if (status === 429 || /rate.?limit|too many requests/.test(words)) {
    return failure(429, 'Trop de détourages d’affilée : réessayez dans une minute.', detail);
  }
  if (status === 408 || status === 504 || /timeout|timed out/.test(words)) {
    return failure(504, 'Le détourage a pris trop de temps : réessayez.', detail);
  }
  if (status === 400 || status === 422 || /bad-request|validation-failed|access image/.test(words)) {
    return failure(422, 'Le service de détourage n’a pas pu traiter cette photo.', detail);
  }
  return failure(502, 'Le service de détourage est indisponible.', detail);
}

/** Reads the sync response: errors can come with HTTP 200, so the body is checked first. */
export function readRemoveBgResponse(httpStatus: number, body: unknown): RemoveBgOutcome {
  const error = errorDetail(body);
  if (error || httpStatus < 200 || httpStatus >= 300) return removeBgFailure(httpStatus, error);

  const results = isRecord(body) && Array.isArray(body.results) ? body.results : [];
  const first: unknown = results[0];
  const url = isRecord(first) ? text(first.url) : '';
  if (url.startsWith('https://')) return { ok: true, url };

  const blocked = isRecord(body) && typeof body.blockedCount === 'number' && body.blockedCount > 0;
  return blocked
    ? removeBgFailure(httpStatus, { message: 'content moderation', code: '', statusCode: null })
    : failure(502, 'Le service de détourage n’a renvoyé aucune image.', `${httpStatus} no result`);
}
