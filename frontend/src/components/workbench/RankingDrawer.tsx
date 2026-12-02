import React from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import {
  INTERACTION_TYPES,
  METRIC_META,
  getPrimaryMetricOptions,
  getVisibleMetrics,
  type MetricConfig,
  type MetricId,
  type RankingStrategy,
  type WorkflowConfigState,
} from '../../lib/workflowContract';

interface Props {
  config: WorkflowConfigState;
  onChange: (next: WorkflowConfigState) => void;
}

const STRATEGIES: { value: RankingStrategy; label: string }[] = [
  { value: 'weighted_rank_sum', label: 'weighted_rank_sum' },
  { value: 'rank_sum', label: 'rank_sum' },
  { value: 'lexicographic', label: 'lexicographic' },
  { value: 'single', label: 'single' },
];

export default function RankingDrawer({ config, onChange }: Props) {
  const visibleMetrics = getVisibleMetrics(config);
  const enabledMetrics = visibleMetrics.filter((m) => config.metrics[m]?.enabled);
  const totalWeight = enabledMetrics.reduce(
    (acc, m) => acc + Math.max(0, Number(config.metrics[m]?.weight || 0)),
    0
  );
  const needsWeights = config.strategy === 'weighted_rank_sum';
  const primaryOptions = getPrimaryMetricOptions(config.engine, config.inputMode);

  const updateMetric = (id: MetricId, patch: Partial<MetricConfig>) => {
    onChange({
      ...config,
      metrics: {
        ...config.metrics,
        [id]: { ...config.metrics[id], ...patch },
      },
    });
  };

  const moveMetric = (id: MetricId, dir: -1 | 1) => {
    const idx = config.metricOrder.indexOf(id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= config.metricOrder.length) return;
    const nextOrder = [...config.metricOrder];
    const [item] = nextOrder.splice(idx, 1);
    nextOrder.splice(target, 0, item);
    onChange({ ...config, metricOrder: nextOrder });
  };

  return (
    <div className="space-y-3 pb-3 pt-2 text-xs">
      {config.inputMode === 'complexes' && (
        <p className="m-0 text-[11.5px]" style={{ color: 'var(--ink-3)' }}>
          Pre-built <code className="d2m-mono">.pdb</code> complexes carry no docking score — showing interaction-only
          metrics.
        </p>
      )}
      {/* Strategy + Primary Metric */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
            Strategy
          </span>
          <select
            value={config.strategy}
            onChange={(e) => onChange({ ...config, strategy: e.target.value as RankingStrategy })}
            className="d2m-input d2m-mono w-full"
          >
            {STRATEGIES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
            Primary metric (representative pose)
          </span>
          <select
            value={config.primaryMetric}
            onChange={(e) => onChange({ ...config, primaryMetric: e.target.value })}
            className="d2m-input d2m-mono w-full"
          >
            {primaryOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Ruled Metric Table */}
      <div style={{ borderTop: '1px solid var(--rule-strong)' }}>
        <div
          className="grid grid-cols-12 items-center gap-2 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em]"
          style={{ borderBottom: '1px solid var(--rule)', color: 'var(--ink-3)' }}
        >
          <div className={needsWeights ? 'col-span-7' : 'col-span-10'}>Metric</div>
          {needsWeights && <div className="col-span-3 text-right">Weight</div>}
          {needsWeights && <div className="col-span-2 text-right">Share</div>}
          {!needsWeights && config.strategy === 'lexicographic' && (
            <div className="col-span-2 text-right">Order</div>
          )}
        </div>

        {visibleMetrics.map((mid) => {
          const meta = METRIC_META[mid];
          const m = config.metrics[mid];
          const effPct =
            m.enabled && totalWeight > 0 ? Math.round((Math.max(0, Number(m.weight || 0)) / totalWeight) * 100) : 0;

          return (
            <div key={mid} style={{ borderBottom: '1px solid var(--rule)' }}>
              <div className="grid grid-cols-12 items-center gap-2 py-2">
                <label className={`${needsWeights ? 'col-span-7' : 'col-span-10'} flex cursor-pointer items-start gap-2`}>
                  <input
                    type="checkbox"
                    checked={m.enabled}
                    onChange={(e) => updateMetric(mid, { enabled: e.target.checked })}
                    className="mt-0.5 shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="d2m-mono block font-medium" style={{ color: 'var(--ink)' }}>
                      {meta.label}
                    </span>
                    <span className="block text-[11.5px]" style={{ color: 'var(--ink-3)' }}>
                      {meta.shortDesc}
                    </span>
                  </span>
                </label>

                {needsWeights && (
                  <>
                    <div className="col-span-3 text-right">
                      {m.enabled ? (
                        <input
                          type="number"
                          min={0}
                          step={0.05}
                          value={m.weight}
                          onChange={(e) => updateMetric(mid, { weight: parseFloat(e.target.value) || 0 })}
                          className="d2m-input d2m-mono w-full text-right"
                          aria-label={`Weight for ${mid}`}
                        />
                      ) : (
                        <span className="d2m-mono" style={{ color: 'var(--ink-3)' }}>
                          —
                        </span>
                      )}
                    </div>
                    <div className="d2m-mono col-span-2 text-right" style={{ color: m.enabled ? 'var(--ink-2)' : 'var(--ink-3)' }}>
                      {m.enabled ? `${effPct}%` : '—'}
                    </div>
                  </>
                )}

                {!needsWeights && config.strategy === 'lexicographic' && (
                  <div className="col-span-2 flex justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => moveMetric(mid, -1)}
                      title="Move priority up"
                      className="d2m-btn-secondary p-1"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveMetric(mid, 1)}
                      title="Move priority down"
                      className="d2m-btn-secondary p-1"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>

              {/* Inline parameters for important_residue_coverage */}
              {mid === 'important_residue_coverage' && m.enabled && (
                <div
                  className="mb-2.5 ml-5 space-y-2 border-l-2 pl-3"
                  style={{ borderColor: 'var(--rule-strong)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium" style={{ color: 'var(--ink-2)' }}>
                      Key residues (chain:RESNUM)
                    </span>
                    <label className="inline-flex cursor-pointer items-center gap-1.5" style={{ color: 'var(--ink-2)' }}>
                      <input
                        type="checkbox"
                        checked={config.importantGeometry}
                        onChange={(e) => onChange({ ...config, importantGeometry: e.target.checked })}
                      />
                      <span>Geometry grading</span>
                    </label>
                  </div>

                  {config.importantResidues.map((row, idx) => (
                    <div key={idx} className="grid grid-cols-12 items-center gap-1.5">
                      <input
                        type="text"
                        value={row.residue}
                        onChange={(e) => {
                          const next = [...config.importantResidues];
                          next[idx] = { ...row, residue: e.target.value };
                          onChange({ ...config, importantResidues: next });
                        }}
                        placeholder="A:PHE295"
                        className="d2m-input d2m-mono col-span-4"
                      />
                      <select
                        value={row.interaction}
                        onChange={(e) => {
                          const next = [...config.importantResidues];
                          next[idx] = { ...row, interaction: e.target.value };
                          onChange({ ...config, importantResidues: next });
                        }}
                        className="d2m-input d2m-mono col-span-5"
                      >
                        {INTERACTION_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={0.1}
                        step={0.5}
                        value={row.weight}
                        onChange={(e) => {
                          const next = [...config.importantResidues];
                          next[idx] = { ...row, weight: parseFloat(e.target.value) || 1 };
                          onChange({ ...config, importantResidues: next });
                        }}
                        title="Per-residue relative weight"
                        className="d2m-input d2m-mono col-span-2 text-right"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onChange({
                            ...config,
                            importantResidues: config.importantResidues.filter((_, i) => i !== idx),
                          })
                        }
                        aria-label="Remove key residue"
                        className="col-span-1 flex justify-center p-1 hover:opacity-75"
                        style={{ color: 'var(--ink-3)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...config,
                        importantResidues: [
                          ...config.importantResidues,
                          { residue: '', interaction: 'any', weight: 1.0 },
                        ],
                      })
                    }
                    className="d2m-btn-secondary inline-flex items-center gap-1 px-2 py-1 text-xs"
                  >
                    <Plus className="h-3 w-3" /> Add residue
                  </button>
                </div>
              )}

              {/* Inline parameters for binding_site_coverage */}
              {mid === 'binding_site_coverage' && m.enabled && (
                <div
                  className="mb-2.5 ml-5 border-l-2 pl-3"
                  style={{ borderColor: 'var(--rule-strong)' }}
                >
                  <label className="block">
                    <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                      Pocket residues (comma or newline separated)
                    </span>
                    <input
                      type="text"
                      value={config.bindingSiteText}
                      onChange={(e) => onChange({ ...config, bindingSiteText: e.target.value })}
                      placeholder="A:TYR72, A:TRP86, A:PHE295, A:TYR341"
                      className="d2m-input d2m-mono w-full"
                    />
                  </label>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {needsWeights && (
        <p className="m-0 text-[11.5px]" style={{ color: 'var(--ink-3)' }}>
          Weights are relative — Dock2MD normalizes enabled metric weights automatically and records effective shares in{' '}
          <code className="d2m-mono">run_manifest.json</code>.
        </p>
      )}
    </div>
  );
}
