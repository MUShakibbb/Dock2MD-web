import React, { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import BackendStatusBar from './BackendStatusBar';
import CliCommandBox from './CliCommandBox';
import Viewer3D from './Viewer3D';
import FileSlotRow from './workbench/FileSlotRow';
import { downloadTextFile, postBuild } from '../lib/api';
import type { BuildResponse } from '../lib/types';

const PRESETS = [
  {
    id: 'ache_build_clean',
    shortLabel: 'AChE Clean (Pass)',
    title: 'AChE (4EY7) + Vina PDBQT + Donepezil Ref SDF',
    tag: 'Pass · md',
    tagTone: 'pass' as const,
    receptorFile: 'ache_receptor.pdb',
    dockingFile: 'ache_donepezil_docking.pdbqt',
    refFile: 'ache_donepezil_ref.sdf' as string | null,
    note: 'Reconstructs bondless Vina pose 1 with reference chemistry and writes a verified complex PDB.',
  },
  {
    id: 'ache_build_inverted',
    shortLabel: 'Inverted Ref (Refused)',
    title: 'AChE (4EY7) + Vina PDBQT + Inverted Ref SDF',
    tag: 'Refused · stereo',
    tagTone: 'refuse' as const,
    receptorFile: 'ache_receptor.pdb',
    dockingFile: 'ache_donepezil_docking.pdbqt',
    refFile: 'ache_donepezil_inverted.sdf' as string | null,
    note: 'Opposite enantiomer reference triggers ChiralInversionError before writing complex.',
  },
  {
    id: 'ache_build_missing_ref',
    shortLabel: 'No Reference (Refused)',
    title: 'AChE (4EY7) + Vina PDBQT Without Reference',
    tag: 'Refused · no -l',
    tagTone: 'refuse' as const,
    receptorFile: 'ache_receptor.pdb',
    dockingFile: 'ache_donepezil_docking.pdbqt',
    refFile: null,
    note: 'Invokes --mode md without reference chemistry; Dock2MD refuses to guess bond orders.',
  },
];

export default function BuildPlayground() {
  const [dataSource, setDataSource] = useState<'bundled' | 'upload'>('bundled');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(PRESETS[0].id);
  const [mode, setMode] = useState<'md' | 'visualization' | 'auto'>('md');
  const [engine, setEngine] = useState<string>('vina');
  const [pose, setPose] = useState<string>('1');
  const [includeHetatm, setIncludeHetatm] = useState<boolean>(false);

  const [receptorFile, setReceptorFile] = useState<File | null>(null);
  const [receptorBundledActive, setReceptorBundledActive] = useState<boolean>(true);
  const [dockingFile, setDockingFile] = useState<File | null>(null);
  const [dockingBundledActive, setDockingBundledActive] = useState<boolean>(true);
  const [refFile, setRefFile] = useState<File | null>(null);
  const [refBundledActive, setRefBundledActive] = useState<boolean>(true);
  const [refSmiles, setRefSmiles] = useState<string>('');

  const [loading, setLoading] = useState(false);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [result, setResult] = useState<BuildResponse | null>(null);

  const activePreset = PRESETS.find((p) => p.id === selectedPresetId) || PRESETS[0];
  const isBundled = dataSource === 'bundled';

  const handleDataSourceSwitch = (next: 'bundled' | 'upload') => {
    setDataSource(next);
    const on = next === 'bundled';
    setReceptorBundledActive(on);
    setDockingBundledActive(on);
    setRefBundledActive(on);
    setNetworkError(null);
  };

  const handleSelectPreset = (id: string) => {
    setSelectedPresetId(id);
    setDataSource('bundled');
    setReceptorFile(null);
    setDockingFile(null);
    setRefFile(null);
    setReceptorBundledActive(true);
    setDockingBundledActive(true);
    setRefBundledActive(true);
    setRefSmiles('');
    setMode('md');
    setEngine('vina');
    setNetworkError(null);
  };

  const handleRun = async () => {
    setLoading(true);
    setNetworkError(null);
    try {
      const usingBundledRec = isBundled && receptorBundledActive && !receptorFile;
      const usingBundledDock = isBundled && dockingBundledActive && !dockingFile;
      const usingBundledRef = Boolean(isBundled && refBundledActive && activePreset.refFile && !refFile && !refSmiles.trim());

      if (!receptorFile && !usingBundledRec) {
        setNetworkError('Upload a receptor structure (.pdb/.pdbqt) or switch Data Source to Bundled sample.');
        setLoading(false);
        return;
      }
      if (!dockingFile && !usingBundledDock) {
        setNetworkError('Upload a docked pose file (.pdbqt/.sdf/.dlg/.pdb) or switch Data Source to Bundled sample.');
        setLoading(false);
        return;
      }

      const fd = new FormData();
      const anyBundled = usingBundledRec || usingBundledDock || usingBundledRef;
      if (anyBundled) {
        fd.append('sample_id', activePreset.id);
        if (!usingBundledRef && !refFile && !refSmiles.trim()) {
          fd.append('omit_sample_reference', 'true');
        }
      }
      if (receptorFile) fd.append('receptor_file', receptorFile);
      if (dockingFile) fd.append('docking_file', dockingFile);
      if (refFile) fd.append('reference_file', refFile);
      if (refSmiles.trim()) fd.append('reference_smiles', refSmiles.trim());
      fd.append('mode', mode);
      fd.append('engine', engine);
      fd.append('pose', pose || '1');
      fd.append('include_hetatm', String(includeHetatm));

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

      {/* Explicit Top Mode & Data Source Bar matching Interactions & Ranking */}
      <div
        className="mb-6 flex flex-wrap items-center justify-between gap-4 pb-4"
        style={{ borderBottom: '1px solid var(--rule)' }}
      >
        <div>
          <div className="d2m-mono mb-1 text-[11px] uppercase tracking-[0.08em]" style={{ color: 'var(--ink-3)' }}>
            Build mode
          </div>
          <div
            className="inline-flex overflow-hidden rounded-[2px] border text-xs"
            style={{ borderColor: 'var(--rule-strong)' }}
          >
            {(
              [
                ['md', 'md (strict)'],
                ['auto', 'auto'],
                ['visualization', 'visualization'],
              ] as const
            ).map(([m, label], idx) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 font-medium transition ${idx > 0 ? 'border-l' : ''}`}
                style={
                  mode === m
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
                {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="d2m-mono mb-1 text-[11px] uppercase tracking-[0.08em]" style={{ color: 'var(--ink-3)' }}>
            Data source
          </div>
          <div
            className="inline-flex overflow-hidden rounded-[2px] border text-xs"
            style={{ borderColor: 'var(--rule-strong)' }}
          >
            {(
              [
                ['bundled', 'Bundled sample'],
                ['upload', 'Upload my files'],
              ] as const
            ).map(([src, label], idx) => (
              <button
                key={src}
                type="button"
                onClick={() => handleDataSourceSwitch(src)}
                className={`px-3 py-1.5 font-medium transition ${idx > 0 ? 'border-l' : ''}`}
                style={
                  dataSource === src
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
      </div>

      <div className="grid items-start gap-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <div className="d2m-panel px-4 py-4">
            {/* Step 1 · Inputs */}
            <section aria-label="Step 1 Inputs">
              <div className="mb-1 flex items-baseline justify-between gap-2">
                <h2 className="d2m-serif m-0 text-[1.1rem]" style={{ color: 'var(--ink)' }}>
                  1 · Inputs
                </h2>
                <span className="d2m-mono text-[11px]" style={{ color: 'var(--ink-3)' }}>
                  Drop or pick files · ≤4 MB
                </span>
              </div>

              {isBundled && (
                <div className="mb-2.5 flex flex-wrap gap-1.5 pt-1">
                  {PRESETS.map((p) => {
                    const active = selectedPresetId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectPreset(p.id)}
                        className="rounded-[2px] border px-2 py-1 text-[11.5px] font-medium transition"
                        style={
                          active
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
                        title={p.note}
                      >
                        <span
                          className="mr-1"
                          style={{ color: p.tagTone === 'pass' ? 'var(--ok)' : 'var(--refused)' }}
                        >
                          ●
                        </span>
                        {p.shortLabel}
                      </button>
                    );
                  })}
                </div>
              )}

              <div style={{ borderTop: '1px solid var(--rule-strong)' }}>
                <FileSlotRow
                  label="Receptor structure"
                  meta=".pdb, .pdbqt (-r)"
                  required
                  accept=".pdb,.pdbqt"
                  uploadedFiles={receptorFile ? [receptorFile] : []}
                  bundledLabel={isBundled && receptorBundledActive ? activePreset.receptorFile : null}
                  onPickFiles={(files) => setReceptorFile(files[0] || null)}
                  onClearUploaded={() => setReceptorFile(null)}
                  onDismissBundled={() => setReceptorBundledActive(false)}
                  onRestoreBundled={() => setReceptorBundledActive(true)}
                  canRestoreBundled={isBundled && !receptorBundledActive}
                />

                <FileSlotRow
                  label="Docked pose"
                  meta=".pdbqt, .sdf, .sd, .mol2, .dlg, .pdb (-d)"
                  required
                  accept=".pdbqt,.sdf,.sd,.mol2,.dlg,.pdb"
                  uploadedFiles={dockingFile ? [dockingFile] : []}
                  bundledLabel={isBundled && dockingBundledActive ? activePreset.dockingFile : null}
                  onPickFiles={(files) => setDockingFile(files[0] || null)}
                  onClearUploaded={() => setDockingFile(null)}
                  onDismissBundled={() => setDockingBundledActive(false)}
                  onRestoreBundled={() => setDockingBundledActive(true)}
                  canRestoreBundled={isBundled && !dockingBundledActive}
                />

                <FileSlotRow
                  label="Reference ligand"
                  meta=".sdf, .sd, .mol, .mol2 (-l) · required in --mode md on bond-lossy poses"
                  required={mode === 'md' && !refSmiles.trim()}
                  accept=".sdf,.sd,.mol,.mol2"
                  uploadedFiles={refFile ? [refFile] : []}
                  bundledLabel={
                    isBundled && refBundledActive && activePreset.refFile && !refSmiles.trim()
                      ? activePreset.refFile
                      : null
                  }
                  onPickFiles={(files) => setRefFile(files[0] || null)}
                  onClearUploaded={() => setRefFile(null)}
                  onDismissBundled={() => setRefBundledActive(false)}
                  onRestoreBundled={() => setRefBundledActive(true)}
                  canRestoreBundled={Boolean(isBundled && !refBundledActive && activePreset.refFile && !refSmiles.trim())}
                />

                <div className="py-2.5 text-xs" style={{ borderBottom: '1px solid var(--rule)' }}>
                  <label className="block">
                    <span className="mb-1 block font-medium" style={{ color: 'var(--ink-2)' }}>
                      Or paste reference isomeric SMILES (optional)
                    </span>
                    <input
                      type="text"
                      placeholder="Optional isomeric SMILES"
                      value={refSmiles}
                      onChange={(e) => setRefSmiles(e.target.value)}
                      className="d2m-input d2m-mono w-full"
                    />
                  </label>
                </div>
              </div>
            </section>

            {/* Step 2 · Configure */}
            <section aria-label="Step 2 Configure" className="pt-4">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 className="d2m-serif m-0 text-[1.1rem]" style={{ color: 'var(--ink)' }}>
                  2 · Configure
                </h2>
                <span className="d2m-mono text-[11px]" style={{ color: 'var(--ink-3)' }}>
                  --mode {mode} · {engine}
                </span>
              </div>

              <div className="space-y-3 pt-2.5 text-xs" style={{ borderTop: '1px solid var(--rule-strong)' }}>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="mb-1 block font-medium" style={{ color: 'var(--ink-2)' }}>
                      Engine format
                    </span>
                    <select value={engine} onChange={(e) => setEngine(e.target.value)} className="d2m-input w-full">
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
                    <span className="mb-1 block font-medium" style={{ color: 'var(--ink-2)' }}>
                      Pose #
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={pose}
                      onChange={(e) => setPose(e.target.value)}
                      className="d2m-input d2m-mono w-full"
                    />
                  </label>
                </div>

                <label className="flex cursor-pointer items-center gap-2 font-medium" style={{ color: 'var(--ink-2)' }}>
                  <input
                    type="checkbox"
                    checked={includeHetatm}
                    onChange={(e) => setIncludeHetatm(e.target.checked)}
                  />
                  <span>
                    Retain receptor waters / cofactors (<code className="d2m-mono">--include-hetatm</code>)
                  </span>
                </label>
              </div>
            </section>

            {/* Step 3 · Run */}
            <section aria-label="Step 3 Run" className="pt-4">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 className="d2m-serif m-0 text-[1.1rem]" style={{ color: 'var(--ink)' }}>
                  3 · Run
                </h2>
                <span className="d2m-mono text-[11px]" style={{ color: 'var(--ink-3)' }}>
                  dock2md build
                </span>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleRun()}
                className="d2m-btn-primary inline-flex w-full items-center justify-center gap-2 px-4 py-2 text-sm"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {loading ? 'Running dock2md build…' : 'Build complex'}
              </button>
            </section>
          </div>

          {networkError && (
            <div
              className="border-l-[3px] border px-3.5 py-2.5 text-xs"
              style={{
                borderColor: 'var(--rule)',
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

          {result && (
            <div
              className="d2m-panel border-l-[3px] p-4 text-xs"
              style={{
                borderLeftColor: result.ok ? 'var(--ok)' : 'var(--refused)',
                backgroundColor: result.ok ? 'var(--surface)' : 'var(--refused-wash)',
              }}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className="text-[13px] font-semibold"
                  style={{ color: result.ok ? 'var(--ok)' : 'var(--refused)' }}
                >
                  ● {result.ok ? 'Complex verified (exit 0)' : `Typed refusal (exit ${result.returncode})`}
                </span>
                <span className="d2m-mono text-xs" style={{ color: 'var(--ink-3)' }}>
                  {result.elapsed_sec} s
                </span>
              </div>

              {result.ok && result.atom_counts ? (
                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-2 gap-3 border-y py-2.5" style={{ borderColor: 'var(--rule)' }}>
                    <div>
                      <div className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                        Protein atoms
                      </div>
                      <div className="d2m-mono mt-0.5 text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                        {result.atom_counts.protein_atoms.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                        Ligand atoms (incl. H)
                      </div>
                      <div className="d2m-mono mt-0.5 text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                        {result.atom_counts.ligand_atoms}
                      </div>
                    </div>
                  </div>
                  {result.output_sha256 && (
                    <div className="d2m-mono break-all text-[11px]" style={{ color: 'var(--ink-2)' }}>
                      <strong style={{ color: 'var(--ink)' }}>SHA-256:</strong> {result.output_sha256}
                    </div>
                  )}
                  {result.complex_pdb && (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          downloadTextFile(result.output_filename || 'complex.pdb', result.complex_pdb || '')
                        }
                        className="d2m-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                      >
                        <Download className="h-3.5 w-3.5" /> Download MD-ready complex PDB
                      </button>
                      <p className="m-0 text-[11px] leading-snug" style={{ color: 'var(--ink-3)' }}>
                        Ready for MD setup (GROMACS, CHARMM-GUI, OpenMM), PLIP/ProLIF profiling, or 3D visualization.
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-2.5 space-y-1.5 leading-relaxed" style={{ color: 'var(--ink)' }}>
                  <p className="m-0 font-semibold">{result.error}</p>
                  {result.expected && (
                    <p className="m-0" style={{ color: 'var(--ink-2)' }}>
                      <strong style={{ color: 'var(--ink)' }}>Expected:</strong> {result.expected}
                    </p>
                  )}
                  {result.found && (
                    <p className="m-0" style={{ color: 'var(--ink-2)' }}>
                      <strong style={{ color: 'var(--ink)' }}>Found:</strong> {result.found}
                    </p>
                  )}
                  {result.suggestion && (
                    <p className="m-0" style={{ color: 'var(--ink-2)' }}>
                      <strong style={{ color: 'var(--ink)' }}>Suggestion:</strong> {result.suggestion}
                    </p>
                  )}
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
            resizableHeight
            title="Verified 3D Protein–Ligand Complex (Binding Pocket)"
          />
          <CliCommandBox command={result?.cli_command} stdout={result?.stdout} stderr={result?.stderr} />
        </div>
      </div>
    </div>
  );
}
