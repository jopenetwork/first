import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { validateKey } from '../src/lib/openaiValidate';

const okModels = {
  data: [
    { id: 'gpt-4o' },
    { id: 'gpt-4o-mini' },
  ],
};

declare global {
  // eslint-disable-next-line no-var
  var fetch: typeof fetch | undefined;
}

function mockFetchOnce(handler: Parameters<typeof vi.fn>[0]) {
  // @ts-expect-error override
  global.fetch = vi.fn(handler);
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe('validateKey()', () => {
  it('returns models list on 200', async () => {
    mockFetchOnce(async () =>
      new Response(JSON.stringify(okModels), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );

    const p = validateKey({ apiKey: 'sk-test' });
    const res = await p;
    expect(res.valid).toBe(true);
    expect(res.status).toBe(200);
    expect(res.models).toEqual(['gpt-4o', 'gpt-4o-mini']);
  });

  it('maps 401 to unauthorized error', async () => {
    mockFetchOnce(async () =>
      new Response(
        JSON.stringify({ error: { message: 'Invalid key', type: 'invalid_api_key' } }),
        { status: 401, headers: { 'content-type': 'application/json' } }
      )
    );

    const res = await validateKey({ apiKey: 'bad' });
    expect(res.valid).toBe(false);
    expect(res.status).toBe(401);
    expect(res.errorCode).toBe('invalid_api_key');
    expect(res.errorMessage).toContain('Invalid key');
  });

  it('maps 403 to forbidden', async () => {
    mockFetchOnce(async () =>
      new Response(JSON.stringify({ error: { message: 'Forbidden' } }), {
        status: 403,
        headers: { 'content-type': 'application/json' },
      })
    );

    const res = await validateKey({ apiKey: 'sk-test' });
    expect(res.valid).toBe(false);
    expect(res.status).toBe(403);
    expect(res.errorCode).toBe('forbidden');
  });

  it('maps 429 to rate_limited', async () => {
    mockFetchOnce(async () =>
      new Response(JSON.stringify({ error: { message: 'Too many requests' } }), {
        status: 429,
        headers: { 'content-type': 'application/json' },
      })
    );

    const res = await validateKey({ apiKey: 'sk-test' });
    expect(res.valid).toBe(false);
    expect(res.status).toBe(429);
    expect(res.errorCode).toBe('rate_limited');
  });

  it('includes request id and maps 5xx to server_error', async () => {
    mockFetchOnce(async () =>
      new Response(JSON.stringify({ error: { message: 'oops' } }), {
        status: 500,
        headers: { 'content-type': 'application/json', 'x-request-id': 'req_123' },
      })
    );

    const res = await validateKey({ apiKey: 'sk-test' });
    expect(res.valid).toBe(false);
    expect(res.status).toBe(500);
    expect(res.errorCode).toBe('server_error');
    expect(res.requestId).toBe('req_123');
  });

  it('handles timeout', async () => {
    mockFetchOnce(async (_url: string, init?: RequestInit) => {
      const signal = init?.signal as AbortSignal | undefined;
      return await new Promise<Response>((_resolve, reject) => {
        signal?.addEventListener(
          'abort',
          () => {
            reject(new DOMException('Aborted', 'AbortError'));
          },
          { once: true }
        );
      });
    });

    const p = validateKey({ apiKey: 'sk-test' }, { timeoutMs: 5000 });
    // advance fake timers to trigger timeout
    await vi.advanceTimersByTimeAsync(5000);
    const res = await p;
    expect(res.valid).toBe(false);
    expect(['timeout', 'aborted']).toContain(res.errorCode);
  });

  it('handles network error', async () => {
    mockFetchOnce(async () => {
      throw new TypeError('fetch failed');
    });

    const res = await validateKey({ apiKey: 'sk-test' });
    expect(res.valid).toBe(false);
    expect(res.errorCode).toBe('network_error');
  });

  it('sends organization header when provided', async () => {
    mockFetchOnce(async (_url: string, init?: RequestInit) => {
      const headers = (init?.headers || {}) as Record<string, string>;
      const org = (headers as any)['OpenAI-Organization'];
      const auth = (headers as any)['Authorization'];
      expect(auth).toBe('Bearer sk-org');
      expect(org).toBe('org_123');
      return new Response(JSON.stringify(okModels), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });

    const res = await validateKey({ apiKey: 'sk-org', organizationId: 'org_123' });
    expect(res.valid).toBe(true);
  });
});
