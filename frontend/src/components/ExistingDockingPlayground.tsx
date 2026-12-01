import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Archive, Download, Loader2 } from 'lucide-react';
import BackendStatusBar from './BackendStatusBar';
import CliCommandBox from './CliCommandBox';
import RankingConfigBuilder, {
  buildWorkflowYaml,
  createPresetBuilderConfig,
  type BuilderConfig,
  type InputMode,
} from './RankingConfigBuilder';
import Viewer3D, { PLIP_COLORS } from './Viewer3D';
import YamlCodeEditor from './YamlCodeEditor';
import {
  createExistingDockingJob,
  downloadTextFile,
  fetchJobComplex,
  fetchJobStatus,
  getJobZipUrl,
  postValidateConfig,
  rowsToCsv,
} from '../lib/api';
import type { ExistingDockingResponse, JobStatusResponse, ValidateConfigResponse } from '../lib/types';

type PresetId = 'ache_donepezil_live_plip' | 'ache_csv_rerank' | 'ache_csv_full_ranking' | 'custom';

const FAULT_BASE_YAML = `receptor: receptor.pdb

interactions_csv:
  enabled: true
  path: prior_run/interactions.csv

binding_requirements:
  enabled: true
  mode: filter
  essential_residues:
    - residue: A:PHE295
      interaction: hydrogen_bond

ranking:
  enabled: true
  strategy: weighted_rank_sum
  primary_metric: docking_score
  metrics:
    docking_score:
      weight: 0.50
    hydrogen_bonds:
      weight: 0.30
    important_residue_coverage:
      enabled: true
      weight: 0.20
      residues:
        - A:PHE295
        - A:TRP86
        - A:TYR341

output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
`;

const FAULT_SNIPPETS = [
  {
    label: 'Mistyped residue (A:ALA295)',
    yaml: FAULT_BASE_YAML.replace('residue: A:PHE295', 'residue: A:ALA295'),
  },
  {
    label: 'Placeholder (A:***)',
    yaml: FAULT_BASE_YAML.replace('- A:TYR341', '- A:***'),
  },
  {
    label: 'Typo key (stratgey)',
    yaml: FAULT_BASE_YAML.replace('strategy: weighted_rank_sum', 'stratgey: weighted_rank_sum'),
  },
];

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

export default function ExistingDockingPlayground() {
  const [presetMode, setPresetMode] = useState<PresetId>('ache_donepezil_live_plip');
  const [editorTab, setEditorTab] = useState<'builder' | 'yaml'>('builder');
  const [builderCfg, setBuilderCfg] = useState<BuilderConfig>(() =>
    createPresetBuilderConfig('ache_donepezil_live_plip')
  );
  const [yamlText, setYamlText] = useState<string>(() =>
    buildWorkflowYaml(createPresetBuilderConfig('ache_donepezil_live_plip'))
  );
  const [rawEdited, setRawEdited] = useState(false);

  const [receptorFile, setReceptorFile] = useState<File | null>(null);
  const [dockingFiles, setDockingFiles] = useState<File[]>([]);
  const [ligandFiles, setLigandFiles] = useState<File[]>([]);
  const [complexFiles, setComplexFiles] = useState<File[]>([]);
  const [interactionsCsvFile, setInteractionsCsvFile] = useState<File | null>(null);
  const [summaryCsvFile, setSummaryCsvFile] = useState<File | null>(null);
  const [coordinatesCsvFile, setCoordinatesCsvFile] = useState<File | null>(null);
  const [scoresInputFile, setScoresInputFile] = useState<File | null>(null);

  const [refPoseFile, setRefPoseFile] = useState<File | null>(null);
  const [refLigandFile, setRefLigandFile] = useState<File | null>(null);
  const [profileCsvFile, setProfileCsvFile] = useState<File | null>(null);

  const [validating, setValidating] = useState(false);
  const [valResult, setValResult] = useState<ValidateConfigResponse | null>(null);

  const [running, setRunning] = useState(false);
  const [jobProgress, setJobProgress] = useState<JobStatusResponse | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [result, setResult] = useState<ExistingDockingResponse | null>(null);

  const [selectedComplexKey, setSelectedComplexKey] = useState<string>('');
  const [complexCache, setComplexCache] = useState<Record<string, string>>({});
  const [loadingComplexKey, setLoadingComplexKey] = useState<string | null>(null);
  const [activeTypes, setActiveTypes] = useState<string[]>(Object.keys(PLIP_COLORS));
  const [showAllRankCols, setShowAllRankCols] = useState(false);

  const pollAbortRef = useRef<boolean>(false);

  useEffect(() => {
    return () => {
      pollAbortRef.current = true;
    };
  }, []);

  const updateBuilder = (next: BuilderConfig) => {
    setBuilderCfg(next);
    setYamlText(buildWorkflowYaml(next, { hasRefLigand: Boolean(refLigandFile) }));
    setRawEdited(false);
    setValResult(null);
  };

  const switchPreset = (next: PresetId) => {
    setPresetMode(next);
    const cfg = createPresetBuilderConfig(next);
    setBuilderCfg(cfg);
    setYamlText(buildWorkflowYaml(cfg, { hasRefLigand: Boolean(refLigandFile) }));
    setRawEdited(false);
    setValResult(null);
    setNetworkError(null);
  };

  const handleCustomInputMode = (mode: InputMode) => {
    const next: BuilderConfig = {
      ...builderCfg,
      inputMode: mode,
      hasLigands: mode === 'docking' ? ligandFiles.length > 0 : false,
    };
    updateBuilder(next);
  };

  const handleValidate = async () => {
    setValidating(true);
    setNetworkError(null);
    try {
      const profText =
        builderCfg.metrics.interaction_similarity?.enabled && builderCfg.similaritySource === 'profile_csv'
          ? builderCfg.profileCsvText
          : undefined;
      const r = await postValidateConfig(yamlText, 'interactions', profText);
      setValResult(r);
    } catch (e) {
      setNetworkError(e instanceof Error ? e.message : 'Validation request failed.');
    } finally {
      setValidating(false);
    }
  };

  const handleRun = async () => {
    pollAbortRef.current = false;
    setRunning(true);
    setNetworkError(null);
    setJobProgress(null);

    try {
      const fd = new FormData();
      fd.append('yaml_text', yamlText);
      fd.append('keep_complexes', builderCfg.keepComplexes ? 'true' : 'false');

      if (presetMode === 'custom') {
        fd.append('mode', builderCfg.inputMode);
        if (builderCfg.inputMode === 'docking') {
          if (!receptorFile || dockingFiles.length === 0) {
            setNetworkError(
              'Upload both a receptor (.pdb/.pdbqt) and at least one docking file or .zip archive (up to 150 poses).'
            );
            setRunning(false);
            return;
          }
          fd.append('receptor_file', receptorFile);
          for (const f of dockingFiles) fd.append('docking_files', f);
          for (const f of ligandFiles) fd.append('ligand_files', f);
        } else if (builderCfg.inputMode === 'complexes') {
          if (complexFiles.length === 0) {
            setNetworkError('Upload at least one complex .pdb file or .zip archive for complexes mode.');
            setRunning(false);
            return;
          }
          for (const f of complexFiles) fd.append('complex_files', f);
        } else {
          if (!interactionsCsvFile || !summaryCsvFile) {
            setNetworkError('Upload both interactions.csv and interactions.summary.csv for interactions_csv mode.');
            setRunning(false);
            return;
          }
          fd.append('interactions_csv_file', interactionsCsvFile);
          fd.append('summary_csv_file', summaryCsvFile);
          if (coordinatesCsvFile) fd.append('coordinates_csv_file', coordinatesCsvFile);
          if (receptorFile) fd.append('receptor_file', receptorFile);
        }
        if (scoresInputFile) fd.append('scores_input_file', scoresInputFile);
      } else {
        fd.append('sample_id', presetMode);
        fd.append('mode', presetMode === 'ache_donepezil_live_plip' ? 'docking' : 'interactions_csv');
      }

      if (refPoseFile) {
        fd.append('reference_pose_file', refPoseFile);
        if (refLigandFile) fd.append('reference_ligand_file', refLigandFile);
      }
      if (profileCsvFile) {
        fd.append('profile_csv_file', profileCsvFile);
      } else if (
        builderCfg.metrics.interaction_similarity?.enabled &&
        builderCfg.similaritySource === 'profile_csv' &&
        builderCfg.profileCsvText.trim()
      ) {
        fd.append('profile_csv_text', builderCfg.profileCsvText);
      }

      const created = await createExistingDockingJob(fd);
      setJobProgress({
        job_id: created.job_id,
        status: created.status,
        poses_completed: 0,
        total_files: dockingFiles.length || complexFiles.length || 1,
        last_log: 'Job accepted by Dock2MD compute worker...',
        elapsed_sec: 0,
      });

      const deadline = Date.now() + 960_000;
      while (!pollAbortRef.current && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 2000));
        if (pollAbortRef.current) return;
        const st = await fetchJobStatus(created.job_id);
        setJobProgress(st);

        if (st.status === 'done' && st.result) {
          setResult(st.result);
          setComplexCache(st.result.complexes || {});
          const allKeys = st.result.complex_keys?.length
            ? st.result.complex_keys
            : Object.keys(st.result.complexes || {});
          const inlineKeys = Object.keys(st.result.complexes || {});
          setSelectedComplexKey(inlineKeys[0] || allKeys[0] || '');
          setRunning(false);
          return;
        }
        if (st.status === 'error') {
          setNetworkError(st.error || 'Background job failed with an internal error.');
          setRunning(false);
          return;
        }
      }
      if (!pollAbortRef.current) {
        setNetworkError('Job exceeded web polling window (16 minutes). Try fewer poses or run locally via CLI.');
      }
    } catch (e) {
      setNetworkError(e instanceof Error ? e.message : 'Workflow execution failed.');
    } finally {
      setRunning(false);
    }
  };

  const selectComplex = async (stem: string) => {
    setSelectedComplexKey(stem);
    if (!stem || complexCache[stem] || !result?.job_id) return;
    setLoadingComplexKey(stem);
    try {
      const fetched = await fetchJobComplex(result.job_id, stem);
      setComplexCache((prev) => ({ ...prev, [fetched.key]: fetched.pdb }));
    } catch (e) {
      setNetworkError(e instanceof Error ? e.message : `Could not fetch 3D complex '${stem}'.`);
    } finally {
      setLoadingComplexKey(null);
    }
  };

  const allComplexKeys = useMemo(() => {
    if (!result) return [];
    return result.complex_keys?.length ? result.complex_keys : Object.keys(complexCache);
  }, [result, complexCache]);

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

  const extraRankingCols = useMemo(() => {
    if (!result?.ranking?.length) return [];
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

  const toggleType = (key: string) => {
    setActiveTypes((prev) => (prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]));
  };

  const activePdb = selectedComplexKey ? complexCache[selectedComplexKey] || null : null;

  return (
    <div>
      <BackendStatusBar />

      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Left Workbench Rail */}
        <div className="space-y-4 lg:col-span-5">
          <div className="d2m-panel overflow-hidden">
            {/* Rail Header */}
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5"
              style={{ backgroundColor: 'var(--raised)', borderColor: 'var(--rule)' }}
            >
              <span className="text-[13px] font-semibold" style={{ color: 'var(--ink)' }}>
                Workflow configurator
              </span>
              <div
                className="inline-flex overflow-hidden rounded-[2px] border text-xs"
                style={{ borderColor: 'var(--rule-strong)' }}
              >
                <button
                  type="button"
                  onClick={() => setEditorTab('builder')}
                  className="px-2.5 py-1 font-medium transition"
                  style={
                    editorTab === 'builder'
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }
                      : { backgroundColor: 'var(--surface)', color: 'var(--ink-2)' }
                  }
                >
                  GUI Config
                </button>
                <button
                  type="button"
                  onClick={() => setEditorTab('yaml')}
                  className="border-l px-2.5 py-1 font-medium transition"
                  style={
                    editorTab === 'yaml'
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
                  YAML {rawEdited ? '· edited' : ''}
                </button>
              </div>
            </div>

            <div className="p-4">
              {/* Preset / Dataset Selector */}
              <div className="mb-3">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium" style={{ color: 'var(--ink-2)' }}>
                    Dataset source
                  </span>
                  {rawEdited && (
                    <button
                      type="button"
                      onClick={() => {
                        setYamlText(buildWorkflowYaml(builderCfg, { hasRefLigand: Boolean(refLigandFile) }));
                        setRawEdited(false);
                      }}
                      className="text-xs underline underline-offset-4"
                      style={{ color: 'var(--accent)' }}
                    >
                      Sync YAML from GUI
                    </button>
                  )}
                </div>
                <div
                  className="grid grid-cols-2 overflow-hidden rounded-[2px] border text-xs sm:grid-cols-4"
                  style={{ borderColor: 'var(--rule-strong)' }}
                >
                  {(
                    [
                      ['ache_donepezil_live_plip', 'Live PLIP'],
                      ['ache_csv_rerank', 'CSV Re-Rank'],
                      ['ache_csv_full_ranking', 'Full Ranking'],
                      ['custom', 'Upload Batch'],
                    ] as const
                  ).map(([id, label], idx) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => switchPreset(id)}
                      className={`px-2 py-1.5 font-medium transition ${idx > 0 ? 'border-l' : ''}`}
                      style={
                        presetMode === id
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
              </div>

              {/* Custom Batch Uploads */}
              {presetMode === 'custom' && (
                <div
                  className="mb-3 space-y-2.5 rounded-[2px] border p-3 text-xs"
                  style={{ borderColor: 'var(--rule)', backgroundColor: 'var(--raised)' }}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold" style={{ color: 'var(--ink)' }}>
                      Batch upload (multi-file or .zip, ≤25 MB)
                    </span>
                  </div>
                  <div
                    className="grid grid-cols-3 overflow-hidden rounded-[2px] border text-xs"
                    style={{ borderColor: 'var(--rule-strong)' }}
                  >
                    {(
                      [
                        ['docking', 'docking:'],
                        ['complexes', 'complexes:'],
                        ['interactions_csv', 'interactions_csv:'],
                      ] as const
                    ).map(([m, lbl], idx) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => handleCustomInputMode(m)}
                        className={`d2m-mono px-2 py-1 font-medium ${idx > 0 ? 'border-l' : ''}`}
                        style={
                          builderCfg.inputMode === m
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
                        {lbl}
                      </button>
                    ))}
                  </div>

                  {builderCfg.inputMode === 'docking' && (
                    <div className="space-y-2">
                      <label className="block">
                        <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                          Receptor (<code className="d2m-mono">.pdb / .pdbqt</code>)
                        </span>
                        <input
                          type="file"
                          accept=".pdb,.pdbqt"
                          onChange={(e) => setReceptorFile(e.target.files?.[0] || null)}
                          className="d2m-input w-full"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                          Docking files or <code className="d2m-mono">.zip</code> (up to 150 poses total)
                        </span>
                        <input
                          type="file"
                          multiple
                          accept=".pdbqt,.sdf,.sd,.dlg,.mol2,.zip"
                          onChange={(e) => setDockingFiles(Array.from(e.target.files || []))}
                          className="d2m-input w-full"
                        />
                        {dockingFiles.length > 0 && (
                          <span className="d2m-mono mt-1 block text-[11px]" style={{ color: 'var(--accent)' }}>
                            {dockingFiles.length} file(s): {dockingFiles.slice(0, 3).map((f) => f.name).join(', ')}
                            {dockingFiles.length > 3 ? ` +${dockingFiles.length - 3} more` : ''}
                          </span>
                        )}
                      </label>
                      <label className="block">
                        <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                          Reference ligands or <code className="d2m-mono">.zip</code> (matched by filename stem)
                        </span>
                        <input
                          type="file"
                          multiple
                          accept=".sdf,.sd,.mol,.mol2,.zip"
                          onChange={(e) => {
                            const list = Array.from(e.target.files || []);
                            setLigandFiles(list);
                            updateBuilder({ ...builderCfg, hasLigands: list.length > 0 });
                          }}
                          className="d2m-input w-full"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block" style={{ color: 'var(--ink-3)' }}>
                          Optional <code className="d2m-mono">scores_input.csv</code>
                        </span>
                        <input
                          type="file"
                          accept=".csv"
                          onChange={(e) => setScoresInputFile(e.target.files?.[0] || null)}
                          className="d2m-input w-full"
                        />
                      </label>
                    </div>
                  )}

                  {builderCfg.inputMode === 'complexes' && (
                    <label className="block">
                      <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                        Pre-built complex PDBs or <code className="d2m-mono">.zip</code> (up to 150 files)
                      </span>
                      <input
                        type="file"
                        multiple
                        accept=".pdb,.zip"
                        onChange={(e) => setComplexFiles(Array.from(e.target.files || []))}
                        className="d2m-input w-full"
                      />
                    </label>
                  )}

                  {builderCfg.inputMode === 'interactions_csv' && (
                    <div className="space-y-2">
                      <label className="block">
                        <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                          <code className="d2m-mono">interactions.csv</code> (required)
                        </span>
                        <input
                          type="file"
                          accept=".csv"
                          onChange={(e) => setInteractionsCsvFile(e.target.files?.[0] || null)}
                          className="d2m-input w-full"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                          <code className="d2m-mono">interactions.summary.csv</code> (required)
                        </span>
                        <input
                          type="file"
                          accept=".csv"
                          onChange={(e) => setSummaryCsvFile(e.target.files?.[0] || null)}
                          className="d2m-input w-full"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                          Receptor PDB (required for residue metrics/rules)
                        </span>
                        <input
                          type="file"
                          accept=".pdb,.pdbqt"
                          onChange={(e) => setReceptorFile(e.target.files?.[0] || null)}
                          className="d2m-input w-full"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1 block" style={{ color: 'var(--ink-3)' }}>
                          Optional <code className="d2m-mono">interactions.coordinates.csv</code>
                        </span>
                        <input
                          type="file"
                          accept=".csv"
                          onChange={(e) => setCoordinatesCsvFile(e.target.files?.[0] || null)}
                          className="d2m-input w-full"
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              {/* GUI Configurator vs Interactive GitHub YAML */}
              {editorTab === 'builder' ? (
                <div className="d2m-code-scroll max-h-[540px] overflow-y-auto pr-1">
                  <RankingConfigBuilder
                    config={builderCfg}
                    onChange={updateBuilder}
                    showModeInputs={presetMode === 'custom' || presetMode === 'ache_donepezil_live_plip'}
                    refPoseFile={refPoseFile}
                    onRefPoseFile={(f) => {
                      setRefPoseFile(f);
                      setYamlText(buildWorkflowYaml(builderCfg, { hasRefLigand: Boolean(refLigandFile) }));
                    }}
                    refLigandFile={refLigandFile}
                    onRefLigandFile={(f) => {
                      setRefLigandFile(f);
                      setYamlText(buildWorkflowYaml(builderCfg, { hasRefLigand: Boolean(f) }));
                    }}
                    profileCsvFile={profileCsvFile}
                    onProfileCsvFile={setProfileCsvFile}
                  />
                </div>
              ) : (
                <div>
                  <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                      Inject contract fault:
                    </span>
                    {FAULT_SNIPPETS.map((f) => (
                      <button
                        key={f.label}
                        type="button"
                        onClick={() => {
                          setPresetMode('ache_csv_rerank');
                          setYamlText(f.yaml);
                          setRawEdited(true);
                          setValResult(null);
                        }}
                        className="d2m-btn-secondary px-2 py-0.5 text-[11px]"
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <YamlCodeEditor
                    value={yamlText}
                    onChange={(next) => {
                      setYamlText(next);
                      setRawEdited(true);
                    }}
                    filename="workflow_existing_docking.yaml"
                    heightPx={410}
                    language="yaml"
                  />
                </div>
              )}

              {/* Action Bar */}
              <div
                className="mt-4 grid grid-cols-2 gap-2.5 border-t pt-3.5"
                style={{ borderColor: 'var(--rule)' }}
              >
                <button
                  type="button"
                  disabled={validating || running}
                  onClick={() => void handleValidate()}
                  className="d2m-btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs"
                >
                  {validating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Validate config
                </button>
                <button
                  type="button"
                  disabled={running || validating}
                  onClick={() => void handleRun()}
                  className="d2m-btn-primary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs"
                >
                  {running && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {builderCfg.inputMode === 'interactions_csv' && presetMode !== 'custom'
                    ? 'Run ranking'
                    : 'Run PLIP + rank'}
                </button>
              </div>
            </div>
          </div>

          {/* Inline validation readout */}
          {valResult && (
            <div
              className="d2m-panel border-l-[3px] px-3.5 py-2.5 text-xs"
              style={{
                borderLeftColor: valResult.ok ? 'var(--ok)' : 'var(--refused)',
                backgroundColor: valResult.ok ? 'var(--surface)' : 'var(--refused-wash)',
              }}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className="font-semibold"
                  style={{ color: valResult.ok ? 'var(--ok)' : 'var(--refused)' }}
                >
                  ● {valResult.ok ? 'validate-config passed' : 'validate-config refused (load-time)'}
                </span>
                <span className="d2m-mono text-[11px]" style={{ color: 'var(--ink-3)' }}>
                  {valResult.elapsed_sec} s
                </span>
              </div>
              <p className="d2m-mono mt-1 mb-0 text-[11.5px]" style={{ color: 'var(--ink-2)' }}>
                {valResult.ok ? valResult.stdout || 'OK: valid interactions config.' : valResult.error}
              </p>
            </div>
          )}

          {networkError && (
            <div
              className="d2m-panel border-l-[3px] px-3.5 py-2.5 text-xs"
              style={{
                borderLeftColor: 'var(--refused)',
                backgroundColor: 'var(--refused-wash)',
                color: 'var(--ink)',
              }}
            >
              <div className="font-semibold" style={{ color: 'var(--refused)' }}>
                Request error
              </div>
              <p className="mt-1 mb-0">{networkError}</p>
            </div>
          )}
        </div>

        {/* Right Results Workspace */}
        <div className="space-y-4 lg:col-span-7">
          {/* Calm 2px top progress line + mono counter when running */}
          {running && jobProgress && (
            <div className="d2m-panel overflow-hidden">
              <div className="h-[2px] w-full" style={{ backgroundColor: 'var(--raised)' }}>
                <div className="h-full w-2/3 animate-pulse" style={{ backgroundColor: 'var(--accent)' }} />
              </div>
              <div className="d2m-mono flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs">
                <span style={{ color: 'var(--ink)' }}>
                  ● {jobProgress.status === 'queued' ? 'Queued' : 'Running PLIP 3.0.0'}
                  {jobProgress.poses_completed > 0 ? ` · ${jobProgress.poses_completed} pose(s)` : ''} ·{' '}
                  {jobProgress.elapsed_sec.toFixed(1)} s
                </span>
                <span className="max-w-xs truncate text-[11px]" style={{ color: 'var(--ink-3)' }} title={jobProgress.last_log}>
                  {jobProgress.last_log}
                </span>
              </div>
            </div>
          )}

          {/* Active Complex Selector + PLIP Interaction Toggles */}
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
                            onClick={() => void selectComplex(k)}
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
                        onChange={(e) => void selectComplex(e.target.value)}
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
                  <span className="d2m-mono text-[11px]" style={{ color: 'var(--ink-3)' }}>
                    {activePoseCoords.length} contact(s) in 3D
                  </span>
                </div>
              )}

              {Object.keys(interactionTypeCounts).length > 0 && (
                <div className="flex flex-wrap items-center gap-2 px-3.5 py-2" style={{ borderColor: 'var(--rule)' }}>
                  <span className="font-medium" style={{ color: 'var(--ink-2)' }}>
                    PLIP layers:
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
            height={440}
            title="PLIP 3.0.0 3D Interactions (Click any ranked row to inspect)"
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
              <p className="d2m-mono mt-1.5 mb-0">{result.error}</p>
            </div>
          )}

          {/* Downloads & Provenance Strip */}
          {result?.ok && (
            <div className="d2m-panel flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
              <span className="d2m-mono font-medium" style={{ color: 'var(--ok)' }}>
                ● Completed in {result.elapsed_sec} s
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {result.job_id && result.has_zip && (
                  <a
                    href={getJobZipUrl(result.job_id)}
                    download={`dock2md_results_${result.job_id}.zip`}
                    className="d2m-btn-primary inline-flex items-center gap-1.5 px-2.5 py-1 text-xs no-underline"
                  >
                    <Archive className="h-3.5 w-3.5" /> Full bundle (.zip)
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
                {result.run_manifest && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadTextFile(
                        'run_manifest.json',
                        JSON.stringify(result.run_manifest, null, 2),
                        'application/json'
                      )
                    }
                    className="d2m-btn-secondary inline-flex items-center gap-1 px-2 py-1 text-xs"
                  >
                    <Download className="h-3 w-3" /> run_manifest.json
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
      </div>

      {/* Scientific Data Tables */}
      {result?.ok && (
        <div className="mt-6 space-y-6">
          {result.ranking.length > 0 && (
            <div className="d2m-panel overflow-hidden">
              <div
                className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 text-xs"
                style={{ backgroundColor: 'var(--raised)', borderColor: 'var(--rule)' }}
              >
                <span className="font-semibold" style={{ color: 'var(--ink)' }}>
                  Final ranking (<code className="d2m-mono">final_ranking.csv</code> · {result.ranking.length}
                  {result.ranking_total && result.ranking_total > result.ranking.length
                    ? ` of ${result.ranking_total}`
                    : ''}{' '}
                  compounds)
                </span>
                <div className="flex items-center gap-3">
                  {allComplexKeys.length > 0 && (
                    <span className="text-xs" style={{ color: 'var(--ink-3)' }}>
                      Click any row to load its 3D complex
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowAllRankCols((v) => !v)}
                    className="d2m-btn-secondary px-2 py-0.5 text-xs"
                  >
                    {showAllRankCols ? 'Compact columns' : 'Show all CSV columns'}
                  </button>
                </div>
              </div>
              <div className="d2m-code-scroll max-h-96 overflow-auto">
                <table className="w-full border-collapse text-left text-[12.5px]">
                  <thead
                    className="sticky top-0"
                    style={{ backgroundColor: 'var(--surface)', borderBottom: '1px solid var(--rule-strong)' }}
                  >
                    <tr style={{ color: 'var(--ink)' }}>
                      <th className="num px-3 py-2 font-semibold">Rank</th>
                      <th className="px-3 py-2 font-semibold">Compound</th>
                      <th className="num px-3 py-2 font-semibold">Pose</th>
                      <th className="num px-3 py-2 font-semibold">Score (kcal/mol)</th>
                      <th className="px-3 py-2 font-semibold">Status</th>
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
                          onClick={() => hasComplex && void selectComplex(candStem)}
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
                                    void selectComplex(candStem);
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
            </div>
          )}

          {/* Detailed PLIP Interactions Table */}
          <div className="d2m-panel overflow-hidden">
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 text-xs"
              style={{ backgroundColor: 'var(--raised)', borderColor: 'var(--rule)' }}
            >
              <span className="font-semibold" style={{ color: 'var(--ink)' }}>
                PLIP 3.0.0 contacts (<code className="d2m-mono">interactions.csv</code> · {result.interactions.length}
                {result.interactions_total && result.interactions_total > result.interactions.length
                  ? ` of ${result.interactions_total}`
                  : ''}{' '}
                rows)
              </span>
              {result.interactions.length > 200 && (
                <span style={{ color: 'var(--ink-3)' }}>
                  Showing first 200 rows — download the .zip bundle for complete CSVs
                </span>
              )}
            </div>
            <div className="d2m-code-scroll max-h-80 overflow-auto">
              <table className="w-full border-collapse text-left text-[12.5px]">
                <thead
                  className="sticky top-0"
                  style={{ backgroundColor: 'var(--surface)', borderBottom: '1px solid var(--rule-strong)' }}
                >
                  <tr style={{ color: 'var(--ink)' }}>
                    <th className="px-3 py-2 font-semibold">Compound</th>
                    <th className="num px-3 py-2 font-semibold">Pose</th>
                    <th className="px-3 py-2 font-semibold">Residue</th>
                    <th className="px-3 py-2 font-semibold">Interaction</th>
                    <th className="num px-3 py-2 font-semibold">Dist (Å)</th>
                    <th className="num px-3 py-2 font-semibold">Angle (°)</th>
                    <th className="px-3 py-2 font-semibold">Chemistry basis</th>
                  </tr>
                </thead>
                <tbody>
                  {result.interactions.slice(0, 200).map((row, idx) => {
                    const meta = PLIP_COLORS[(row.interaction_type || '').toLowerCase()];
                    return (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--rule)' }}>
                        <td className="d2m-mono px-3 py-1.5" style={{ color: 'var(--ink)' }}>
                          {row.identifier}
                        </td>
                        <td className="num px-3 py-1.5" style={{ color: 'var(--ink-2)' }}>
                          {row.pose}
                        </td>
                        <td className="d2m-mono px-3 py-1.5 font-semibold" style={{ color: 'var(--ink)' }}>
                          {row.protein_chain}:{row.protein_resname}
                          {row.protein_resnum}
                        </td>
                        <td className="px-3 py-1.5">
                          <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--ink)' }}>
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
          </div>
        </div>
      )}
    </div>
  );
}
