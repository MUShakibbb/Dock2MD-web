import React, { useEffect, useState } from 'react';
import { Activity, AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import { fetchHealth, getApiBase } from '../lib/api';
import type { HealthResponse } from '../lib/types';

export default function BackendStatusBar() {
  const [state, setState] = useState<'waking' | 'ready' | 'offline'>('waking');
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [errMsg, setErrMsg] = useState<string>('');

  const ping = async () => {
    setState('waking');
    setErrMsg('');
    try {
      const h = await fetchHealth();
      setHealth(h);
      setState('ready');
    } catch (e) {
      setErrMsg(e instanceof Error ? e.message : 'Unable to reach live backend.');
      setState('offline');
    }
  };

  useEffect(() => {
    void ping();
  }, []);

  if (state === 'ready' && health) {
    const v = health.versions || {};
    return (
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-500/30 bg-teal-500/10 px-4 py-2.5 text-xs text-teal-900 dark:text-teal-100">
        <div className="flex flex-wrap items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
          <span className="font-semibold">Live CLI Backend Ready</span>
          <span className="opacity-75">·</span>
          <span>Dock2MD {v.dock2md || 'v0.5.1'}</span>
          {v.plip && <span>· PLIP {v.plip}</span>}
          {v.openbabel && <span>· Open Babel {v.openbabel}</span>}
          {v.rdkit && <span>· RDKit {v.rdkit}</span>}
        </div>
        <span className="text-[11px] opacity-75">
          Stateless ephemeral execution · up to {health.max_live_poses ?? 150} poses · max{' '}
          {health.max_batch_upload_mb ?? 25} MB batch
        </span>
      </div>
    );
  }

  if (state === 'waking') {
    return (
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-100">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 shrink-0 animate-pulse text-amber-600 dark:text-amber-400" />
          <span className="font-semibold">Warming up free Dock2MD + PLIP container...</span>
          <span className="opacity-80">(First visit after idle can take ~30–45 s on Render Free)</span>
        </div>
        <span className="font-mono text-[11px] opacity-70">{getApiBase()}</span>
      </div>
    );
  }

  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-900 dark:text-rose-100">
      <div className="flex items-center gap-2">
        <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
        <span className="font-semibold">Live backend unreachable:</span>
        <span className="opacity-90">{errMsg}</span>
      </div>
      <button
        type="button"
        onClick={ping}
        className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 px-2.5 py-1 font-medium hover:bg-rose-500/15"
      >
        <RefreshCw className="h-3.5 w-3.5" /> Retry
      </button>
    </div>
  );
}
