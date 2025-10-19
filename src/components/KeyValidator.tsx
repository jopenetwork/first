import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { validateKey, type ValidateParams, type ValidateResult } from '../lib/openaiValidate';

const LS_KEY = 'openai_key_validator_state_v1';

type SavedState = {
  apiKey?: string;
  organizationId?: string;
  baseUrl?: string;
};

function loadSaved(): SavedState | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as SavedState) : null;
  } catch {
    return null;
  }
}

function saveState(state: SavedState | null) {
  try {
    if (state) {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
    } else {
      localStorage.removeItem(LS_KEY);
    }
  } catch {
    // ignore
  }
}

export const KeyValidator: React.FC = () => {
  const saved = useMemo(loadSaved, []);

  const [apiKey, setApiKey] = useState(saved?.apiKey ?? '');
  const [organizationId, setOrganizationId] = useState(saved?.organizationId ?? '');
  const [baseUrl, setBaseUrl] = useState(saved?.baseUrl ?? 'https://api.openai.com');
  const [remember, setRemember] = useState(!!saved);

  const [result, setResult] = useState<ValidateResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (remember) {
      saveState({ apiKey, organizationId, baseUrl });
    }
  }, [remember, apiKey, organizationId, baseUrl]);

  const onClearSaved = useCallback(() => {
    saveState(null);
    setRemember(false);
  }, []);

  const handleValidate = useCallback(async () => {
    setError(null);
    setResult(null);

    if (!apiKey.trim()) {
      setError('请填写 API Key');
      return;
    }

    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    try {
      const res = await validateKey(
        {
          apiKey: apiKey.trim(),
          organizationId: organizationId.trim() || undefined,
          baseUrl: baseUrl.trim() || undefined,
        },
        { timeoutMs: 10_000, signal: controller.signal }
      );
      setResult(res);
    } catch (e: any) {
      setError(e?.message || '校验失败');
    } finally {
      setLoading(false);
    }
  }, [apiKey, organizationId, baseUrl]);

  const handleCancel = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const modelsText = useMemo(() => (result?.models ?? []).join('\n'), [result]);

  const handleCopyModels = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(modelsText);
    } catch {
      // ignore
    }
  }, [modelsText]);

  const statusBadge = result ? (
    <span className={`badge ${result.valid ? 'ok' : 'err'}`}>
      {result.valid ? '有效' : `无效${result.status ? `（${result.status}）` : ''}`}
    </span>
  ) : null;

  return (
    <section className="card">
      <div className="form-grid">
        <label>
          <span>API Key（必填）</span>
          <input
            type="password"
            inputMode="text"
            autoComplete="off"
            placeholder="sk-..."
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
        </label>
        <label>
          <span>组织 ID（可选）</span>
          <input
            type="text"
            placeholder="org_..."
            value={organizationId}
            onChange={(e) => setOrganizationId(e.target.value)}
          />
        </label>
        <label>
          <span>Base URL（可选）</span>
          <input
            type="url"
            placeholder="https://api.openai.com"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
          />
        </label>
      </div>

      <div className="actions">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
          />
          <span>在本设备记住密钥（使用 localStorage）</span>
        </label>
        {remember && (
          <button className="secondary" onClick={onClearSaved} type="button">
            清除已保存
          </button>
        )}
        <div className="spacer" />
        <button onClick={handleValidate} disabled={loading}>
          {loading ? '校验中…' : '开始校验'}
        </button>
        <button onClick={handleCancel} disabled={!loading} className="secondary">
          取消
        </button>
      </div>

      <p className="privacy">隐私提示：密钥仅用于在本地向 Base URL 发送校验请求，不会被上传或持久化（除非你勾选“记住密钥”）。</p>

      {error && (
        <div className="result err">
          <strong>错误：</strong> {error}
        </div>
      )}

      {result && (
        <div className={`result ${result.valid ? 'ok' : 'err'}`}>
          <div className="result-header">
            <strong>校验结果：</strong> {statusBadge}
          </div>

          {result.valid ? (
            <div>
              <p>该密钥有效，可访问的模型列表（ID）：</p>
              <pre className="models" aria-live="polite">{modelsText || '（空）'}</pre>
              <button className="secondary" onClick={handleCopyModels} type="button">
                复制模型列表
              </button>
            </div>
          ) : (
            <div>
              <p>无法通过校验：</p>
              {result.errorMessage && (
                <p>
                  <strong>原因：</strong> {result.errorMessage}
                </p>
              )}
              {result.errorCode && (
                <p>
                  <strong>错误代码：</strong> {result.errorCode}
                </p>
              )}
              {result.requestId && (
                <p>
                  <strong>请求 ID：</strong> {result.requestId}
                </p>
              )}
              <div className="tips">
                <ul>
                  <li>401：未授权，API Key 无效或已吊销</li>
                  <li>403：权限不足或组织不匹配（若提供组织 ID）</li>
                  <li>429：请求过多，稍后重试</li>
                </ul>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
