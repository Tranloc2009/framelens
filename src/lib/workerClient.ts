import type {
  BenchmarkRun,
  TrainingConfig,
  TrainingJob,
  WorkerConnectionState,
  WorkerHardwareTelemetry,
} from '../types/lab';

/**
 * Validates that the worker URL is strictly localhost / loopback to enforce
 * local-only security policy.
 */
export function validateLocalWorkerUrl(rawUrl: string): { valid: boolean; normalized: string; error?: string } {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, normalized: rawUrl, error: 'Only http:// or https:// is allowed.' };
    }
    const host = parsed.hostname.toLowerCase();
    if (host !== '127.0.0.1' && host !== 'localhost' && host !== '[::1]') {
      return {
        valid: false,
        normalized: rawUrl,
        error: 'Security policy restricts Local Training Worker to localhost (127.0.0.1) only.',
      };
    }
    return { valid: true, normalized: parsed.origin };
  } catch {
    return { valid: false, normalized: rawUrl, error: 'Invalid URL format.' };
  }
}

function buildHeaders(token: string): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token.trim()) {
    headers['Authorization'] = `Bearer ${token.trim()}`;
  }
  return headers;
}

export async function checkWorkerHealth(
  baseUrl: string,
  token: string,
): Promise<WorkerConnectionState> {
  const checkedAt = new Date().toISOString();
  const validation = validateLocalWorkerUrl(baseUrl);
  if (!validation.valid) {
    return {
      connected: false,
      checking: false,
      baseUrl,
      lastCheckedAt: checkedAt,
      error: validation.error,
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch(`${validation.normalized}/api/health`, {
      method: 'GET',
      headers: buildHeaders(token),
      signal: controller.signal,
    });
    window.clearTimeout(timer);

    if (!res.ok) {
      return {
        connected: false,
        checking: false,
        baseUrl: validation.normalized,
        lastCheckedAt: checkedAt,
        error: `Worker responded with HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as {
      worker_version?: string;
      rea_video?: { available: boolean; version?: string; commit?: string };
      hardware?: WorkerHardwareTelemetry;
    };

    return {
      connected: true,
      checking: false,
      baseUrl: validation.normalized,
      workerVersion: data.worker_version ?? '1.0.0',
      reaVideoEngine: data.rea_video,
      hardware: data.hardware,
      lastCheckedAt: checkedAt,
    };
  } catch (err) {
    window.clearTimeout(timer);
    return {
      connected: false,
      checking: false,
      baseUrl: validation.normalized,
      lastCheckedAt: checkedAt,
      error:
        err instanceof Error && err.name === 'AbortError'
          ? 'Connection timed out (3.5s) — Local Worker is offline.'
          : 'Offline · Worker Disconnected',
    };
  }
}

export async function fetchWorkerJobs(
  baseUrl: string,
  token: string,
): Promise<TrainingJob[]> {
  const validation = validateLocalWorkerUrl(baseUrl);
  if (!validation.valid) throw new Error(validation.error);

  const res = await fetch(`${validation.normalized}/api/training/jobs`, {
    headers: buildHeaders(token),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { jobs: TrainingJob[] };
  return data.jobs ?? [];
}

export async function startWorkerTrainingJob(
  baseUrl: string,
  token: string,
  payload: {
    name: string;
    config: TrainingConfig;
    datasetExport: unknown;
  },
): Promise<TrainingJob> {
  const validation = validateLocalWorkerUrl(baseUrl);
  if (!validation.valid) throw new Error(validation.error);

  const res = await fetch(`${validation.normalized}/api/training/start`, {
    method: 'POST',
    headers: buildHeaders(token),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(body || `Worker rejected job (HTTP ${res.status})`);
  }
  return (await res.json()) as TrainingJob;
}

export async function cancelWorkerTrainingJob(
  baseUrl: string,
  token: string,
  jobId: string,
): Promise<TrainingJob> {
  const validation = validateLocalWorkerUrl(baseUrl);
  if (!validation.valid) throw new Error(validation.error);

  const res = await fetch(`${validation.normalized}/api/training/jobs/${encodeURIComponent(jobId)}/cancel`, {
    method: 'POST',
    headers: buildHeaders(token),
  });
  if (!res.ok) throw new Error(`Cancel failed (HTTP ${res.status})`);
  return (await res.json()) as TrainingJob;
}

export async function runWorkerReaBaseline(
  baseUrl: string,
  token: string,
  payload: {
    datasetExport: unknown;
    toleranceMs: number;
    splitEvaluated: string;
  },
): Promise<BenchmarkRun> {
  const validation = validateLocalWorkerUrl(baseUrl);
  if (!validation.valid) throw new Error(validation.error);

  const res = await fetch(`${validation.normalized}/api/baseline/rea-video/run`, {
    method: 'POST',
    headers: buildHeaders(token),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(body || `Baseline run failed (HTTP ${res.status})`);
  }
  return (await res.json()) as BenchmarkRun;
}
