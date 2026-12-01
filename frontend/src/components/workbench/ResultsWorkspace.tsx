import React, { useEffect, useMemo, useState } from 'react';
import { Archive, ChevronDown, ChevronRight, Download, Maximize2, Minimize2 } from 'lucide-react';
import CliCommandBox from '../CliCommandBox';
import Viewer3D, { PLIP_COLORS } from '../Viewer3D';
import { downloadTextFile, getJobZipUrl, rowsToCsv } from '../../lib/api';
import type { ExistingDockingResponse, InteractionRow, JobStatusResponse } from '../../lib/types';

interface Props {
  running: boolean;
  jobProgress: JobStatusResponse | null;
  result: ExistingDockingResponse | null;
  allComplexKeys: string[];
  selectedComplexKey: string;
  loadingComplexKey: string | null;
  activePdb: string | null;
  onSelectComplex: (stem: string) => void;
  isPreviewExpanded?: boolean;
  onToggleExpandPreview?: () => void;
}

const HIDDEN_RANKING_COLS = new Set([
  'final_rank',
  'compound_id',
  'representative_pose',
  'interaction_eligibility_pass',
  'interaction_eligibility_failure_reason',
  'docking_score',
  'docking_engine',
  'score_name',
  'score_direction',
  'docking_score_direction',
  'score_units',
  'ranking_strategy',
  'representative_pose_primary_metric',
  'ranking_effective_weights',
  'execution_primary_score',
  'ranking_metrics_requested_count',
  'ranking_metrics_available_count',
  'is_reference_compound',
  'fingerprint_similarity_binary',
]);

function isCompactHiddenCol(col: string): boolean {
  return (
    HIDDEN_RANKING_COLS.has(col) ||
    col.endsWith('_details') ||
    (col.endsWith('_rank') && col !== 'final_rank')
  );
}

function prettyColLabel(col: string): string {
  const map: Record<string, string> = {
    heavy_atom_count: 'Heavy Atoms',
    docking_score_per_heavy_atom: 'LE (Score/HA)',
    hydrogen_bonds: 'H-Bonds',
    important_residue_coverage: 'Imp. Res.',
    key_contact_satisfaction: 'Imp. Res.',
    binding_site_coverage: 'Pocket Cov.',
    interaction_similarity: 'Int. Sim.',
    fingerprint_similarity: 'Int. Sim.',
    essential_residue_satisfaction: 'Ess. Sat.',
    cnn_score: 'CNN Score',
    cnn_affinity: 'CNN Aff.',
    minimized_affinity: 'Min. Aff.',
    aggregate_rank_value: 'Agg. Rank',
    dscore: 'D-Score',
    composite_score: 'Composite',
    composite_rank_sum: 'Rank Sum',
    weighted_rank_sum: 'W-Rank Sum',
  };
  return map[col] || col.replace(/_/g, ' ');
}

function fmtCell(val: string | undefined): string {
  if (val === undefined || val === null || val === '') return '—';
  const n = Number(val);
  if (!Number.isNaN(n) && val.includes('.')) {
    return n.toFixed(3);
  }
  return val;
}

export function ResultsViewport({
  running,
  jobProgress,
  result,
  allComplexKeys,
  selectedComplexKey,
  loadingComplexKey,
  activePdb,
  onSelectComplex,
  isPreviewExpanded = false,
  onToggleExpandPreview,
}: Props) {
  const [activeTypes, setActiveTypes] = useState<string[]>(Object.keys(PLIP_COLORS));

  const activePoseCoords = useMemo(() => {
    if (!result || !result.coordinates.length) return [];
    if (!selectedComplexKey) return result.coordinates;
    const m = selectedComplexKey.match(/^(.+)_pose(\d+)_complex$/i);
    if (m) {
      const [, cid, poseNum] = m;
      const exact = result.coordinates.filter(
        (c) => String(c.identifier) === cid && String(c.pose) === poseNum
      );
      if (exact.length) return exact;
      return result.coordinates.filter((c) => String(c.pose) === poseNum);
    }
    const byId = result.coordinates.filter((c) => String(c.identifier) === selectedComplexKey);
    return byId.length ? byId : result.coordinates;
  }, [result, selectedComplexKey]);

  const interactionTypeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of activePoseCoords) {
      const k = (c.interaction_type || '').toLowerCase();
      counts[k] = (counts[k] || 0) + 1;
    }
    return counts;
  }, [activePoseCoords]);

  const toggleType = (key: string) => {
    setActiveTypes((prev) => (prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]));
  };

  return (
    <div className="space-y-4">
      {running && jobProgress && (
        <div className="d2m-panel overflow-hidden">
          <div className="h-[2px] w-full" style={{ backgroundColor: 'var(--raised)' }}>
            <div className="h-full w-2/3 animate-pulse" style={{ backgroundColor: 'var(--accent)' }} />
          </div>
          <div className="d2m-mono flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs">
            <span style={{ color: 'var(--ink)' }}>
              ● {jobProgress.status === 'queued' ? 'Queued' : 'Running Dock2MD'}
              {jobProgress.poses_completed > 0 ? ` · ${jobProgress.poses_completed} pose(s)` : ''} ·{' '}
              {jobProgress.elapsed_sec.toFixed(1)} s
            </span>
            <span
              className="max-w-xs truncate text-[11.5px]"
              style={{ color: 'var(--ink-3)' }}
              title={jobProgress.last_log}
            >
              {jobProgress.last_log}
            </span>
          </div>
        </div>
      )}

      {(allComplexKeys.length > 0 || Object.keys(interactionTypeCounts).length > 0) && (
        <div className="d2m-panel divide-y text-xs" style={{ borderColor: 'var(--rule)' }}>
          {allComplexKeys.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-medium" style={{ color: 'var(--ink-2)' }}>
                  Complex ({allComplexKeys.length}):
                </span>
                {allComplexKeys.length <= 6 ? (
                  allComplexKeys.map((k) => {
                    const active = selectedComplexKey === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => onSelectComplex(k)}
                        className="d2m-mono rounded-[2px] border px-2 py-0.5 text-xs transition"
                        style={
                          active
                            ? {
                                backgroundColor: 'var(--accent)',
                                borderColor: 'var(--accent)',
                                color: 'var(--accent-ink)',
                              }
                            : {
                                backgroundColor: 'var(--surface)',
                                borderColor: 'var(--rule-strong)',
                                color: 'var(--ink-2)',
                              }
                        }
                      >
                        {loadingComplexKey === k ? 'Loading…' : k.replace(/_complex$/, '')}
                      </button>
                    );
                  })
                ) : (
                  <select
                    value={selectedComplexKey}
                    onChange={(e) => onSelectComplex(e.target.value)}
                    className="d2m-input d2m-mono"
                  >
                    {allComplexKeys.map((k) => (
                      <option key={k} value={k}>
                        {k.replace(/_complex$/, '')}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <span className="d2m-mono text-[11.5px]" style={{ color: 'var(--ink-3)' }}>
                {activePoseCoords.length} contact(s) in 3D
              </span>
            </div>
          )}

          {Object.keys(interactionTypeCounts).length > 0 && (
            <div className="flex flex-wrap items-center gap-2 px-3.5 py-2" style={{ borderColor: 'var(--rule)' }}>
              <span className="font-medium" style={{ color: 'var(--ink-2)' }}>
                PLIP contacts:
              </span>
              {Object.entries(interactionTypeCounts).map(([itype, count]) => {
                const meta = PLIP_COLORS[itype] || { label: itype, color: '#2F6FDE', hex: '#2F6FDE' };
                const active = activeTypes.includes(itype);
                return (
                  <button
                    key={itype}
                    type="button"
                    onClick={() => toggleType(itype)}
                    className="inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-0.5 text-xs font-medium transition"
                    style={{
                      borderColor: active ? 'var(--rule-strong)' : 'var(--rule)',
                      backgroundColor: active ? 'var(--raised)' : 'transparent',
                      color: active ? 'var(--ink)' : 'var(--ink-3)',
                      opacity: active ? 1 : 0.55,
                    }}
                  >
                    <span
                      className="inline-block h-2 w-2 rounded-[1px]"
                      style={{ backgroundColor: meta.hex }}
                    />
                    {meta.label} ({count})
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <Viewer3D
        mode="plip"
        pdbData={activePdb}
        coordinates={activePoseCoords}
        activeInteractionTypes={activeTypes}
        height={isPreviewExpanded ? 540 : 380}
        title="PLIP 3.0.0 3D Interactions"
        resizableHeight
        headerExtra={
          onToggleExpandPreview ? (
            <button
              type="button"
              onClick={onToggleExpandPreview}
              title={isPreviewExpanded ? 'Restore compact preview' : 'Expand 3D preview for figure export'}
              className="d2m-btn-secondary hidden items-center p-1.5 lg:inline-flex"
            >
              {isPreviewExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          ) : undefined
        }
      />

      {result && !result.ok && (
        <div
          className="d2m-panel border-l-[3px] p-4 text-xs"
          style={{
            borderLeftColor: 'var(--refused)',
            backgroundColor: 'var(--refused-wash)',
            color: 'var(--ink)',
          }}
        >
          <div className="text-[13px] font-semibold" style={{ color: 'var(--refused)' }}>
            ● Workflow refused (exit {result.returncode})
          </div>
          <p className="d2m-mono mt-1.5 mb-0 whitespace-pre-wrap">{result.error}</p>
        </div>
      )}

      {result?.ok && (
        <div className="d2m-panel flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
          <span className="d2m-mono font-medium" style={{ color: 'var(--ok)' }}>
            ● Completed in {result.elapsed_sec} s · {result.interactions_total ?? result.interactions.length} contacts
            {result.ranking.length > 0 ? ` · ${result.ranking_total ?? result.ranking.length} ranked` : ''}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {result.job_id && result.has_zip && (
              <a
                href={getJobZipUrl(result.job_id)}
                download={`dock2md_results_${result.job_id}.zip`}
                className="d2m-btn-primary inline-flex items-center gap-1.5 px-2.5 py-1 text-xs no-underline"
              >
                <Archive className="h-3.5 w-3.5" /> Bundle (.zip)
              </a>
            )}
            {result.ranking.length > 0 && (
              <button
                type="button"
                onClick={() => downloadTextFile('final_ranking.csv', rowsToCsv(result.ranking), 'text/csv')}
                className="d2m-btn-secondary inline-flex items-center gap-1 px-2 py-1 text-xs"
              >
                <Download className="h-3 w-3" /> final_ranking.csv
              </button>
            )}
            {result.interactions.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    'interactions.csv',
                    rowsToCsv(result.interactions as unknown as Record<string, string | undefined>[]),
                    'text/csv'
                  )
                }
                className="d2m-btn-secondary inline-flex items-center gap-1 px-2 py-1 text-xs"
              >
                <Download className="h-3 w-3" /> interactions.csv
              </button>
            )}
            {result.sanitized_yaml && (
              <button
                type="button"
                onClick={() => downloadTextFile('workflow_existing_docking.yaml', result.sanitized_yaml || '')}
                className="d2m-btn-secondary inline-flex items-center gap-1 px-2 py-1 text-xs"
              >
                <Download className="h-3 w-3" /> workflow.yaml
              </button>
            )}
            {result.provenance_md && (
              <button
                type="button"
                onClick={() => downloadTextFile('PROVENANCE.md', result.provenance_md || '')}
                className="d2m-btn-secondary inline-flex items-center gap-1 px-2 py-1 text-xs"
              >
                <Download className="h-3 w-3" /> PROVENANCE.md
              </button>
            )}
            {selectedComplexKey && activePdb && (
              <button
                type="button"
                onClick={() => downloadTextFile(`${selectedComplexKey}.pdb`, activePdb)}
                className="d2m-btn-secondary inline-flex items-center gap-1 px-2 py-1 text-xs"
              >
                <Download className="h-3 w-3" /> Active PDB
              </button>
            )}
          </div>
        </div>
      )}

      <CliCommandBox command={result?.cli_command} stdout={result?.stdout} stderr={result?.stderr} />
    </div>
  );
}

interface TablesProps {
  result: ExistingDockingResponse;
  allComplexKeys: string[];
  selectedComplexKey: string;
  onSelectComplex: (stem: string) => void;
}

interface PoseContactGroup {
  key: string;
  identifier: string;
  pose: string;
  rows: InteractionRow[];
  typeCounts: [string, number][];
  complexStem: string | null;
}

export function ResultsTables({ result, allComplexKeys, selectedComplexKey, onSelectComplex }: TablesProps) {
  const [showAllRankCols, setShowAllRankCols] = useState(false);

  const poseGroups = useMemo<PoseContactGroup[]>(() => {
    const map = new Map<string, InteractionRow[]>();
    for (const row of result.interactions) {
      const k = `${row.identifier}::${row.pose}`;
      const list = map.get(k);
      if (list) list.push(row);
      else map.set(k, [row]);
    }
    const groups: PoseContactGroup[] = [];
    for (const [key, rows] of map.entries()) {
      const first = rows[0];
      const counts = new Map<string, number>();
      for (const r of rows) {
        const itype = (r.interaction_type || '').toLowerCase();
        counts.set(itype, (counts.get(itype) || 0) + 1);
      }
      const candPoseStem = `${first.identifier}_pose${first.pose}_complex`;
      const complexStem = allComplexKeys.includes(candPoseStem)
        ? candPoseStem
        : allComplexKeys.includes(first.identifier)
        ? first.identifier
        : null;
      groups.push({
        key,
        identifier: first.identifier,
        pose: first.pose,
        rows,
        typeCounts: Array.from(counts.entries()),
        complexStem,
      });
    }
    return groups;
  }, [result.interactions, allComplexKeys]);

  // Expand ONLY the first pose by default; clicking any other pose row toggles its full details
  const [expandedPoses, setExpandedPoses] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (poseGroups.length > 0) {
      setExpandedPoses({ [poseGroups[0].key]: true });
    } else {
      setExpandedPoses({});
    }
  }, [result, poseGroups.length > 0 ? poseGroups[0].key : '']);

  const togglePoseGroup = (key: string) => {
    setExpandedPoses((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const expandAllPoses = () => {
    const next: Record<string, boolean> = {};
    for (const g of poseGroups) next[g.key] = true;
    setExpandedPoses(next);
  };

  const collapseAllPoses = () => {
    setExpandedPoses({});
  };

  const extraRankingCols = useMemo(() => {
    if (!result.ranking?.length) return [];
    const keys = Object.keys(result.ranking[0]);
    const coreAlways = new Set([
      'final_rank',
      'compound_id',
      'representative_pose',
      'interaction_eligibility_pass',
      'docking_score',
    ]);
    return keys.filter((k) => {
      if (coreAlways.has(k)) return false;
      if (!showAllRankCols && isCompactHiddenCol(k)) return false;
      return result.ranking.some((r) => (r[k] ?? '') !== '');
    });
  }, [result, showAllRankCols]);

  return (
    <div className="mt-8 space-y-8">
      {result.ranking.length > 0 && (
        <section>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="d2m-serif m-0 text-[1.25rem]" style={{ color: 'var(--ink)' }}>
              Ranked candidates{' '}
              <span className="d2m-mono text-xs font-normal" style={{ color: 'var(--ink-3)' }}>
                final_ranking.csv · {result.ranking.length}
                {result.ranking_total && result.ranking_total > result.ranking.length
                  ? ` of ${result.ranking_total}`
                  : ''}
              </span>
            </h2>
            <div className="flex items-center gap-3 text-xs">
              {allComplexKeys.length > 0 && (
                <span style={{ color: 'var(--ink-3)' }}>Select a row to load its 3D complex</span>
              )}
              <button
                type="button"
                onClick={() => setShowAllRankCols((v) => !v)}
                className="d2m-btn-secondary px-2 py-0.5 text-xs"
              >
                {showAllRankCols ? 'Compact columns' : 'All CSV columns'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto" style={{ borderTop: '2px solid var(--ink)' }}>
            <table className="w-full border-collapse text-left text-[12.5px]">
              <thead
                className="sticky top-0"
                style={{ backgroundColor: 'var(--paper)', borderBottom: '1px solid var(--rule-strong)' }}
              >
                <tr style={{ color: 'var(--ink)' }}>
                  <th className="num px-3 py-2 font-semibold">Rank</th>
                  <th className="px-3 py-2 font-semibold">Compound</th>
                  <th className="num px-3 py-2 font-semibold">Pose</th>
                  <th className="num px-3 py-2 font-semibold">
                    {(() => {
                      const row0 = result.ranking[0];
                      const units = (row0?.score_units || '').trim();
                      if (units) return `Score (${units})`;
                      const sname = (row0?.score_name || '').toLowerCase();
                      if (sname.includes('cnn')) return 'Score (CNN)';
                      const eng = (row0?.docking_engine || '').toLowerCase();
                      if (['vina', 'smina', 'autodock4'].includes(eng)) return 'Score (kcal/mol)';
                      return 'Score';
                    })()}
                  </th>
                  <th className="px-3 py-2 font-semibold">Eligibility</th>
                  {extraRankingCols.map((c) => (
                    <th key={c} className="num whitespace-nowrap px-3 py-2 font-semibold" title={c}>
                      {prettyColLabel(c)}
                    </th>
                  ))}
                  {allComplexKeys.length > 0 && <th className="px-3 py-2 text-right font-semibold">3D</th>}
                </tr>
              </thead>
              <tbody>
                {result.ranking.map((r, i) => {
                  const candStem = `${r.compound_id}_pose${r.representative_pose}_complex`;
                  const hasComplex = allComplexKeys.includes(candStem);
                  const isSelected = selectedComplexKey === candStem;
                  const passed = r.interaction_eligibility_pass === 'true';
                  return (
                    <tr
                      key={`${r.compound_id}-${i}`}
                      onClick={() => hasComplex && onSelectComplex(candStem)}
                      className={hasComplex ? 'cursor-pointer transition' : ''}
                      style={{
                        borderBottom: '1px solid var(--rule)',
                        backgroundColor: isSelected ? 'var(--accent-wash)' : 'transparent',
                        boxShadow: isSelected ? 'inset 2px 0 0 var(--accent)' : undefined,
                      }}
                    >
                      <td className="num px-3 py-2 font-semibold" style={{ color: 'var(--ink-3)' }}>
                        {r.final_rank || '—'}
                      </td>
                      <td className="d2m-mono px-3 py-2 font-medium" style={{ color: 'var(--ink)' }}>
                        {r.compound_id}
                      </td>
                      <td className="num px-3 py-2" style={{ color: 'var(--ink-2)' }}>
                        {r.representative_pose}
                      </td>
                      <td className="num px-3 py-2 font-semibold" style={{ color: 'var(--ink)' }}>
                        {fmtCell(r.docking_score)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-xs font-semibold">
                        <span
                          style={{ color: passed ? 'var(--ok)' : 'var(--refused)' }}
                          title={r.interaction_eligibility_failure_reason || ''}
                        >
                          ● {passed ? 'Pass' : 'Filtered'}
                        </span>
                      </td>
                      {extraRankingCols.map((c) => (
                        <td key={c} className="num whitespace-nowrap px-3 py-2" style={{ color: 'var(--ink-2)' }}>
                          {fmtCell(r[c])}
                        </td>
                      ))}
                      {allComplexKeys.length > 0 && (
                        <td className="px-3 py-2 text-right text-xs">
                          {hasComplex ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectComplex(candStem);
                              }}
                              className="font-medium underline underline-offset-4"
                              style={{ color: 'var(--accent)' }}
                            >
                              {isSelected ? 'Viewing' : 'Inspect'}
                            </button>
                          ) : (
                            <span style={{ color: 'var(--ink-3)' }}>—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section>
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="d2m-serif m-0 text-[1.25rem]" style={{ color: 'var(--ink)' }}>
            PLIP 3.0.0 contacts{' '}
            <span className="d2m-mono text-xs font-normal" style={{ color: 'var(--ink-3)' }}>
              interactions.csv · {poseGroups.length} pose(s) · {result.interactions.length}
              {result.interactions_total && result.interactions_total > result.interactions.length
                ? ` of ${result.interactions_total}`
                : ''}{' '}
              contacts
            </span>
          </h2>
          {poseGroups.length > 1 && (
            <div className="flex items-center gap-2 text-xs">
              <span style={{ color: 'var(--ink-3)' }}>Click any pose row to inspect contacts</span>
              <button type="button" onClick={expandAllPoses} className="d2m-btn-secondary px-2 py-0.5 text-xs">
                Expand all
              </button>
              <button type="button" onClick={collapseAllPoses} className="d2m-btn-secondary px-2 py-0.5 text-xs">
                Collapse all
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto" style={{ borderTop: '2px solid var(--ink)' }}>
          <div style={{ borderBottom: '2px solid var(--ink)' }}>
            {poseGroups.map((group) => {
              const isOpen = Boolean(expandedPoses[group.key]);
              const isViewing3D = Boolean(group.complexStem && selectedComplexKey === group.complexStem);
              return (
                <div key={group.key} style={{ borderBottom: '1px solid var(--rule)' }}>
                  <div
                    role="button"
                    tabIndex={0}
                    aria-expanded={isOpen}
                    onClick={() => togglePoseGroup(group.key)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        togglePoseGroup(group.key);
                      }
                    }}
                    className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-3 py-2.5 transition"
                    style={{
                      backgroundColor: isOpen ? 'var(--raised)' : 'var(--surface)',
                      boxShadow: isViewing3D ? 'inset 2px 0 0 var(--accent)' : undefined,
                    }}
                  >
                    <div className="flex flex-wrap items-center gap-2.5 text-[13px]">
                      <span style={{ color: 'var(--ink-3)' }}>
                        {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      </span>
                      <span className="d2m-mono font-semibold" style={{ color: 'var(--ink)' }}>
                        {group.identifier}
                      </span>
                      <span
                        className="d2m-mono rounded-[2px] border px-1.5 py-0.5 text-[11px]"
                        style={{
                          borderColor: 'var(--rule-strong)',
                          backgroundColor: 'var(--surface)',
                          color: 'var(--ink-2)',
                        }}
                      >
                        Pose {group.pose}
                      </span>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {group.typeCounts.map(([itype, cnt]) => {
                          const meta = PLIP_COLORS[itype];
                          return (
                            <span
                              key={itype}
                              className="inline-flex items-center gap-1"
                              style={{ color: 'var(--ink-2)' }}
                            >
                              <span
                                className="inline-block h-2 w-2 rounded-[1px]"
                                style={{ backgroundColor: meta?.hex || '#64748b' }}
                              />
                              <span>
                                {meta?.label || itype} ({cnt})
                              </span>
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-xs">
                      <span className="d2m-mono" style={{ color: 'var(--ink-3)' }}>
                        {group.rows.length} contact{group.rows.length === 1 ? '' : 's'}
                      </span>
                      {group.complexStem && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectComplex(group.complexStem!);
                          }}
                          className="font-medium underline underline-offset-4"
                          style={{ color: 'var(--accent)' }}
                        >
                          {isViewing3D ? 'Viewing 3D' : 'View 3D'}
                        </button>
                      )}
                    </div>
                  </div>

                  {isOpen && (
                    <div className="overflow-x-auto" style={{ borderTop: '1px solid var(--rule)' }}>
                      <table className="w-full border-collapse text-left text-[12.5px]">
                        <thead
                          style={{ backgroundColor: 'var(--paper)', borderBottom: '1px solid var(--rule-strong)' }}
                        >
                          <tr style={{ color: 'var(--ink)' }}>
                            <th className="px-4 py-1.5 font-semibold">Residue</th>
                            <th className="px-3 py-1.5 font-semibold">Interaction</th>
                            <th className="num px-3 py-1.5 font-semibold">Dist (Å)</th>
                            <th className="num px-3 py-1.5 font-semibold">Angle (°)</th>
                            <th className="px-3 py-1.5 font-semibold">Chemistry basis</th>
                          </tr>
                        </thead>
                        <tbody>
                          {group.rows.map((row, idx) => {
                            const meta = PLIP_COLORS[(row.interaction_type || '').toLowerCase()];
                            return (
                              <tr key={idx} style={{ borderBottom: '1px solid var(--rule)' }}>
                                <td className="d2m-mono px-4 py-1.5 font-semibold" style={{ color: 'var(--ink)' }}>
                                  {row.protein_chain}:{row.protein_resname}
                                  {row.protein_resnum}
                                </td>
                                <td className="px-3 py-1.5">
                                  <span
                                    className="inline-flex items-center gap-1.5 font-medium"
                                    style={{ color: 'var(--ink)' }}
                                  >
                                    <span
                                      className="inline-block h-2 w-2 rounded-[1px]"
                                      style={{ backgroundColor: meta?.hex || '#64748b' }}
                                    />
                                    {meta?.label || row.interaction_type}
                                  </span>
                                </td>
                                <td className="num px-3 py-1.5" style={{ color: 'var(--ink-2)' }}>
                                  {row.distance}
                                </td>
                                <td className="num px-3 py-1.5" style={{ color: 'var(--ink-2)' }}>
                                  {row.angle || '—'}
                                </td>
                                <td className="d2m-mono px-3 py-1.5 text-xs" style={{ color: 'var(--ink-3)' }}>
                                  {row.chemistry_basis || '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
