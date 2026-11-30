import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchJsonWithResilience, type RequestLifecyclePhase } from './http-client';

describe('M10.5 Resilient HTTP Client', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('tracks request lifecycle phases and returns parsed JSON on HTTP 200', async () => {
    const phases: RequestLifecyclePhase[] = [];
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ hello: 'celestia' }),
    } as Response);

    const res = await fetchJsonWithResilience<{ hello: string }>('https://example.test/data', {
      onPhaseChange: (p) => phases.push(p),
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.hello).toBe('celestia');
    }
    expect(phases).toEqual(['requesting', 'validating', 'success']);
  });

  it('does not retry HTTP 400 or 404 responses', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 404,
      headers: new Headers(),
    } as Response);

    const res = await fetchJsonWithResilience('https://example.test/missing', {
      maxRetries: 2,
    });

    expect(res.ok).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    if (!res.ok) {
      expect(res.status).toBe(404);
      expect(res.error.code).toBe('ERR_NETWORK_UPSTREAM');
    }
  });

  it('retries HTTP 503 up to maxRetries and succeeds when upstream recovers', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        headers: new Headers(),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ recovered: true }),
      } as Response);

    const res = await fetchJsonWithResilience<{ recovered: boolean }>('https://example.test/flaky', {
      maxRetries: 1,
      retryDelayMs: 5,
    });

    expect(res.ok).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('respects HTTP 429 rate-limit responses cleanly without retrying beyond cap', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 429,
      headers: new Headers({ 'Retry-After': '30' }),
    } as Response);

    const res = await fetchJsonWithResilience('https://example.test/ratelimited', {
      maxRetries: 1,
    });

    expect(res.ok).toBe(false);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    if (!res.ok) {
      expect(res.error.code).toBe('ERR_NETWORK_RATE_LIMITED');
    }
  });

  it('fails fast without network call when navigator.onLine is false', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    vi.stubGlobal('navigator', { onLine: false });

    const res = await fetchJsonWithResilience('https://example.test/offline');
    expect(res.ok).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
    if (!res.ok) {
      expect(res.error.code).toBe('ERR_NETWORK_OFFLINE');
    }
  });

  it('cancels immediately on caller AbortSignal without retrying', async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const res = await fetchJsonWithResilience('https://example.test/cancelled', {
      signal: controller.signal,
      maxRetries: 2,
    });

    expect(res.ok).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
    if (!res.ok) {
      expect(res.phase).toBe('cancelled');
      expect(res.error.code).toBe('ERR_ASYNC_CANCELLED');
    }
  });

  it('rejects malformed non-JSON HTTP 200 responses with ERR_EXTERNAL_BAD_RESPONSE', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError('Unexpected token < in JSON');
      },
    } as unknown as Response);

    const res = await fetchJsonWithResilience('https://example.test/html-error');
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe('ERR_EXTERNAL_BAD_RESPONSE');
    }
  });
});
