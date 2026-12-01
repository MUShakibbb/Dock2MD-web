import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  CheckCircle2,
  Code2,
  Download,
  Eye,
  FileCode2,
  FolderArchive,
  Loader2,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Upload,
} from 'lucide-react';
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
    label: 'Fault: Mistyped Residue (A:ALA295)',
    yaml: FAULT_BASE_YAML.replace('residue: A:PHE295', 'residue: A:ALA295'),
  },
  {
    label: 'Fault: Unedited A:*** Placeholder',
    yaml: FAULT_BASE_YAML.replace('- A:TYR341', '- A:***'),
  },
  {
    label: 'Fault: Typo Key (stratgey)',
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
  if (!Number.isNaN(n) && val.includes('.') && val.length > 7) {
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

  // Batch / Custom file uploads
  const [receptorFile, setReceptorFile] = useState<File | null>(null);
  const [dockingFiles, setDockingFiles] = useState<File[]>([]);
  const [ligandFiles, setLigandFiles] = useState<File[]>([]);
  const [complexFiles, setComplexFiles] = useState<File[]>([]);
  const [interactionsCsvFile, setInteractionsCsvFile] = useState<File | null>(null);
  const [summaryCsvFile, setSummaryCsvFile] = useState<File | null>(null);
  const [coordinatesCsvFile, setCoordinatesCsvFile] = useState<File | null>(null);
  const [scoresInputFile, setScoresInputFile] = useState<File | null>(null);

  // Interaction similarity reference files
  const [refPoseFile, setRefPoseFile] = useState<File | null>(null);
  const [refLigandFile, setRefLigandFile] = useState<File | null>(null);
  const [profileCsvFile, setProfileCsvFile] = useState<File | null>(null);

  // Validation & execution state
  const [validating, setValidating] = useState(false);
  const [valResult, setValResult] = useState<ValidateConfigResponse | null>(null);

  const [running, setRunning] = useState(false);
  const [jobProgress, setJobProgress] = useState<JobStatusResponse | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [result, setResult] = useState<ExistingDockingResponse | null>(null);

  // 3D pose & on-demand complex cache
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

      // Attach interaction_similarity reference materials when enabled (or provided)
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

      // Submit async background job (supports up to 150 poses cleanly past Render's 100s HTTP proxy limit)
      const created = await createExistingDockingJob(fd);
      setJobProgress({
        job_id: created.job_id,
        status: created.status,
        poses_completed: 0,
        total_files: dockingFiles.length || complexFiles.length || 1,
        last_log: 'Job accepted by Dock2MD compute worker...',
        elapsed_sec: 0,
      });

      // Poll until done/error (up to 16 minutes)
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

  // Lazy-fetch any complex PDB on demand when user clicks a ranked compound/pose beyond the top 3 inlined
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

  // Match active compound + pose coordinates accurately for 3Dmol.js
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

  // Dynamic extra metric columns from final_ranking.csv (hide bulky JSON detail blobs by default)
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

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Studio Column */}
        <div className="space-y-4 lg:col-span-5">
          <div className="d2m-card p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <FileCode2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <span>Existing-Docking & Ranking Studio</span>
              </div>
              <span className="rounded-full bg-teal-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-teal-700 dark:text-teal-300">
                ≤150 poses · async
              </span>
            </div>

            {/* 4 Preset / Mode Tabs */}
            <div className="mb-3 grid grid-cols-2 gap-1.5 text-[11px] sm:grid-cols-4">
              {(
                [
                  ['ache_donepezil_live_plip', 'Live PLIP'],
                  ['ache_csv_rerank', 'CSV Re-Rank'],
                  ['ache_csv_full_ranking', 'Full Ranking'],
                  ['custom', 'Upload Batch'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => switchPreset(id)}
                  className={`rounded-lg border px-2 py-1.5 font-semibold transition ${
                    presetMode === id
                      ? 'border-teal-500 bg-teal-600 text-white'
                      : 'border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Custom Batch Upload Box (supports multi-file + .zip up to 25 MB / 150 poses) */}
            {presetMode === 'custom' && (
              <div className="mb-3 space-y-2.5 rounded-xl border border-teal-500/35 bg-teal-500/5 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-semibold text-teal-800 dark:text-teal-200">
                    <FolderArchive className="h-3.5 w-3.5" /> Input Source Mode
                  </span>
                  <span className="text-[10px] opacity-75">Multi-file or .zip (max 25 MB)</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                  {(
                    [
                      ['docking', 'docking:'],
                      ['complexes', 'complexes:'],
                      ['interactions_csv', 'interactions_csv:'],
                    ] as const
                  ).map(([m, lbl]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleCustomInputMode(m)}
                      className={`rounded-lg border px-2 py-1 font-mono font-semibold transition ${
                        builderCfg.inputMode === m
                          ? 'border-teal-500 bg-teal-600 text-white'
                          : 'border-slate-300 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                {builderCfg.inputMode === 'docking' && (
                  <div className="space-y-2">
                    <label className="block">
                      <span className="mb-0.5 flex items-center gap-1 font-medium">
                        <Upload className="h-3.5 w-3.5 text-teal-600" /> Receptor (<code>.pdb</code> / <code>.pdbqt</code>)
                      </span>
                      <input
                        type="file"
                        accept=".pdb,.pdbqt"
                        onChange={(e) => setReceptorFile(e.target.files?.[0] || null)}
                        className="w-full text-[11px]"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-0.5 flex items-center gap-1 font-medium">
                        <Archive className="h-3.5 w-3.5 text-teal-600" /> Docking Files or <code>.zip</code> Batch (up to 150 poses total)
                      </span>
                      <input
                        type="file"
                        multiple
                        accept=".pdbqt,.sdf,.sd,.dlg,.mol2,.zip"
                        onChange={(e) => setDockingFiles(Array.from(e.target.files || []))}
                        className="w-full text-[11px]"
                      />
                      {dockingFiles.length > 0 && (
                        <span className="text-[10px] text-teal-700 dark:text-teal-300">
                          Selected {dockingFiles.length} file(s): {dockingFiles.slice(0, 3).map((f) => f.name).join(', ')}
                          {dockingFiles.length > 3 ? ` +${dockingFiles.length - 3} more` : ''}
                        </span>
                      )}
                    </label>
                    <label className="block">
                      <span className="mb-0.5 flex items-center gap-1 font-medium">
                        <Upload className="h-3.5 w-3.5 text-teal-600" /> Reference Ligands or <code>.zip</code> (recommended, matched by stem)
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
                        className="w-full text-[11px]"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-0.5 block font-medium opacity-80">
                        Optional <code>scores_input.csv</code> (precomputed score manifest)
                      </span>
                      <input
                        type="file"
                        accept=".csv"
                        onChange={(e) => setScoresInputFile(e.target.files?.[0] || null)}
                        className="w-full text-[11px]"
                      />
                    </label>
                  </div>
                )}

                {builderCfg.inputMode === 'complexes' && (
                  <label className="block">
                    <span className="mb-0.5 flex items-center gap-1 font-medium">
                      <Archive className="h-3.5 w-3.5 text-teal-600" /> Pre-Built Complex PDBs or <code>.zip</code> (up to 150 files)
                    </span>
                    <input
                      type="file"
                      multiple
                      accept=".pdb,.zip"
                      onChange={(e) => setComplexFiles(Array.from(e.target.files || []))}
                      className="w-full text-[11px]"
                    />
                  </label>
                )}

                {builderCfg.inputMode === 'interactions_csv' && (
                  <div className="space-y-2">
                    <label className="block">
                      <span className="mb-0.5 block font-medium"><code>interactions.csv</code> (required)</span>
                      <input
                        type="file"
                        accept=".csv"
                        onChange={(e) => setInteractionsCsvFile(e.target.files?.[0] || null)}
                        className="w-full text-[11px]"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-0.5 block font-medium"><code>interactions.summary.csv</code> (required)</span>
                      <input
                        type="file"
                        accept=".csv"
                        onChange={(e) => setSummaryCsvFile(e.target.files?.[0] || null)}
                        className="w-full text-[11px]"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-0.5 block font-medium opacity-80">Receptor PDB (required for residue metrics/rules)</span>
                      <input
                        type="file"
                        accept=".pdb,.pdbqt"
                        onChange={(e) => setReceptorFile(e.target.files?.[0] || null)}
                        className="w-full text-[11px]"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-0.5 block font-medium opacity-80">Optional <code>interactions.coordinates.csv</code></span>
                      <input
                        type="file"
                        accept=".csv"
                        onChange={(e) => setCoordinatesCsvFile(e.target.files?.[0] || null)}
                        className="w-full text-[11px]"
                      />
                    </label>
                  </div>
                )}
              </div>
            )}

            {/* Studio View Toggle: GUI Configurator (Primary) vs Interactive GitHub YAML */}
            <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-700/70">
              <div className="flex gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setEditorTab('builder')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition ${
                    editorTab === 'builder'
                      ? 'bg-teal-600 text-white'
                      : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Sliders className="h-3 w-3" /> GUI Config
                </button>
                <button
                  type="button"
                  onClick={() => setEditorTab('yaml')}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold transition ${
                    editorTab === 'yaml'
                      ? 'bg-teal-600 text-white'
                      : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Code2 className="h-3 w-3" /> View / Edit YAML {rawEdited ? '(edited)' : ''}
                </button>
              </div>
              {rawEdited && (
                <button
                  type="button"
                  onClick={() => {
                    setYamlText(buildWorkflowYaml(builderCfg, { hasRefLigand: Boolean(refLigandFile) }));
                    setRawEdited(false);
                  }}
                  className="text-[10px] font-medium text-teal-600 hover:underline dark:text-teal-400"
                >
                  Sync from GUI
                </button>
              )}
            </div>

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
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    Test Fail-Loud Configs:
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
                      className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-800 hover:bg-amber-500/20 dark:text-amber-200"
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

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={validating || running}
                onClick={() => void handleValidate()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-teal-600 px-3 py-2.5 text-xs font-semibold text-teal-700 hover:bg-teal-500/10 disabled:opacity-60 dark:text-teal-300"
              >
                {validating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                Validate Config
              </button>
              <button
                type="button"
                disabled={running || validating}
                onClick={() => void handleRun()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-teal-700 disabled:opacity-60"
              >
                {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                {builderCfg.inputMode === 'interactions_csv' && presetMode !== 'custom'
                  ? 'Run Instant Ranking'
                  : 'Run Async PLIP + Rank'}
              </button>
            </div>
          </div>

          {/* Live Async Job Progress Banner */}
          {running && jobProgress && (
            <div className="rounded-xl border border-teal-500/40 bg-teal-500/10 p-3.5 text-xs text-teal-950 dark:text-teal-100">
              <div className="flex items-center justify-between gap-2 font-bold">
                <span className="flex items-center gap-1.5">
                  <Activity className="h-4 w-4 animate-pulse text-teal-600 dark:text-teal-400" />
                  {jobProgress.status === 'queued' ? 'Queued on Worker...' : 'Running Live PLIP 3.0.0 + Ranking'}
                </span>
                <span className="font-mono text-[11px]">
                  {jobProgress.poses_completed > 0 ? `${jobProgress.poses_completed} pose(s) · ` : ''}
                  {jobProgress.elapsed_sec.toFixed(1)}s
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-teal-900/20 dark:bg-teal-200/20">
                <div className="h-full w-2/3 animate-pulse rounded-full bg-teal-500" />
              </div>
              <p className="mt-1.5 truncate font-mono text-[10.5px] opacity-85" title={jobProgress.last_log}>
                {jobProgress.last_log}
              </p>
            </div>
          )}

          {/* Validate-Config Diagnostic Banner */}
          {valResult && (
            <div
              className={`rounded-xl border p-3.5 text-xs ${
                valResult.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100'
                  : 'border-amber-500/50 bg-amber-500/10 text-amber-950 dark:text-amber-100'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-bold">
                <span className="flex items-center gap-1.5">
                  {valResult.ok ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 text-amber-600" />
                  )}
                  {valResult.ok ? 'validate-config: Valid Contract' : 'validate-config: Refused at Load Time'}
                </span>
                <span className="font-mono text-[10px] opacity-75">{valResult.elapsed_sec}s</span>
              </div>
              <p className="mt-1.5 font-mono text-[11px] leading-relaxed">
                {valResult.ok ? valResult.stdout || 'OK: valid existing-docking config.' : valResult.error}
              </p>
            </div>
          )}

          {networkError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-900 dark:text-rose-200">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4" /> Request Error
              </div>
              <p className="mt-1">{networkError}</p>
            </div>
          )}
        </div>

        {/* Right 3D PLIP Viewer + Layer Controls + Artifacts */}
        <div className="space-y-4 lg:col-span-7">
          {allComplexKeys.length > 0 && (
            <div className="d2m-card flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Active 3D Complex ({allComplexKeys.length}):
                </span>
                {allComplexKeys.length <= 6 ? (
                  allComplexKeys.map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => void selectComplex(k)}
                      className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                        selectedComplexKey === k
                          ? 'bg-teal-600 text-white'
                          : 'border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {loadingComplexKey === k ? 'Loading…' : k.replace(/_complex$/, '')}
                    </button>
                  ))
                ) : (
                  <select
                    value={selectedComplexKey}
                    onChange={(e) => void selectComplex(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                  >
                    {allComplexKeys.map((k) => (
                      <option key={k} value={k}>
                        {k.replace(/_complex$/, '')}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <span className="flex items-center gap-1.5 text-[11px] text-slate-500">
                {loadingComplexKey && <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />}
                {activePoseCoords.length} PLIP contact(s) in 3D
              </span>
            </div>
          )}

          {/* PLIP Interaction Type Toggle Legend */}
          {Object.keys(interactionTypeCounts).length > 0 && (
            <div className="d2m-card flex flex-wrap items-center gap-2 p-3 text-[11px]">
              <span className="flex items-center gap-1 font-semibold">
                <Sparkles className="h-3.5 w-3.5 text-teal-600" /> PLIP Layers:
              </span>
              {Object.entries(interactionTypeCounts).map(([itype, count]) => {
                const meta = PLIP_COLORS[itype] || { label: itype, color: '#38bdf8', hex: '#38bdf8' };
                const active = activeTypes.includes(itype);
                return (
                  <button
                    key={itype}
                    type="button"
                    onClick={() => toggleType(itype)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-medium transition ${
                      active
                        ? 'border-slate-400/50 bg-slate-900 text-white dark:bg-slate-800'
                        : 'border-slate-300 opacity-45 dark:border-slate-700'
                    }`}
                  >
                    <span
                      className="inline-block h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: meta.hex }}
                    />
                    {meta.label} ({count})
                  </button>
                );
              })}
            </div>
          )}

          <Viewer3D
            mode="plip"
            pdbData={activePdb}
            coordinates={activePoseCoords}
            activeInteractionTypes={activeTypes}
            height={440}
            title="Live PLIP 3.0.0 3D Interactions (Click Any Ranked Row to Inspect)"
          />

          {result && !result.ok && (
            <div className="rounded-xl border border-amber-500/50 bg-amber-500/10 p-4 text-xs text-amber-950 dark:text-amber-100">
              <div className="flex items-center gap-2 text-sm font-bold">
                <ShieldAlert className="h-4 w-4 text-amber-600" />
                <span>Workflow Refused (Exit {result.returncode})</span>
              </div>
              <p className="mt-1.5 font-mono">{result.error}</p>
            </div>
          )}

          {/* Downloads & Full ZIP Bundle Bar */}
          {result?.ok && (
            <div className="d2m-card flex flex-wrap items-center gap-2 p-3 text-xs">
              <span className="font-semibold text-teal-700 dark:text-teal-300">
                Completed in {result.elapsed_sec}s:
              </span>
              {result.job_id && result.has_zip && (
                <a
                  href={getJobZipUrl(result.job_id)}
                  download={`dock2md_results_${result.job_id}.zip`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1 font-semibold text-white no-underline hover:bg-teal-700"
                >
                  <Archive className="h-3.5 w-3.5" /> Download Full Bundle (.zip)
                </a>
              )}
              {result.ranking.length > 0 && (
                <button
                  type="button"
                  onClick={() => downloadTextFile('final_ranking.csv', rowsToCsv(result.ranking), 'text/csv')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <Download className="h-3 w-3" /> final_ranking.csv
                </button>
              )}
              {result.sanitized_yaml && (
                <button
                  type="button"
                  onClick={() => downloadTextFile('workflow_existing_docking.yaml', result.sanitized_yaml || '')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <Download className="h-3 w-3" /> workflow.yaml
                </button>
              )}
              {result.provenance_md && (
                <button
                  type="button"
                  onClick={() => downloadTextFile('PROVENANCE.md', result.provenance_md || '')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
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
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <Download className="h-3 w-3" /> run_manifest.json
                </button>
              )}
              {selectedComplexKey && activePdb && (
                <button
                  type="button"
                  onClick={() => downloadTextFile(`${selectedComplexKey}.pdb`, activePdb)}
                  className="inline-flex items-center gap-1 rounded-lg border border-teal-500/40 px-2.5 py-1 font-medium text-teal-700 hover:bg-teal-500/10 dark:text-teal-300"
                >
                  <Download className="h-3 w-3" /> Active PDB
                </button>
              )}
            </div>
          )}

          <CliCommandBox command={result?.cli_command} stdout={result?.stdout} stderr={result?.stderr} />
        </div>
      </div>

      {/* Bottom Data Tables: Full Multi-Metric Ranking + Detailed PLIP Contacts */}
      {result?.ok && (
        <div className="mt-6 space-y-6">
          {/* Full Dynamic Ranking Table */}
          {result.ranking.length > 0 && (
            <div className="d2m-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-2.5 text-xs font-bold dark:border-slate-700/60">
                <span>
                  Final Ranking (<code>final_ranking.csv</code> · {result.ranking.length}
                  {result.ranking_total && result.ranking_total > result.ranking.length
                    ? ` of ${result.ranking_total}`
                    : ''}{' '}
                  compounds)
                </span>
                <div className="flex items-center gap-3">
                  {allComplexKeys.length > 0 && (
                    <span className="font-normal text-[11px] text-slate-500">
                      Click any row with a 3D badge to load its complex + PLIP contacts
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowAllRankCols((v) => !v)}
                    className="rounded-md border border-slate-300 px-2 py-0.5 text-[10.5px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {showAllRankCols ? 'Compact Columns' : 'Show All CSV Columns'}
                  </button>
                </div>
              </div>
              <div className="d2m-code-scroll max-h-96 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-100 text-[11px] dark:bg-slate-800">
                    <tr>
                      <th className="px-3 py-2">Rank</th>
                      <th className="px-3 py-2">Compound</th>
                      <th className="px-3 py-2">Pose</th>
                      <th className="px-3 py-2">Score</th>
                      <th className="px-3 py-2">Eligible</th>
                      {extraRankingCols.map((c) => (
                        <th key={c} className="whitespace-nowrap px-3 py-2" title={c}>
                          {prettyColLabel(c)}
                        </th>
                      ))}
                      {allComplexKeys.length > 0 && <th className="px-3 py-2 text-right">3D</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800">
                    {result.ranking.map((r, i) => {
                      const candStem = `${r.compound_id}_pose${r.representative_pose}_complex`;
                      const hasComplex = allComplexKeys.includes(candStem);
                      const isSelected = selectedComplexKey === candStem;
                      return (
                        <tr
                          key={`${r.compound_id}-${i}`}
                          onClick={() => hasComplex && void selectComplex(candStem)}
                          className={`${hasComplex ? 'cursor-pointer hover:bg-teal-500/5' : ''} ${
                            isSelected ? 'bg-teal-500/10' : ''
                          }`}
                        >
                          <td className="px-3 py-2 font-mono font-bold">{r.final_rank || '—'}</td>
                          <td className="px-3 py-2 font-mono font-medium">{r.compound_id}</td>
                          <td className="px-3 py-2 font-mono">{r.representative_pose}</td>
                          <td className="px-3 py-2 font-mono">{fmtCell(r.docking_score)}</td>
                          <td className="px-3 py-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                r.interaction_eligibility_pass === 'true'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              }`}
                              title={r.interaction_eligibility_failure_reason || ''}
                            >
                              {r.interaction_eligibility_pass === 'true' ? 'Pass' : 'Filtered'}
                            </span>
                          </td>
                          {extraRankingCols.map((c) => (
                            <td key={c} className="whitespace-nowrap px-3 py-2 font-mono text-[11px]">
                              {fmtCell(r[c])}
                            </td>
                          ))}
                          {allComplexKeys.length > 0 && (
                            <td className="px-3 py-2 text-right">
                              {hasComplex ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void selectComplex(candStem);
                                  }}
                                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                                    isSelected
                                      ? 'bg-teal-600 text-white'
                                      : 'border border-teal-500/40 text-teal-700 hover:bg-teal-500/10 dark:text-teal-300'
                                  }`}
                                >
                                  <Eye className="h-3 w-3" /> {isSelected ? 'Viewing' : 'View'}
                                </button>
                              ) : (
                                <span className="text-[10px] opacity-40">—</span>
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
          <div className="d2m-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-2.5 text-xs font-bold dark:border-slate-700/60">
              <span>
                Detected PLIP 3.0.0 Interactions (<code>interactions.csv</code> · {result.interactions.length}
                {result.interactions_total && result.interactions_total > result.interactions.length
                  ? ` shown of ${result.interactions_total} total`
                  : ''}{' '}
                contacts)
              </span>
              {result.interactions.length > 200 && (
                <span className="font-normal text-[11px] text-slate-500">
                  Showing first 200 rows in browser — download the .zip bundle for complete CSVs
                </span>
              )}
            </div>
            <div className="d2m-code-scroll max-h-80 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-100 text-[11px] dark:bg-slate-800">
                  <tr>
                    <th className="px-3 py-2">Compound</th>
                    <th className="px-3 py-2">Pose</th>
                    <th className="px-3 py-2">Residue</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">Dist (Å)</th>
                    <th className="px-3 py-2">Angle (°)</th>
                    <th className="px-3 py-2">Chemistry Basis</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800">
                  {result.interactions.slice(0, 200).map((row, idx) => {
                    const meta = PLIP_COLORS[(row.interaction_type || '').toLowerCase()];
                    return (
                      <tr key={idx}>
                        <td className="px-3 py-1.5 font-mono">{row.identifier}</td>
                        <td className="px-3 py-1.5 font-mono">{row.pose}</td>
                        <td className="px-3 py-1.5 font-mono font-semibold">
                          {row.protein_chain}:{row.protein_resname}
                          {row.protein_resnum}
                        </td>
                        <td className="px-3 py-1.5">
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <span
                              className="inline-block h-2 w-2 rounded-full"
                              style={{ backgroundColor: meta?.hex || '#64748b' }}
                            />
                            {meta?.label || row.interaction_type}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 font-mono">{row.distance}</td>
                        <td className="px-3 py-1.5 font-mono">{row.angle || '—'}</td>
                        <td className="px-3 py-1.5 font-mono text-[10px] opacity-75">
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
