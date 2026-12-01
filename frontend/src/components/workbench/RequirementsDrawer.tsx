import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  INTERACTION_TYPES,
  type RequirementsMode,
  type WorkflowConfigState,
} from '../../lib/workflowContract';

interface Props {
  config: WorkflowConfigState;
  onChange: (next: WorkflowConfigState) => void;
}

export default function RequirementsDrawer({ config, onChange }: Props) {
  const setReqMode = (mode: RequirementsMode) => {
    onChange({ ...config, reqMode: mode });
  };

  return (
    <div className="space-y-3 pb-3 pt-2 text-xs">
      {/* Segmented control: Off | Simple | AND/OR */}
      <div
        className="grid grid-cols-3 overflow-hidden rounded-[2px] border text-xs"
        style={{ borderColor: 'var(--rule-strong)' }}
      >
        {(
          [
            ['none', 'Off'],
            ['binding', 'Simple (binding_requirements)'],
            ['complex', 'AND/OR (complex_requirements)'],
          ] as const
        ).map(([m, label], idx) => (
          <button
            key={m}
            type="button"
            onClick={() => setReqMode(m)}
            className={`px-2 py-1.5 font-medium transition ${idx > 0 ? 'border-l' : ''}`}
            style={
              config.reqMode === m
                ? {
                    backgroundColor: 'var(--accent-wash)',
                    color: 'var(--accent)',
                    borderColor: 'var(--rule-strong)',
                    fontWeight: 600,
                  }
                : {
                    backgroundColor: 'var(--surface)',
                    color: 'var(--ink-2)',
                    borderColor: 'var(--rule-strong)',
                  }
            }
          >
            {label}
          </button>
        ))}
      </div>

      {config.reqMode === 'binding' && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span style={{ color: 'var(--ink-2)' }}>Enforcement mode</span>
            <div
              className="inline-flex overflow-hidden rounded-[2px] border"
              style={{ borderColor: 'var(--rule-strong)' }}
            >
              {(['filter', 'penalize'] as const).map((beh, idx) => (
                <button
                  key={beh}
                  type="button"
                  onClick={() => onChange({ ...config, bindingReqBehavior: beh })}
                  className={`d2m-mono px-2.5 py-1 text-xs ${idx > 0 ? 'border-l' : ''}`}
                  style={
                    config.bindingReqBehavior === beh
                      ? {
                          backgroundColor: 'var(--accent)',
                          color: 'var(--accent-ink)',
                          borderColor: 'var(--rule-strong)',
                        }
                      : {
                          backgroundColor: 'var(--surface)',
                          color: 'var(--ink-2)',
                          borderColor: 'var(--rule-strong)',
                        }
                  }
                >
                  {beh}
                </button>
              ))}
            </div>
          </div>

          <p className="m-0 text-[11.5px]" style={{ color: 'var(--ink-3)' }}>
            {config.bindingReqBehavior === 'filter'
              ? 'filter excludes candidates missing any essential residue from final ranking.'
              : 'penalize keeps every candidate ranked and unlocks the essential_residue_satisfaction metric.'}
          </p>

          <div className="space-y-1.5">
            {config.essentialResidues.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 items-center gap-1.5">
                <input
                  type="text"
                  value={row.residue}
                  onChange={(e) => {
                    const next = [...config.essentialResidues];
                    next[idx] = { ...row, residue: e.target.value };
                    onChange({ ...config, essentialResidues: next });
                  }}
                  placeholder="A:PHE295"
                  className="d2m-input d2m-mono col-span-5"
                />
                <select
                  value={row.interaction}
                  onChange={(e) => {
                    const next = [...config.essentialResidues];
                    next[idx] = { ...row, interaction: e.target.value };
                    onChange({ ...config, essentialResidues: next });
                  }}
                  className="d2m-input d2m-mono col-span-6"
                >
                  {INTERACTION_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...config,
                      essentialResidues: config.essentialResidues.filter((_, i) => i !== idx),
                    })
                  }
                  aria-label="Remove essential residue"
                  className="col-span-1 flex justify-center p-1 hover:opacity-75"
                  style={{ color: 'var(--ink-3)' }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              onChange({
                ...config,
                essentialResidues: [...config.essentialResidues, { residue: '', interaction: 'hydrogen_bond' }],
              })
            }
            className="d2m-btn-secondary inline-flex items-center gap-1 px-2 py-1 text-xs"
          >
            <Plus className="h-3 w-3" /> Add residue rule
          </button>
        </div>
      )}

      {config.reqMode === 'complex' && (
        <div className="space-y-2.5">
          <p className="m-0 text-[11.5px]" style={{ color: 'var(--ink-3)' }}>
            Every clause below must hold (<code className="d2m-mono">mandatory.all_of</code>). Use{' '}
            <code className="d2m-mono">any_of</code> clauses for alternative pocket contacts.
          </p>

          {config.complexClauses.map((clause, idx) => (
            <div
              key={idx}
              className="space-y-1.5 border-l-2 pl-3 py-1"
              style={{ borderColor: 'var(--rule-strong)' }}
            >
              {clause.kind === 'single' ? (
                <div className="grid grid-cols-12 items-center gap-1.5">
                  <input
                    type="text"
                    value={clause.residue}
                    onChange={(e) => {
                      const next = [...config.complexClauses];
                      next[idx] = { ...clause, residue: e.target.value };
                      onChange({ ...config, complexClauses: next });
                    }}
                    placeholder="A:TYR341"
                    className="d2m-input d2m-mono col-span-5"
                  />
                  <select
                    value={clause.interaction}
                    onChange={(e) => {
                      const next = [...config.complexClauses];
                      next[idx] = { ...clause, interaction: e.target.value };
                      onChange({ ...config, complexClauses: next });
                    }}
                    className="d2m-input d2m-mono col-span-6"
                  >
                    {INTERACTION_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...config,
                        complexClauses: config.complexClauses.filter((_, i) => i !== idx),
                      })
                    }
                    aria-label="Remove clause"
                    className="col-span-1 flex justify-center p-1 hover:opacity-75"
                    style={{ color: 'var(--ink-3)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="d2m-mono text-[11px] font-semibold" style={{ color: 'var(--ink-2)' }}>
                      any_of (match at least one)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...config,
                          complexClauses: config.complexClauses.filter((_, i) => i !== idx),
                        })
                      }
                      className="text-[11px] underline underline-offset-2"
                      style={{ color: 'var(--ink-3)' }}
                    >
                      Remove group
                    </button>
                  </div>
                  {clause.options.map((opt, oIdx) => (
                    <div key={oIdx} className="grid grid-cols-12 items-center gap-1.5">
                      <input
                        type="text"
                        value={opt.residue}
                        onChange={(e) => {
                          const next = [...config.complexClauses];
                          const nextOpts = [...clause.options];
                          nextOpts[oIdx] = { ...opt, residue: e.target.value };
                          next[idx] = { ...clause, options: nextOpts };
                          onChange({ ...config, complexClauses: next });
                        }}
                        placeholder="A:PHE295"
                        className="d2m-input d2m-mono col-span-5"
                      />
                      <select
                        value={opt.interaction}
                        onChange={(e) => {
                          const next = [...config.complexClauses];
                          const nextOpts = [...clause.options];
                          nextOpts[oIdx] = { ...opt, interaction: e.target.value };
                          next[idx] = { ...clause, options: nextOpts };
                          onChange({ ...config, complexClauses: next });
                        }}
                        className="d2m-input d2m-mono col-span-6"
                      >
                        {INTERACTION_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...config.complexClauses];
                          next[idx] = {
                            ...clause,
                            options: clause.options.filter((_, j) => j !== oIdx),
                          };
                          onChange({ ...config, complexClauses: next });
                        }}
                        aria-label="Remove option"
                        className="col-span-1 flex justify-center p-1 hover:opacity-75"
                        style={{ color: 'var(--ink-3)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      const next = [...config.complexClauses];
                      next[idx] = {
                        ...clause,
                        options: [...clause.options, { residue: '', interaction: 'hydrogen_bond' }],
                      };
                      onChange({ ...config, complexClauses: next });
                    }}
                    className="d2m-btn-secondary inline-flex items-center gap-1 px-2 py-0.5 text-[11px]"
                  >
                    <Plus className="h-3 w-3" /> Add OR option
                  </button>
                </div>
              )}
            </div>
          ))}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...config,
                  complexClauses: [
                    ...config.complexClauses,
                    { kind: 'single', residue: '', interaction: 'any', options: [] },
                  ],
                })
              }
              className="d2m-btn-secondary inline-flex items-center gap-1 px-2 py-1 text-xs"
            >
              <Plus className="h-3 w-3" /> Add required contact
            </button>
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...config,
                  complexClauses: [
                    ...config.complexClauses,
                    {
                      kind: 'any_of',
                      residue: '',
                      interaction: 'any',
                      options: [
                        { residue: '', interaction: 'hydrogen_bond' },
                        { residue: '', interaction: 'hydrogen_bond' },
                      ],
                    },
                  ],
                })
              }
              className="d2m-btn-secondary inline-flex items-center gap-1 px-2 py-1 text-xs"
            >
              <Plus className="h-3 w-3" /> Add any_of (OR) group
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
