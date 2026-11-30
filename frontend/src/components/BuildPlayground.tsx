import React, { useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Download,
  Loader2,
  Play,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import BackendStatusBar from './BackendStatusBar';
import CliCommandBox from './CliCommandBox';
import Viewer3D from './Viewer3D';
import { downloadTextFile, postBuild } from '../lib/api';
import type { BuildResponse } from '../lib/types';

const PRESETS = [
  {
    id: 'ache_build_clean',
    title: 'AChE (4EY7) + Vina PDBQT + Donepezil Ref SDF',
    tag: 'Pass · MD Mode',
    tagTone: 'pass',
    note: 'Reconstructs bondless Vina pose 1 with reference chemistry and merges into verified complex PDB.',
  },
  {
    id: 'ache_build_inverted',
    title: 'AChE (4EY7) + Vina PDBQT + Inverted Ref SDF',
    tag: 'Refusal · Stereo Gate',
    tagTone: 'refuse',
    note: 'Opposite enantiomer reference triggers ChiralInversionError before writing complex.',
  },
  {
    id: 'ache_build_missing_ref',
    title: 'AChE (4EY7) + Vina PDBQT Without Reference',
    tag: 'Refusal · Missing -l',
    tagTone: 'refuse',
    note: 'Invokes --mode md without reference chemistry; Dock2MD refuses to guess bond orders.',
  },
] as const;

export default function BuildPlayground() {
  const [inputMode, setInputMode] = useState<'preset' | 'upload'>('preset');
  const [selectedPreset, setSelectedPreset] = useState<string>(PRESETS[0].id);
  const [mode, setMode] = useState<'md' | 'visualization' | 'auto'>('md');
  const [engine, setEngine] = useState<string>('vina');
  const [pose, setPose] = useState<string>('1');
  const [includeHetatm, setIncludeHetatm] = useState<boolean>(false);

  const [receptorFile, setReceptorFile] = useState<File | null>(null);
  const [dockingFile, setDockingFile] = useState<File | null>(null);
  const [refFile, setRefFile] = useState<File | null>(null);
  const [refSmiles, setRefSmiles] = useState<string>('');

  const [loading, setLoading] = useState(false);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [result, setResult] = useState<BuildResponse | null>(null);

  const handleRun = async () => {
    setLoading(true);
    setNetworkError(null);
    try {
      const fd = new FormData();
      if (inputMode === 'preset') {
        fd.append('sample_id', selectedPreset);
        fd.append('mode', 'md');
        fd.append('engine', 'vina');
        fd.append('pose', pose || '1');
        fd.append('include_hetatm', String(includeHetatm));
      } else {
        if (!receptorFile || !dockingFile) {
          setNetworkError('Please upload both a receptor PDB and a docking pose file.');
          setLoading(false);
          return;
        }
        fd.append('receptor_file', receptorFile);
        fd.append('docking_file', dockingFile);
        if (refFile) fd.append('reference_file', refFile);
        if (refSmiles.trim()) fd.append('reference_smiles', refSmiles.trim());
        fd.append('mode', mode);
        fd.append('engine', engine);
        fd.append('pose', pose || '1');
        fd.append('include_hetatm', String(includeHetatm));
      }
      const res = await postBuild(fd);
      setResult(res);
    } catch (e) {
      setNetworkError(e instanceof Error ? e.message : 'Request failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <BackendStatusBar />

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <div className="d2m-card p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Boxes className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <span>Complex Inputs</span>
              </div>
              <div className="inline-flex rounded-lg border border-slate-300 p-0.5 text-xs dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setInputMode('preset')}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    inputMode === 'preset' ? 'bg-teal-600 text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Presets
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('upload')}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    inputMode === 'upload' ? 'bg-teal-600 text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Upload Files
                </button>
              </div>
            </div>

            {inputMode === 'preset' ? (
              <div className="space-y-2.5">
                {PRESETS.map((p) => {
                  const active = selectedPreset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPreset(p.id)}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        active
                          ? 'border-teal-500 bg-teal-500/10'
                          : 'border-slate-200 hover:border-slate-300 dark:border-slate-700/70 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold">{p.title}</span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            p.tagTone === 'pass'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                          }`}
                        >
                          {p.tag}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                        {p.note}
                      </p>
                    </button>
                  );
                })}
                <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                  <label className="block">
                    <span className="mb-1 block font-medium">Pose Index</span>
                    <input
                      type="number"
                      min={1}
                      max={9}
                      value={pose}
                      onChange={(e) => setPose(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-transparent px-2.5 py-1.5 dark:border-slate-700"
                    />
                  </label>
                  <label className="mt-5 flex items-center gap-2 font-medium">
                    <input
                      type="checkbox"
                      checked={includeHetatm}
                      onChange={(e) => setIncludeHetatm(e.target.checked)}
                    />
                    Keep receptor HETATM
                  </label>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-2">
                  <label className="block">
                    <span className="mb-1 block font-medium">Mode</span>
                    <select
                      value={mode}
                      onChange={(e) => setMode(e.target.value as 'md' | 'visualization' | 'auto')}
                      className="w-full rounded-lg border border-slate-300 bg-transparent px-2 py-1.5 dark:border-slate-700"
                    >
                      <option value="md">md (strict)</option>
                      <option value="auto">auto</option>
                      <option value="visualization">visualization</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-medium">Engine Format</span>
                    <select
                      value={engine}
                      onChange={(e) => setEngine(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-transparent px-2 py-1.5 dark:border-slate-700"
                    >
                      <option value="vina">vina</option>
                      <option value="smina">smina</option>
                      <option value="gnina">gnina</option>
                      <option value="autodock4">autodock4</option>
                      <option value="rdock">rdock</option>
                      <option value="gold">gold</option>
                      <option value="generic">generic</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-medium">Pose #</span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={pose}
                      onChange={(e) => setPose(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-transparent px-2 py-1.5 dark:border-slate-700"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="mb-1 flex items-center gap-1.5 font-medium">
                    <Upload className="h-3.5 w-3.5 text-teal-600" /> Receptor (.pdb / .pdbqt, max 4 MB)
                  </span>
                  <input
                    type="file"
                    accept=".pdb,.pdbqt"
                    onChange={(e) => setReceptorFile(e.target.files?.[0] || null)}
                    className="w-full rounded-lg border border-dashed border-slate-300 p-2 dark:border-slate-700"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 flex items-center gap-1.5 font-medium">
                    <Upload className="h-3.5 w-3.5 text-teal-600" /> Docked Pose (.pdbqt / .sdf / .dlg / .pdb)
                  </span>
                  <input
                    type="file"
                    accept=".pdbqt,.sdf,.sd,.mol2,.dlg,.pdb"
                    onChange={(e) => setDockingFile(e.target.files?.[0] || null)}
                    className="w-full rounded-lg border border-dashed border-slate-300 p-2 dark:border-slate-700"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 flex items-center gap-1.5 font-medium">
                    <Upload className="h-3.5 w-3.5 text-teal-600" /> Reference Ligand (.sdf / .mol2 — required for md)
                  </span>
                  <input
                    type="file"
                    accept=".sdf,.sd,.mol,.mol2"
                    onChange={(e) => setRefFile(e.target.files?.[0] || null)}
                    className="w-full rounded-lg border border-dashed border-slate-300 p-2 dark:border-slate-700"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block font-medium">Or Reference SMILES</span>
                  <input
                    type="text"
                    placeholder="Optional isomeric SMILES"
                    value={refSmiles}
                    onChange={(e) => setRefSmiles(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-transparent px-2.5 py-1.5 font-mono text-[11px] dark:border-slate-700"
                  />
                </label>

                <label className="flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={includeHetatm}
                    onChange={(e) => setIncludeHetatm(e.target.checked)}
                  />
                  Retain receptor waters / cofactors (<code>--include-hetatm</code>)
                </label>
              </div>
            )}

            <button
              type="button"
              disabled={loading}
              onClick={() => void handleRun()}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              {loading ? 'Running real dock2md build...' : 'Build Protein–Ligand Complex'}
            </button>
          </div>

          {networkError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs text-rose-900 dark:text-rose-200">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Request Error</span>
              </div>
              <p className="mt-1">{networkError}</p>
            </div>
          )}

          {result && (
            <div
              className={`rounded-xl border p-4 text-xs ${
                result.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100'
                  : 'border-amber-500/50 bg-amber-500/10 text-amber-950 dark:text-amber-100'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold">
                  {result.ok ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  )}
                  <span>{result.ok ? 'Complex Verified (Exit 0)' : `Typed Refusal (Exit ${result.returncode})`}</span>
                </div>
                <span className="font-mono text-[11px] opacity-80">{result.elapsed_sec}s</span>
              </div>

              {result.ok && result.atom_counts ? (
                <div className="mt-3 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg bg-white/60 p-2 dark:bg-slate-900/60">
                      <div className="text-[10px] uppercase opacity-70">Protein Atoms</div>
                      <div className="font-mono font-semibold">{result.atom_counts.protein_atoms.toLocaleString()}</div>
                    </div>
                    <div className="rounded-lg bg-white/60 p-2 dark:bg-slate-900/60">
                      <div className="text-[10px] uppercase opacity-70">Ligand Atoms (incl. H)</div>
                      <div className="font-mono font-semibold">{result.atom_counts.ligand_atoms}</div>
                    </div>
                  </div>
                  {result.output_sha256 && (
                    <div className="rounded-lg bg-white/60 px-2.5 py-1.5 font-mono text-[10px] break-all dark:bg-slate-900/60">
                      <span className="font-semibold">SHA-256:</span> {result.output_sha256}
                    </div>
                  )}
                  {result.complex_pdb && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          result.output_filename || 'complex.pdb',
                          result.complex_pdb || ''
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
                    >
                      <Download className="h-3.5 w-3.5" /> Download Complex PDB
                    </button>
                  )}
                </div>
              ) : (
                <div className="mt-2.5 space-y-1.5 leading-relaxed">
                  <p className="font-semibold">{result.error}</p>
                  {result.expected && <p><strong>Expected:</strong> {result.expected}</p>}
                  {result.found && <p><strong>Found:</strong> {result.found}</p>}
                  {result.suggestion && <p><strong>Suggestion:</strong> {result.suggestion}</p>}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-7">
          <Viewer3D
            mode="complex"
            pdbData={result?.ok ? result.complex_pdb : null}
            height={490}
            title="Verified 3D Protein–Ligand Complex (Binding Pocket Focus)"
          />
          <CliCommandBox command={result?.cli_command} stdout={result?.stdout} stderr={result?.stderr} />
        </div>
      </div>
    </div>
  );
}
