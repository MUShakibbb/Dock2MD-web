import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import YamlCodeEditor from '../YamlCodeEditor';
import RankingDrawer from './RankingDrawer';
import RequirementsDrawer from './RequirementsDrawer';
import {
  ENGINE_OPTIONS,
  applyQuickPreset,
  detectActiveQuickPreset,
  getVisibleMetrics,
  type ContractWarning,
  type DockingEngine,
  type GninaScoreType,
  type QuickPresetId,
  type SelectionCriterion,
  type UploadSlotState,
  type WorkflowConfigState,
} from '../../lib/workflowContract';

type DrawerId = 'ranking' | 'reference' | 'requirements' | 'selection' | 'complex_build' | 'yaml';

interface Props {
  config: WorkflowConfigState;
  slots: UploadSlotState;
  yamlText: string;
  rawEdited: boolean;
  warnings: ContractWarning[];
  onConfigChange: (next: WorkflowConfigState) => void;
  onSlotsChange: (patch: Partial<UploadSlotState>) => void;
  onYamlChange: (next: string) => void;
  onResetYamlToGui: () => void;
  onInjectFault: (kind: 'mistyped_residue' | 'placeholder' | 'typo_key' | 'complexes_ranking') => void;
}

function DisclosureRow({
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div style={{ borderBottom: '1px solid var(--rule)' }}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 py-2.5 text-left"
      >
        <span className="text-[13px] font-medium" style={{ color: 'var(--ink)' }}>
          {title}
        </span>
        <span className="d2m-mono flex items-center gap-1.5 text-[11.5px]" style={{ color: 'var(--ink-3)' }}>
          <span className="max-w-[190px] truncate">{summary}</span>
          {open ? <ChevronDown className="h-3.5 w-3.5 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0" />}
        </span>
      </button>
      {open && <div className="pb-1">{children}</div>}
    </div>
  );
}

const QUICK_PRESETS: { id: QuickPresetId; label: string }[] = [
  { id: 'affinity_hbonds', label: 'Affinity + H-bonds' },
  { id: 'affinity_only', label: 'Affinity only' },
  { id: 'pocket_profile', label: 'Pocket + Profile' },
];

export default function ConfigureStep({
  config,
  slots,
  yamlText,
  rawEdited,
  warnings,
  onConfigChange,
  onSlotsChange,
  onYamlChange,
  onResetYamlToGui,
  onInjectFault,
}: Props) {
  const [openDrawer, setOpenDrawer] = useState<DrawerId | null>(null);
  const toggleDrawer = (id: DrawerId) => setOpenDrawer((cur) => (cur === id ? null : id));

  const isDocking = config.inputMode === 'docking';
  const isComplexes = config.inputMode === 'complexes';
  const supportsRanking = !isComplexes;
  const activePreset = detectActiveQuickPreset(config);

  const visibleMetrics = getVisibleMetrics(config);
  const enabledMetricCount = visibleMetrics.filter((m) => config.metrics[m]?.enabled).length;
  const showReferenceDrawer =
    supportsRanking && config.rankingEnabled && Boolean(config.metrics.interaction_similarity?.enabled);

  const reqSummary =
    config.reqMode === 'none'
      ? 'Off'
      : config.reqMode === 'binding'
      ? `Simple · ${config.bindingReqBehavior} (${config.essentialResidues.filter((r) => r.residue.trim()).length})`
      : `AND/OR (${config.complexClauses.length})`;

  const selSummary =
    config.selectionCriterion === 'off'
      ? 'Off'
      : config.selectionCriterion === 'score_threshold'
      ? `≤ ${config.selectionThreshold} (${config.selectionUnit})`
      : config.selectionCriterion === 'top_percent'
      ? `Top ${config.selectionTopPercent}% (${config.selectionUnit})`
      : `Top ${config.selectionTopN} (${config.selectionUnit})`;

  const buildSummary = [
    config.includeHetatm ? 'HETATM' : 'no HETATM',
    config.validateComplex ? 'validate' : 'no validate',
    slots.scoresInputFile ? 'scores_input' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section aria-label="Step 2 Configure" className="pt-4">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="d2m-serif m-0 text-[1.1rem]" style={{ color: 'var(--ink)' }}>
          2 · Configure
        </h2>
        <span className="d2m-mono text-[11px]" style={{ color: 'var(--ink-3)' }}>
          {isComplexes ? 'Direct PLIP 3.0.0' : config.rankingEnabled ? config.strategy : 'PLIP only (ranking off)'}
        </span>
      </div>

      {/* Always-visible 80% controls */}
      <div className="space-y-3 py-3 text-xs" style={{ borderTop: '1px solid var(--rule-strong)' }}>
        {isDocking && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <label className="block sm:col-span-7">
              <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                Docking engine format (read-only)
              </span>
              <select
                value={config.engine}
                onChange={(e) => {
                  const eng = e.target.value as DockingEngine;
                  const pm =
                    eng !== 'gnina' && ['cnn_score', 'cnn_affinity', 'minimized_affinity'].includes(config.primaryMetric)
                      ? 'docking_score'
                      : config.primaryMetric;
                  onConfigChange({ ...config, engine: eng, primaryMetric: pm });
                }}
                className="d2m-input w-full"
              >
                {ENGINE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block sm:col-span-5">
              <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                Pose range (≤150 total)
              </span>
              <input
                type="text"
                value={config.pose}
                onChange={(e) => onConfigChange({ ...config, pose: e.target.value })}
                placeholder="1, 1-3, 1-5"
                className="d2m-input d2m-mono w-full"
              />
            </label>

            {config.engine === 'gnina' && (
              <label className="block sm:col-span-12">
                <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                  GNINA native score term (<code className="d2m-mono">gnina_score</code>)
                </span>
                <select
                  value={config.gninaScore}
                  onChange={(e) => onConfigChange({ ...config, gninaScore: e.target.value as GninaScoreType })}
                  className="d2m-input d2m-mono w-full"
                >
                  <option value="cnnscore">cnnscore</option>
                  <option value="cnnaffinity">cnnaffinity</option>
                  <option value="minimizedaffinity">minimizedaffinity</option>
                </select>
              </label>
            )}
          </div>
        )}

        {isComplexes && (
          <div className="space-y-3">
            <div
              className="border-l-[3px] py-2 pl-3 text-xs leading-relaxed"
              style={{
                borderLeftColor: 'var(--accent)',
                backgroundColor: 'var(--raised)',
                color: 'var(--ink-2)',
              }}
            >
              <strong style={{ color: 'var(--ink)' }}>Direct PLIP contract:</strong> Skips complex generation and runs
              PLIP 3.0.0 directly on each complex PDB to write <code className="d2m-mono">interactions.csv</code> and
              summary. Pre-built complex PDBs carry no docking score, so Dock2MD refuses{' '}
              <code className="d2m-mono">ranking:</code> and does not apply active-site requirements in this mode — use{' '}
              <strong style={{ color: 'var(--ink)' }}>Docking Poses</strong> or{' '}
              <strong style={{ color: 'var(--ink)' }}>Interactions CSV</strong> to rank.
            </div>

            <label className="block">
              <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                Optional <code className="d2m-mono">ligand_resname</code> (only when cofactors/ions make ligand detection
                ambiguous)
              </span>
              <input
                type="text"
                value={config.complexLigandResname}
                onChange={(e) => onConfigChange({ ...config, complexLigandResname: e.target.value })}
                placeholder="Auto-detect (leave blank)"
                className="d2m-input d2m-mono w-full"
              />
            </label>
          </div>
        )}

        {supportsRanking && (
          <div className="space-y-2 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 font-medium" style={{ color: 'var(--ink)' }}>
                <input
                  type="checkbox"
                  checked={config.rankingEnabled}
                  onChange={(e) => onConfigChange({ ...config, rankingEnabled: e.target.checked })}
                />
                <span>Enable ranking</span>
              </label>

              {config.rankingEnabled && (
                <div className="flex flex-wrap items-center gap-1">
                  {QUICK_PRESETS.map((p) => {
                    const isActive = activePreset === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onConfigChange(applyQuickPreset(config, p.id))}
                        className="rounded-[2px] border px-2 py-0.5 text-[11.5px] font-medium transition"
                        style={
                          isActive
                            ? {
                                backgroundColor: 'var(--accent-wash)',
                                borderColor: 'var(--accent)',
                                color: 'var(--accent)',
                              }
                            : {
                                backgroundColor: 'var(--surface)',
                                borderColor: 'var(--rule-strong)',
                                color: 'var(--ink-2)',
                              }
                        }
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Inline contract warnings (calm left hairline, never noisy banners) */}
      {warnings.length > 0 && (
        <div
          className="mb-2 border-l-[3px] px-3 py-2 text-xs"
          style={{
            borderLeftColor: warnings.some((w) => w.severity === 'error') ? 'var(--refused)' : 'var(--warn)',
            backgroundColor: warnings.some((w) => w.severity === 'error') ? 'var(--refused-wash)' : 'var(--warn-wash)',
            color: 'var(--ink)',
          }}
        >
          <ul className="m-0 list-disc space-y-1 pl-4">
            {warnings.map((w, i) => (
              <li key={i}>{w.message}</li>
            ))}
          </ul>
        </div>
      )}

      {/* One-at-a-time ruled disclosure rows */}
      <div style={{ borderTop: '1px solid var(--rule)' }}>
        {supportsRanking && config.rankingEnabled && (
          <DisclosureRow
            title="Ranking & Metrics"
            summary={`${config.strategy} · ${enabledMetricCount} metric(s)`}
            open={openDrawer === 'ranking'}
            onToggle={() => toggleDrawer('ranking')}
          >
            <RankingDrawer config={config} onChange={onConfigChange} />
          </DisclosureRow>
        )}

        {showReferenceDrawer && (
          <DisclosureRow
            title="Reference Compound"
            summary={
              config.similaritySource === 'profile_csv'
                ? slots.profileCsvFile
                  ? `profile_csv (${slots.profileCsvFile.name})`
                  : 'Curated profile_csv'
                : slots.refPoseFile
                ? `Pose (${slots.refPoseFile.name})`
                : 'Known-binder pose (missing)'
            }
            open={openDrawer === 'reference'}
            onToggle={() => toggleDrawer('reference')}
          >
            <div className="space-y-2.5 pb-3 pt-2 text-xs">
              <div
                className="grid grid-cols-2 overflow-hidden rounded-[2px] border"
                style={{ borderColor: 'var(--rule-strong)' }}
              >
                {(
                  [
                    ['pose', 'Known-binder pose'],
                    ['profile_csv', 'Curated profile_csv'],
                  ] as const
                ).map(([src, label], idx) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() =>
                      onConfigChange({
                        ...config,
                        similaritySource: src,
                        similarityGeometry: src === 'profile_csv' ? false : config.similarityGeometry,
                      })
                    }
                    className={`px-2.5 py-1.5 font-medium transition ${idx > 0 ? 'border-l' : ''}`}
                    style={
                      config.similaritySource === src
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

              {config.similaritySource === 'pose' ? (
                <div className="space-y-2">
                  <label className="block">
                    <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                      Known-binder pose (<code className="d2m-mono">.pdb, .pdbqt, .sdf, .mol2</code>)
                    </span>
                    <input
                      type="file"
                      accept=".pdb,.pdbqt,.sdf,.sd,.mol2"
                      onChange={(e) => onSlotsChange({ refPoseFile: e.target.files?.[0] || null })}
                      className="d2m-input w-full"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block" style={{ color: 'var(--ink-3)' }}>
                      Optional <code className="d2m-mono">ligand_reference</code> (.sdf / .mol2, only if pose lacks bond
                      orders)
                    </span>
                    <input
                      type="file"
                      accept=".sdf,.sd,.mol,.mol2"
                      onChange={(e) => onSlotsChange({ refLigandFile: e.target.files?.[0] || null })}
                      className="d2m-input w-full"
                    />
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2" style={{ color: 'var(--ink-2)' }}>
                    <input
                      type="checkbox"
                      checked={config.similarityGeometry}
                      onChange={(e) => onConfigChange({ ...config, similarityGeometry: e.target.checked })}
                    />
                    <span>Enable reference-anchored geometry grading</span>
                  </label>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="m-0 text-[11.5px]" style={{ color: 'var(--ink-3)' }}>
                    Curated <code className="d2m-mono">profile_csv</code> declares required contacts and optional
                    distance/angle acceptance bands. <code className="d2m-mono">geometry.enabled</code> stays off
                    (refused for curated profiles).
                  </p>
                  <label className="block">
                    <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                      Upload <code className="d2m-mono">interaction_profile.csv</code> (or edit inline below)
                    </span>
                    <input
                      type="file"
                      accept=".csv"
                      onChange={(e) => onSlotsChange({ profileCsvFile: e.target.files?.[0] || null })}
                      className="d2m-input w-full"
                    />
                  </label>
                  {!slots.profileCsvFile && (
                    <YamlCodeEditor
                      value={config.profileCsvText}
                      onChange={(val) => onConfigChange({ ...config, profileCsvText: val })}
                      filename="interaction_profile.csv"
                      heightPx={135}
                      language="csv"
                    />
                  )}
                </div>
              )}
            </div>
          </DisclosureRow>
        )}

        {supportsRanking && config.rankingEnabled && (
          <DisclosureRow
            title="Active-Site Requirements"
            summary={reqSummary}
            open={openDrawer === 'requirements'}
            onToggle={() => toggleDrawer('requirements')}
          >
            <RequirementsDrawer config={config} onChange={onConfigChange} />
          </DisclosureRow>
        )}

        {isDocking && (
          <DisclosureRow
            title="Candidate Selection (selection:)"
            summary={selSummary}
            open={openDrawer === 'selection'}
            onToggle={() => toggleDrawer('selection')}
          >
            <div className="space-y-2.5 pb-3 pt-2 text-xs">
              <div
                className="grid grid-cols-2 overflow-hidden rounded-[2px] border sm:grid-cols-4"
                style={{ borderColor: 'var(--rule-strong)' }}
              >
                {(
                  [
                    ['off', 'Off'],
                    ['score_threshold', 'score_threshold'],
                    ['top_percent', 'top_percent'],
                    ['top_n', 'top_n'],
                  ] as const
                ).map(([crit, label], idx) => (
                  <button
                    key={crit}
                    type="button"
                    onClick={() => onConfigChange({ ...config, selectionCriterion: crit as SelectionCriterion })}
                    className={`d2m-mono px-2 py-1.5 text-[11.5px] font-medium transition ${idx > 0 ? 'border-l' : ''}`}
                    style={
                      config.selectionCriterion === crit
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

              {config.selectionCriterion !== 'off' && (
                <div className="grid grid-cols-2 gap-2.5">
                  {config.selectionCriterion === 'score_threshold' && (
                    <label className="block">
                      <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                        Threshold
                      </span>
                      <input
                        type="number"
                        step={0.5}
                        value={config.selectionThreshold}
                        onChange={(e) =>
                          onConfigChange({ ...config, selectionThreshold: parseFloat(e.target.value) || -7.0 })
                        }
                        className="d2m-input d2m-mono w-full"
                      />
                    </label>
                  )}
                  {config.selectionCriterion === 'top_percent' && (
                    <label className="block">
                      <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                        Top percent (%)
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={config.selectionTopPercent}
                        onChange={(e) =>
                          onConfigChange({ ...config, selectionTopPercent: parseFloat(e.target.value) || 20 })
                        }
                        className="d2m-input d2m-mono w-full"
                      />
                    </label>
                  )}
                  {config.selectionCriterion === 'top_n' && (
                    <label className="block">
                      <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                        Top N count
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={150}
                        value={config.selectionTopN}
                        onChange={(e) =>
                          onConfigChange({ ...config, selectionTopN: parseInt(e.target.value, 10) || 50 })
                        }
                        className="d2m-input d2m-mono w-full"
                      />
                    </label>
                  )}

                  <label className="block">
                    <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                      Unit (<code className="d2m-mono">selection.unit</code>)
                    </span>
                    <select
                      value={config.selectionUnit}
                      onChange={(e) =>
                        onConfigChange({ ...config, selectionUnit: e.target.value as 'compound' | 'pose' })
                      }
                      className="d2m-input d2m-mono w-full"
                    >
                      <option value="compound">compound</option>
                      <option value="pose">pose</option>
                    </select>
                  </label>
                </div>
              )}
            </div>
          </DisclosureRow>
        )}

        {isDocking && (
          <DisclosureRow
            title="Complex Build & Score Manifest"
            summary={buildSummary}
            open={openDrawer === 'complex_build'}
            onToggle={() => toggleDrawer('complex_build')}
          >
            <div className="space-y-2.5 pb-3 pt-2 text-xs">
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                <label className="inline-flex cursor-pointer items-center gap-2" style={{ color: 'var(--ink-2)' }}>
                  <input
                    type="checkbox"
                    checked={config.includeHetatm}
                    onChange={(e) => onConfigChange({ ...config, includeHetatm: e.target.checked })}
                  />
                  <span>
                    <code className="d2m-mono">include_hetatm</code> (waters / metals / cofactors)
                  </span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2" style={{ color: 'var(--ink-2)' }}>
                  <input
                    type="checkbox"
                    checked={config.validateComplex}
                    onChange={(e) => onConfigChange({ ...config, validateComplex: e.target.checked })}
                  />
                  <span>
                    <code className="d2m-mono">validate</code> complex geometry
                  </span>
                </label>
                <label className="inline-flex cursor-pointer items-center gap-2" style={{ color: 'var(--ink-2)' }}>
                  <input
                    type="checkbox"
                    checked={config.keepComplexes}
                    onChange={(e) => onConfigChange({ ...config, keepComplexes: e.target.checked })}
                  />
                  <span>Keep 3D complex PDBs</span>
                </label>
              </div>

              <label className="block">
                <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                  Optional <code className="d2m-mono">scores_input</code> CSV manifest
                </span>
                <input
                  type="file"
                  accept=".csv"
                  onChange={(e) => onSlotsChange({ scoresInputFile: e.target.files?.[0] || null })}
                  className="d2m-input w-full"
                />
              </label>

              <p className="m-0 text-[11.5px]" style={{ color: 'var(--ink-3)' }}>
                Note: <code className="d2m-mono">identifier.fetch_pubchem</code> is disabled on the hosted runner; supply
                local reference ligands above.
              </p>
            </div>
          </DisclosureRow>
        )}

        <DisclosureRow
          title="YAML Preview / Edit"
          summary={rawEdited ? 'Edited manually' : 'Synced to GUI'}
          open={openDrawer === 'yaml'}
          onToggle={() => toggleDrawer('yaml')}
        >
          <div className="space-y-2 pb-3 pt-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                  Test refusal:
                </span>
                {!isComplexes ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onInjectFault('mistyped_residue')}
                      className="d2m-btn-secondary px-2 py-0.5 text-[11px]"
                    >
                      A:ALA295
                    </button>
                    <button
                      type="button"
                      onClick={() => onInjectFault('placeholder')}
                      className="d2m-btn-secondary px-2 py-0.5 text-[11px]"
                    >
                      A:***
                    </button>
                    <button
                      type="button"
                      onClick={() => onInjectFault('typo_key')}
                      className="d2m-btn-secondary px-2 py-0.5 text-[11px]"
                    >
                      stratgey
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onInjectFault('complexes_ranking')}
                    className="d2m-btn-secondary px-2 py-0.5 text-[11px]"
                  >
                    Add ranking: (verify refusal)
                  </button>
                )}
              </div>
              {rawEdited && (
                <button
                  type="button"
                  onClick={onResetYamlToGui}
                  className="text-xs underline underline-offset-4"
                  style={{ color: 'var(--accent)' }}
                >
                  Reset to GUI
                </button>
              )}
            </div>

            <YamlCodeEditor
              value={yamlText}
              onChange={onYamlChange}
              filename="workflow_existing_docking.yaml"
              heightPx={340}
              language="yaml"
            />
          </div>
        </DisclosureRow>
      </div>
    </section>
  );
}
