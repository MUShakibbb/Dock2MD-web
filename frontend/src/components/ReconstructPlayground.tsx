import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FlaskConical,
  Loader2,
  Play,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import BackendStatusBar from './BackendStatusBar';
import CliCommandBox from './CliCommandBox';
import Viewer3D from './Viewer3D';
import { downloadTextFile, postReconstruct } from '../lib/api';
import type { ReconstructResponse } from '../lib/types';

const PRESETS = [
  {
    id: 'ache_donepezil_clean',
    title: 'AChE (4EY7) + Donepezil (Clean R-Enantiomer)',
    tag: 'Pass · 57 atoms',
    tagTone: 'pass',
    note: 'Real AChE–Donepezil complex + matching (R)-Donepezil reference SDF.',
  },
  {
    id: 'ache_donepezil_inverted',
    title: 'AChE (4EY7) + Inverted Enantiomer Ref',
    tag: 'Refusal · ChiralInversionError',
    tagTone: 'refuse',
    note: 'Same (R)-pose paired against opposite (S)-reference → triggers live stereo gate on C6.',
  },
  {
    id: 't4l_basic_clean',
    title: 'T4 Lysozyme (Bundled Example)',
    tag: 'Pass · Fast',
    tagTone: 'pass',
    note: 'Lightweight complex from examples/protein-ligand-basic/.',
  },
] as const;

export default function ReconstructPlayground() {
  const [inputMode, setInputMode] = useState<'preset' | 'upload'>('preset');
  const [selectedPreset, setSelectedPreset] = useState<string>(PRESETS[0].id);
  const [poseKind, setPoseKind] = useState<'docking' | 'complex'>('docking');
  const [poseIndex, setPoseIndex] = useState<number>(1);
  const [poseFile, setPoseFile] = useState<File | null>(null);
  const [refFile, setRefFile] = useState<File | null>(null);
  const [refSmiles, setRefSmiles] = useState<string>('');
  const [ligandResname, setLigandResname] = useState<string>('');

  const [loading, setLoading] = useState(false);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [result, setResult] = useState<ReconstructResponse | null>(null);

  const handleRun = async (presetOverride?: string) => {
    setLoading(true);
    setNetworkError(null);
    try {
      const fd = new FormData();
      if (presetOverride || inputMode === 'preset') {
        const pid = presetOverride || selectedPreset;
        fd.append('sample_id', pid);
        if (refSmiles.trim() && !presetOverride) {
          fd.append('reference_smiles', refSmiles.trim());
        }
      } else {
        if (!poseFile) {
          setNetworkError('Please upload a pose file (.pdbqt, .sdf, .mol2, or complex .pdb).');
          setLoading(false);
          return;
        }
        if (!refFile && !refSmiles.trim()) {
          setNetworkError('Please upload a reference ligand (.sdf/.mol2) or paste a reference SMILES.');
          setLoading(false);
          return;
        }
        fd.append('pose_kind', poseKind);
        fd.append('pose_index', String(poseIndex));
        fd.append('pose_file', poseFile);
        if (refFile) fd.append('reference_file', refFile);
        if (refSmiles.trim()) fd.append('reference_smiles', refSmiles.trim());
        if (ligandResname.trim()) fd.append('ligand_resname', ligandResname.trim());
      }
      const res = await postReconstruct(fd);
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
        {/* Left Control Column */}
        <div className="space-y-4 lg:col-span-5">
          <div className="d2m-card p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <FlaskConical className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <span>Input Source</span>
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
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="mb-1 block font-medium">Pose Input Kind</span>
                    <select
                      value={poseKind}
                      onChange={(e) => setPoseKind(e.target.value as 'docking' | 'complex')}
                      className="w-full rounded-lg border border-slate-300 bg-transparent px-2.5 py-1.5 dark:border-slate-700"
                    >
                      <option value="docking">Docked Pose (.pdbqt / .sdf / .dlg)</option>
                      <option value="complex">Complex PDB (-c)</option>
                    </select>
                  </label>
                  {poseKind === 'docking' ? (
                    <label className="block">
                      <span className="mb-1 block font-medium">Pose Index (1-based)</span>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={poseIndex}
                        onChange={(e) => setPoseIndex(Number(e.target.value) || 1)}
                        className="w-full rounded-lg border border-slate-300 bg-transparent px-2.5 py-1.5 dark:border-slate-700"
                      />
                    </label>
                  ) : (
                    <label className="block">
                      <span className="mb-1 block font-medium">Ligand Resname (optional)</span>
                      <input
                        type="text"
                        placeholder="Auto-detect"
                        value={ligandResname}
                        onChange={(e) => setLigandResname(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-transparent px-2.5 py-1.5 dark:border-slate-700"
                      />
                    </label>
                  )}
                </div>

                <label className="block">
                  <span className="mb-1 flex items-center gap-1.5 font-medium">
                    <Upload className="h-3.5 w-3.5 text-teal-600" />
                    Coordinate Authority (Pose File, max 4 MB)
                  </span>
                  <input
                    type="file"
                    accept=".pdbqt,.pdb,.sdf,.sd,.mol,.mol2,.dlg"
                    onChange={(e) => setPoseFile(e.target.files?.[0] || null)}
                    className="w-full rounded-lg border border-dashed border-slate-300 p-2 text-xs dark:border-slate-700"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 flex items-center gap-1.5 font-medium">
                    <Upload className="h-3.5 w-3.5 text-teal-600" />
                    Chemistry Authority (Reference .sdf / .mol2)
                  </span>
                  <input
                    type="file"
                    accept=".sdf,.sd,.mol,.mol2"
                    onChange={(e) => setRefFile(e.target.files?.[0] || null)}
                    className="w-full rounded-lg border border-dashed border-slate-300 p-2 text-xs dark:border-slate-700"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block font-medium">Or Paste Reference Isomeric SMILES</span>
                  <input
                    type="text"
                    placeholder="e.g. COc1cc2c(cc1OC)C(=O)[C@@H](CC1CCN(Cc3ccccc3)CC1)C2"
                    value={refSmiles}
                    onChange={(e) => setRefSmiles(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-transparent px-2.5 py-1.5 font-mono text-[11px] dark:border-slate-700"
                  />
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
              {loading ? 'Running real dock2md reconstruct-ligand...' : 'Run Ligand Reconstruction'}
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

          {/* Structured Result / Refusal Panel */}
          {result && (
            <div
              className={`rounded-xl border p-4 text-xs ${
                result.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100'
                  : 'border-amber-500/50 bg-amber-500/10 text-amber-950 dark:text-amber-100'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold">
                  {result.ok ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  )}
                  <span>{result.ok ? 'Verified Reconstruction (Exit 0)' : `Typed Refusal (Exit ${result.returncode})`}</span>
                </div>
                <span className="font-mono text-[11px] opacity-80">{result.elapsed_sec}s</span>
              </div>

              {result.ok && result.ligand_stats ? (
                <div className="mt-3 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg bg-white/60 p-2 dark:bg-slate-900/60">
                      <div className="text-[10px] uppercase opacity-70">Formula</div>
                      <div className="font-mono font-semibold">{result.ligand_stats.formula || '—'}</div>
                    </div>
                    <div className="rounded-lg bg-white/60 p-2 dark:bg-slate-900/60">
                      <div className="text-[10px] uppercase opacity-70">Atoms (Heavy / H)</div>
                      <div className="font-mono font-semibold">
                        {result.ligand_stats.total_atoms} ({result.ligand_stats.heavy_atoms} / {result.ligand_stats.explicit_hydrogens} H)
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/60 p-2 dark:bg-slate-900/60">
                      <div className="text-[10px] uppercase opacity-70">Net Formal Charge</div>
                      <div className="font-mono font-semibold">
                        {(result.ligand_stats.net_formal_charge ?? 0) >= 0 ? '+' : ''}
                        {result.ligand_stats.net_formal_charge ?? 0}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/60 p-2 dark:bg-slate-900/60">
                      <div className="text-[10px] uppercase opacity-70">Realised Stereo</div>
                      <div className="font-mono font-semibold">
                        {result.ligand_stats.chiral_centers && result.ligand_stats.chiral_centers.length > 0
                          ? result.ligand_stats.chiral_centers.map((c) => `C${c.atom_idx}(${c.label})`).join(', ')
                          : 'Achiral'}
                      </div>
                    </div>
                  </div>
                  {result.output_sha256 && (
                    <div className="rounded-lg bg-white/60 px-2.5 py-1.5 font-mono text-[10px] break-all dark:bg-slate-900/60">
                      <span className="font-semibold">SHA-256:</span> {result.output_sha256}
                    </div>
                  )}
                  {result.reconstructed_sdf && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(
                          result.output_filename || 'reconstructed_ligand.sdf',
                          result.reconstructed_sdf || ''
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
                    >
                      <Download className="h-3.5 w-3.5" /> Download Verified SDF
                    </button>
                  )}
                </div>
              ) : (
                <div className="mt-2.5 space-y-2 leading-relaxed">
                  <p className="font-semibold">{result.error}</p>
                  {result.expected && (
                    <p>
                      <span className="font-semibold">Expected:</span> {result.expected}
                    </p>
                  )}
                  {result.found && (
                    <p>
                      <span className="font-semibold">Found:</span> {result.found}
                    </p>
                  )}
                  {result.suggestion && (
                    <p>
                      <span className="font-semibold">Suggestion:</span> {result.suggestion}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right 3D Viewer & CLI Output */}
        <div className="lg:col-span-7">
          <Viewer3D
            mode="ligand"
            sdfData={result?.ok ? result.reconstructed_sdf : null}
            chiralCenters={result?.ligand_stats?.chiral_centers || []}
            height={470}
            title="Reconstructed 3D Ligand (Explicit Hydrogens & Chiral Centres)"
          />
          <CliCommandBox command={result?.cli_command} stdout={result?.stdout} stderr={result?.stderr} />
        </div>
      </div>
    </div>
  );
}
