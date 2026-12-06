import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  cutoutSize,
  readRemoveBgResponse,
  removeBgRequest,
} from '../../remove-background/leonardo.ts';

const statusOf = (httpStatus: number, body: unknown) => {
  const outcome = readRemoveBgResponse(httpStatus, body);
  return outcome.ok ? 'ok' : outcome.status;
};

describe('cutoutSize', () => {
  test('accepts the known sizes and falls back to auto', () => {
    assert.equal(cutoutSize('preview'), 'preview');
    assert.equal(cutoutSize('full'), 'full');
    assert.equal(cutoutSize('medium'), 'auto');
    assert.equal(cutoutSize(undefined), 'auto');
  });
});

describe('removeBgRequest', () => {
  test('sends the photo URL to the remove-bg model, PNG out, nothing kept', () => {
    assert.deepEqual(removeBgRequest('https://cdn.test/a.jpg?v=1', 'auto'), {
      model: 'remove-bg',
      ephemeral: true,
      public: false,
      parameters: {
        size: 'auto',
        type: 'product',
        format: 'png',
        guidances: {
          image_reference: [{ image: { type: 'URL', url: 'https://cdn.test/a.jpg?v=1' } }],
        },
      },
    });
  });
});

describe('readRemoveBgResponse', () => {
  test('returns the URL of the cutout', () => {
    const body = {
      id: 'b3a6',
      blockedCount: 0,
      cost: { amount: '0.1047', unit: 'DOLLARS' },
      results: [{ url: 'https://cdn.leonardo.test/out.png', contentType: 'image/png' }],
    };
    assert.deepEqual(readRemoveBgResponse(200, body), {
      ok: true,
      url: 'https://cdn.leonardo.test/out.png',
    });
  });

  test('reads errors sent with HTTP 200', () => {
    const body = {
      errors: [{ message: 'Insufficient API balance', extensions: { code: 'BAD_REQUEST', statusCode: 402 } }],
    };
    const outcome = readRemoveBgResponse(200, body);
    assert.equal(outcome.ok, false);
    assert.equal(!outcome.ok && outcome.status, 402);
    assert.match(!outcome.ok ? outcome.detail : '', /Insufficient API balance/);
  });

  test('maps a refused key to a configuration error', () => {
    const body = { error: 'Authentication hook unauthorized this request', path: '$', code: 'access-denied' };
    assert.equal(statusOf(200, body), 500);
    assert.equal(statusOf(401, null), 500);
  });

  test('maps content moderation before the key check (both can be 403)', () => {
    assert.equal(statusOf(403, { error: 'content moderation filter: naked', code: 'unexpected' }), 422);
  });

  test('maps rate limits, timeouts, bad photos and outages', () => {
    assert.equal(statusOf(429, null), 429);
    assert.equal(statusOf(504, null), 504);
    assert.equal(statusOf(400, { error: 'invalid image', code: 'bad-request' }), 422);
    assert.equal(statusOf(500, { error: 'Service Error', code: 'unexpected' }), 502);
    assert.equal(statusOf(503, 'not json'), 502);
  });

  test('handles an empty result list', () => {
    assert.equal(statusOf(200, { blockedCount: 1, results: [] }), 422);
    assert.equal(statusOf(200, { blockedCount: 0, results: [] }), 502);
    assert.equal(statusOf(200, { results: [{ url: 'http://insecure.test/a.png' }] }), 502);
  });
});
