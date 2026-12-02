import type {
  BatchJobCreateResponse,
  BuildResponse,
  ExistingDockingResponse,
  HealthResponse,
  JobCreateResponse,
  JobStatusResponse,
  ReconstructResponse,
  SamplesCatalog,
  ValidateConfigResponse,
} from './types';

export function getApiBase(): string {
  const configured = (import.meta.env.PUBLIC_API_URL as string | undefined)?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    return 'http://127.0.0.1:8000';
  }
  return 'https://dock2md-api.onrender.com';
}

async function fetchJson<T>(path: string, init?: RequestInit, timeoutMs = 68_000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${getApiBase()}${path}`, {
      ...init,
      signal: controller.signal,
    });
    const text = await res.text();
    let payload: unknown;
    try {
      payload = text ? JSON.parse(text) : {};
    } catch {
      payload = { detail: text || `HTTP ${res.status}` };
    }
    if (!res.ok) {
      const detail =
        typeof payload === 'object' && payload && 'detail' in payload
          ? String((payload as { detail: unknown }).detail)
          : `Request failed with HTTP ${res.status}`;
      throw new Error(detail);
    }
    return payload as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'Request timed out while waiting for the free compute container. If it was asleep, click Run once more now that it has woken up.'
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function fetchHealth(): Promise<HealthResponse> {
  return fetchJson<HealthResponse>('/health', { method: 'GET' }, 70_000);
}

export function fetchSamples(): Promise<SamplesCatalog> {
  return fetchJson<SamplesCatalog>('/api/samples', { method: 'GET' }, 30_000);
}

export function postReconstruct(formData: FormData): Promise<ReconstructResponse> {
  return fetchJson<ReconstructResponse>('/api/reconstruct', { method: 'POST', body: formData });
}

export function postBuild(formData: FormData): Promise<BuildResponse> {
  return fetchJson<BuildResponse>('/api/build', { method: 'POST', body: formData });
}

export function postExistingDocking(formData: FormData): Promise<ExistingDockingResponse> {
  return fetchJson<ExistingDockingResponse>('/api/existing-docking', { method: 'POST', body: formData });
}

export function createExistingDockingJob(formData: FormData): Promise<JobCreateResponse> {
  return fetchJson<JobCreateResponse>('/api/existing-docking/jobs', { method: 'POST', body: formData }, 75_000);
}

export function createBatchBuildJob(formData: FormData): Promise<BatchJobCreateResponse> {
  return fetchJson<BatchJobCreateResponse>('/api/batch-build/jobs', { method: 'POST', body: formData }, 75_000);
}

export function fetchJobStatus<T = ExistingDockingResponse>(jobId: string): Promise<JobStatusResponse<T>> {
  return fetchJson<JobStatusResponse<T>>(`/api/jobs/${encodeURIComponent(jobId)}`, { method: 'GET' }, 25_000);
}

export function fetchJobComplex(jobId: string, stem: string): Promise<{ key: string; pdb: string }> {
  return fetchJson<{ key: string; pdb: string }>(
    `/api/jobs/${encodeURIComponent(jobId)}/complex/${encodeURIComponent(stem)}`,
    { method: 'GET' },
    30_000
  );
}

export function getJobZipUrl(jobId: string): string {
  return `${getApiBase()}/api/jobs/${encodeURIComponent(jobId)}/download.zip`;
}

export function postValidateConfig(
  yamlText: string,
  kind = 'interactions',
  profileCsvText?: string
): Promise<ValidateConfigResponse> {
  const fd = new FormData();
  fd.append('yaml_text', yamlText);
  fd.append('kind', kind);
  if (profileCsvText && profileCsvText.trim()) {
    fd.append('profile_csv_text', profileCsvText);
  }
  return fetchJson<ValidateConfigResponse>('/api/validate-config', { method: 'POST', body: fd }, 30_000);
}

export function postValidateConfigFormData(formData: FormData): Promise<ValidateConfigResponse> {
  return fetchJson<ValidateConfigResponse>('/api/validate-config', { method: 'POST', body: formData }, 35_000);
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function rowsToCsv(rows: Record<string, string | undefined>[]): string {
  if (!rows.length) return '';
  const headers = Object.keys(rows[0]);
  const esc = (v: string | undefined) => {
    const s = v ?? '';
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\n');
}
