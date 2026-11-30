import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCode2,
  Loader2,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import BackendStatusBar from './BackendStatusBar';
import CliCommandBox from './CliCommandBox';
import Viewer3D, { PLIP_COLORS } from './Viewer3D';
import { downloadTextFile, postExistingDocking, postValidateConfig } from '../lib/api';
import type { ExistingDockingResponse, ValidateConfigResponse } from '../lib/types';

const DEFAULT_LIVE_PLIP_YAML = `docking:
  enabled: true
  receptor: receptor.pdb
  path: docking/
  ligand_dir: ligands/

engine: vina
pose: 1-3

complex_generation:
  include_hetatm: false
  validate: true

binding_requirements:
  enabled: false
  mode: filter
  essential_residues:
    - residue: A:TRP86
      interaction: pi_stacking

ranking:
  enabled: true
  strategy: weighted_rank_sum
  primary_metric: docking_score
  metrics:
    docking_score:
      weight: 0.60
    hydrogen_bonds:
      weight: 0.40

output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
  keep_complexes: output/complexes
  run_manifest: output/run_manifest.json
`;

const DEFAULT_CSV_RERANK_YAML = `receptor: receptor.pdb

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
  run_manifest: output/run_manifest.json
`;

const FAULT_SNIPPETS = [
  {
    label: 'Fault: Mistyped Residue (A:ALA295)',
    yaml: DEFAULT_CSV_RERANK_YAML.replace('residue: A:PHE295', 'residue: A:ALA295'),
  },
  {
    label: 'Fault: Unedited A:*** Placeholder',
    yaml: DEFAULT_CSV_RERANK_YAML.replace('- A:TYR341', '- A:***'),
  },
  {
    label: 'Fault: Typo Key (stratgey)',
    yaml: DEFAULT_CSV_RERANK_YAML.replace('strategy: weighted_rank_sum', 'stratgey: weighted_rank_sum'),
  },
];

export default function ExistingDockingPlayground() {
  const [presetMode, setPresetMode] = useState<'ache_donepezil_live_plip' | 'ache_csv_rerank' | 'custom'>(
    'ache_donepezil_live_plip'
  );
  const [yamlText, setYamlText] = useState<string>(DEFAULT_LIVE_PLIP_YAML);

  // Custom uploads
  const [receptorFile, setReceptorFile] = useState<File | null>(null);
  const [dockingFile, setDockingFile] = useState<File | null>(null);
  const [refFile, setRefFile] = useState<File | null>(null);

  const [validating, setValidating] = useState(false);
  const [valResult, setValResult] = useState<ValidateConfigResponse | null>(null);

  const [running, setRunning] = useState(false);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [result, setResult] = useState<ExistingDockingResponse | null>(null);

  // 3D pose & PLIP layer toggles
  const [selectedComplexKey, setSelectedComplexKey] = useState<string>('');
  const [activeTypes, setActiveTypes] = useState<string[]>(Object.keys(PLIP_COLORS));

  const switchPreset = (next: 'ache_donepezil_live_plip' | 'ache_csv_rerank' | 'custom') => {
    setPresetMode(next);
    setValResult(null);
    if (next === 'ache_donepezil_live_plip' || next === 'custom') {
      setYamlText(DEFAULT_LIVE_PLIP_YAML);
    } else {
      setYamlText(DEFAULT_CSV_RERANK_YAML);
    }
  };

  const handleValidate = async () => {
    setValidating(true);
    setNetworkError(null);
    try {
      const r = await postValidateConfig(yamlText, 'interactions');
      setValResult(r);
    } catch (e) {
      setNetworkError(e instanceof Error ? e.message : 'Validation request failed.');
    } finally {
      setValidating(false);
    }
  };

  const handleRun = async () => {
    setRunning(true);
    setNetworkError(null);
    try {
      const fd = new FormData();
      fd.append('yaml_text', yamlText);
      if (presetMode === 'custom') {
        if (!receptorFile || !dockingFile) {
          setNetworkError('Upload both receptor (.pdb) and docking (.pdbqt/.sdf) files for custom live PLIP.');
          setRunning(false);
          return;
        }
        fd.append('mode', 'docking');
        fd.append('receptor_file', receptorFile);
        fd.append('docking_file', dockingFile);
        if (refFile) fd.append('reference_file', refFile);
      } else {
        fd.append('sample_id', presetMode);
        fd.append('mode', presetMode === 'ache_donepezil_live_plip' ? 'docking' : 'interactions_csv');
      }

      const res = await postExistingDocking(fd);
      setResult(res);
      const keys = Object.keys(res.complexes || {});
      setSelectedComplexKey(keys[0] || '');
    } catch (e) {
      setNetworkError(e instanceof Error ? e.message : 'Workflow execution failed.');
    } finally {
      setRunning(false);
    }
  };

  // Match active pose coordinates for 3Dmol.js
  const activePoseCoords = useMemo(() => {
    if (!result || !result.coordinates.length) return [];
    if (!selectedComplexKey) return result.coordinates;
    const poseMatch = selectedComplexKey.match(/_pose(\d+)_complex$/i);
    if (!poseMatch) return result.coordinates;
    const poseNum = poseMatch[1];
    return result.coordinates.filter((c) => String(c.pose) === poseNum);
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

  const complexKeys = Object.keys(result?.complexes || {});

  return (
    <div>
      <BackendStatusBar />

      {/* Top Mode & YAML Studio */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <div className="d2m-card p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <FileCode2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              <span>workflow_existing_docking.yaml Studio</span>
            </div>

            {/* Preset Tabs */}
            <div className="mb-3 grid grid-cols-3 gap-1.5 text-[11px]">
              <button
                type="button"
                onClick={() => switchPreset('ache_donepezil_live_plip')}
                className={`rounded-lg border px-2 py-2 font-semibold transition ${
                  presetMode === 'ache_donepezil_live_plip'
                    ? 'border-teal-500 bg-teal-600 text-white'
                    : 'border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                Live PLIP (3 Poses)
              </button>
              <button
                type="button"
                onClick={() => switchPreset('ache_csv_rerank')}
                className={`rounded-lg border px-2 py-2 font-semibold transition ${
                  presetMode === 'ache_csv_rerank'
                    ? 'border-teal-500 bg-teal-600 text-white'
                    : 'border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                CSV Re-Rank
              </button>
              <button
                type="button"
                onClick={() => switchPreset('custom')}
                className={`rounded-lg border px-2 py-2 font-semibold transition ${
                  presetMode === 'custom'
                    ? 'border-teal-500 bg-teal-600 text-white'
                    : 'border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                Upload Own
              </button>
            </div>

            {presetMode === 'custom' && (
              <div className="mb-3 space-y-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-700">
                <label className="block">
                  <span className="mb-1 flex items-center gap-1 font-medium">
                    <Upload className="h-3.5 w-3.5 text-teal-600" /> Receptor (.pdb, max 4 MB)
                  </span>
                  <input
                    type="file"
                    accept=".pdb,.pdbqt"
                    onChange={(e) => setReceptorFile(e.target.files?.[0] || null)}
                    className="w-full text-[11px]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 flex items-center gap-1 font-medium">
                    <Upload className="h-3.5 w-3.5 text-teal-600" /> Docking Output (.pdbqt / .sdf, poses capped at 10)
                  </span>
                  <input
                    type="file"
                    accept=".pdbqt,.sdf,.sd,.dlg"
                    onChange={(e) => setDockingFile(e.target.files?.[0] || null)}
                    className="w-full text-[11px]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 flex items-center gap-1 font-medium">
                    <Upload className="h-3.5 w-3.5 text-teal-600" /> Reference Ligand (.sdf, optional but recommended)
                  </span>
                  <input
                    type="file"
                    accept=".sdf,.sd,.mol2"
                    onChange={(e) => setRefFile(e.target.files?.[0] || null)}
                    className="w-full text-[11px]"
                  />
                </label>
              </div>
            )}

            {/* Quick contract-fault injector chips */}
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
                    setValResult(null);
                  }}
                  className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-800 hover:bg-amber-500/20 dark:text-amber-200"
                >
                  {f.label}
                </button>
              ))}
            </div>

            <textarea
              value={yamlText}
              onChange={(e) => setYamlText(e.target.value)}
              rows={17}
              spellCheck={false}
              className="d2m-code-scroll w-full rounded-xl border border-slate-300 bg-slate-950 p-3 font-mono text-[11.5px] leading-relaxed text-slate-100 focus:border-teal-500 focus:outline-none dark:border-slate-700"
            />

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
                {presetMode === 'ache_csv_rerank' ? 'Run Re-Ranking' : 'Run Live PLIP + Rank'}
              </button>
            </div>
          </div>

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

        {/* Right 3D PLIP Viewer + Layer Controls */}
        <div className="space-y-4 lg:col-span-7">
          {complexKeys.length > 0 && (
            <div className="d2m-card flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-slate-600 dark:text-slate-300">Active 3D Pose:</span>
                {complexKeys.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSelectedComplexKey(k)}
                    className={`rounded-lg px-2.5 py-1 font-mono text-[11px] font-medium transition ${
                      selectedComplexKey === k
                        ? 'bg-teal-600 text-white'
                        : 'border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {k.replace(/_complex$/, '')}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-slate-500">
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
            pdbData={selectedComplexKey ? result?.complexes?.[selectedComplexKey] : null}
            coordinates={activePoseCoords}
            activeInteractionTypes={activeTypes}
            height={440}
            title="Live PLIP 3.0.0 3D Interactions (Dashed Contact Cylinders)"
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

          {/* Downloads & Provenance Bar */}
          {result?.ok && (
            <div className="d2m-card flex flex-wrap items-center gap-2 p-3 text-xs">
              <span className="font-semibold text-teal-700 dark:text-teal-300">
                Completed in {result.elapsed_sec}s · Download Artifacts:
              </span>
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
              {selectedComplexKey && result.complexes[selectedComplexKey] && (
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(`${selectedComplexKey}.pdb`, result.complexes[selectedComplexKey])
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 font-medium text-white hover:bg-teal-700"
                >
                  <Download className="h-3 w-3" /> Active Complex PDB
                </button>
              )}
            </div>
          )}

          <CliCommandBox command={result?.cli_command} stdout={result?.stdout} stderr={result?.stderr} />
        </div>
      </div>

      {/* Bottom Data Tables: Final Ranking + Detailed PLIP Contacts */}
      {result?.ok && (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Ranking Table */}
          <div className="d2m-card overflow-hidden lg:col-span-5">
            <div className="border-b border-slate-200/80 px-4 py-2.5 text-xs font-bold dark:border-slate-700/60">
              Final Ranking (<code>final_ranking.csv</code> · {result.ranking.length} compounds)
            </div>
            <div className="d2m-code-scroll overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100/80 text-[11px] dark:bg-slate-800/60">
                  <tr>
                    <th className="px-3 py-2">Rank</th>
                    <th className="px-3 py-2">Compound</th>
                    <th className="px-3 py-2">Pose</th>
                    <th className="px-3 py-2">Score</th>
                    <th className="px-3 py-2">Eligible</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800">
                  {result.ranking.map((r, i) => (
                    <tr key={`${r.compound_id}-${i}`}>
                      <td className="px-3 py-2 font-mono font-bold">{r.final_rank || '—'}</td>
                      <td className="px-3 py-2 font-mono">{r.compound_id}</td>
                      <td className="px-3 py-2 font-mono">{r.representative_pose}</td>
                      <td className="px-3 py-2 font-mono">{r.docking_score}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            r.interaction_eligibility_pass === 'true'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {r.interaction_eligibility_pass === 'true' ? 'Pass' : 'Filtered'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Detailed PLIP Interactions Table */}
          <div className="d2m-card overflow-hidden lg:col-span-7">
            <div className="border-b border-slate-200/80 px-4 py-2.5 text-xs font-bold dark:border-slate-700/60">
              Detected PLIP 3.0.0 Interactions (<code>interactions.csv</code> · {result.interactions.length} contacts)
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
                    <th className="px-3 py-2">Chemistry Basis</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800">
                  {result.interactions.slice(0, 120).map((row, idx) => {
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
