import React, { useEffect, useState } from 'react';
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
      <div
        className="d2m-mono mb-4 flex flex-wrap items-center justify-between gap-2 border-y py-1.5 text-xs"
        style={{ borderColor: 'var(--rule)', color: 'var(--ink-2)' }}
      >
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--ink)' }}>
            <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--ok)' }} />
            Backend ready
          </span>
          <span style={{ color: 'var(--rule-strong)' }}>|</span>
          <span>dock2md {v.dock2md || '0.5.1'}</span>
          {v.plip && <span>· PLIP {v.plip}</span>}
          {v.openbabel && <span>· Open Babel {v.openbabel}</span>}
          {v.rdkit && <span>· RDKit {v.rdkit}</span>}
        </div>
        <span style={{ color: 'var(--ink-3)' }}>
          ≤{health.max_live_poses ?? 150} poses · {health.max_batch_upload_mb ?? 25} MB batch · ephemeral
        </span>
      </div>
    );
  }

  if (state === 'waking') {
    return (
      <div
        className="d2m-mono mb-4 flex flex-wrap items-center justify-between gap-2 border-y py-1.5 text-xs"
        style={{ borderColor: 'var(--rule)', color: 'var(--ink-2)' }}
      >
        <span className="inline-flex items-center gap-2">
          <span className="inline-block h-2 w-2 animate-pulse rounded-full" style={{ backgroundColor: 'var(--warn)' }} />
          Waking Render container… (cold start ~30–45 s after idle)
        </span>
        <span style={{ color: 'var(--ink-3)' }}>{getApiBase()}</span>
      </div>
    );
  }

  return (
    <div
      className="d2m-mono mb-4 flex flex-wrap items-center justify-between gap-2 border-y py-1.5 text-xs"
      style={{ borderColor: 'var(--refused)', backgroundColor: 'var(--refused-wash)', color: 'var(--ink)' }}
    >
      <span className="inline-flex items-center gap-2 px-2">
        <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--refused)' }} />
        Backend unreachable: {errMsg}
      </span>
      <button
        type="button"
        onClick={ping}
        className="px-2 font-medium underline underline-offset-4"
        style={{ color: 'var(--accent)' }}
      >
        Retry
      </button>
    </div>
  );
}
