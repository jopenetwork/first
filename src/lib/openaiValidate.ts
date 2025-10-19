export type ValidateParams = {
  apiKey: string;
  organizationId?: string;
  baseUrl?: string;
};

export type ValidateResult = {
  valid: boolean;
  status?: number;
  models?: string[];
  errorCode?: string;
  errorMessage?: string;
  requestId?: string | null;
};

export type ValidateOptions = {
  timeoutMs?: number;
  signal?: AbortSignal;
};

function normalizeBaseUrl(url?: string): string {
  const base = (url && url.trim()) || 'https://api.openai.com';
  return base.replace(/\/$/, '');
}

function extractRequestId(res: Response): string | null {
  return (
    res.headers.get('x-request-id') ||
    res.headers.get('x-requestid') ||
    res.headers.get('x-amzn-requestid') ||
    null
  );
}

function mapStatusToMessage(status: number, errBody?: any): { code?: string; message?: string } {
  const e = errBody?.error || errBody;
  const code = e?.code || e?.type;
  const message = e?.message;

  if (status === 401) {
    return { code: code || 'unauthorized', message: message || '未授权，API Key 无效或已吊销' };
  }
  if (status === 403) {
    return { code: code || 'forbidden', message: message || '权限不足或组织不匹配' };
  }
  if (status === 429) {
    return { code: code || 'rate_limited', message: message || '请求过多，请稍后重试' };
  }
  if (status >= 500) {
    return { code: code || 'server_error', message: message || '服务端错误，请稍后重试' };
  }
  return { code, message };
}

export async function validateKey(
  params: ValidateParams,
  options: ValidateOptions = {}
): Promise<ValidateResult> {
  const { apiKey, organizationId, baseUrl } = params;
  const { timeoutMs = 10_000, signal } = options;

  const base = normalizeBaseUrl(baseUrl);
  const url = `${base}/v1/models`;

  const controller = new AbortController();
  const signals: AbortSignal[] = [controller.signal];
  if (signal) {
    // tie external signal to our internal one
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        ...(organizationId ? { 'OpenAI-Organization': organizationId } : {}),
      },
      signal: controller.signal,
    });

    clearTimeout(timeout);

    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');

    if (res.ok) {
      const body = isJson ? await res.json() : null;
      const data = (body?.data ?? []) as Array<{ id: string }>;
      const models = Array.isArray(data) ? data.map((m) => m.id).filter(Boolean) : [];
      return { valid: true, status: res.status, models, requestId: extractRequestId(res) };
    }

    // Non-2xx
    let errorBody: any = null;
    try {
      errorBody = isJson ? await res.json() : null;
    } catch {
      // ignore parse error
    }
    const { code, message } = mapStatusToMessage(res.status, errorBody);

    return {
      valid: false,
      status: res.status,
      errorCode: code || `http_${res.status}`,
      errorMessage: message || res.statusText || '请求失败',
      requestId: extractRequestId(res),
    };
  } catch (err: any) {
    clearTimeout(timeout);

    if (err?.name === 'AbortError') {
      // Distinguish timeout vs external cancel isn't trivial; expose both via code/message
      const reason = signal?.aborted ? 'aborted' : 'timeout';
      return {
        valid: false,
        errorCode: reason,
        errorMessage: reason === 'timeout' ? '请求超时，请稍后重试' : '请求已取消',
      };
    }

    // Network or CORS error
    return {
      valid: false,
      errorCode: 'network_error',
      errorMessage: err?.message || '网络错误或跨域失败',
    };
  }
}
