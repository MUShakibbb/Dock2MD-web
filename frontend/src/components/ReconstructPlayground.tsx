import React, { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import BackendStatusBar from './BackendStatusBar';
import CliCommandBox from './CliCommandBox';
import Viewer3D from './Viewer3D';
import FileSlotRow from './workbench/FileSlotRow';
import { downloadTextFile, postReconstruct } from '../lib/api';
import type { ReconstructResponse } from '../lib/types';

const PRESETS = [
  {
    id: 'ache_donepezil_clean',
    shortLabel: 'AChE Clean (Pass)',
    title: 'AChE (4EY7) + Donepezil (Clean R-Enantiomer)',
    tag: 'Pass · 57 atoms',
    tagTone: 'pass' as const,
    poseKind: 'complex' as const,
    poseFile: 'ache_complex.pdb',
    refFile: 'ache_donepezil_ref.sdf',
    note: 'Real AChE–Donepezil complex paired with matching (R)-Donepezil reference SDF.',
  },
  {
    id: 'ache_donepezil_inverted',
    shortLabel: 'AChE Inverted (Refused)',
    title: 'AChE (4EY7) + Inverted Enantiomer Ref',
    tag: 'Refused · C6 stereo',
    tagTone: 'refuse' as const,
    poseKind: 'complex' as const,
    poseFile: 'ache_complex.pdb',
    refFile: 'ache_donepezil_inverted.sdf',
    note: 'Same (R)-pose paired against opposite (S)-reference triggers realised-geometry stereo refusal on C6.',
  },
  {
    id: 't4l_basic_clean',
    shortLabel: 'T4 Lysozyme (Pass)',
    title: 'T4 Lysozyme (Bundled Example)',
    tag: 'Pass · Fast',
    tagTone: 'pass' as const,
    poseKind: 'complex' as const,
    poseFile: 't4l_complex.pdb',
    refFile: 't4l_reference.sdf',
    note: 'Lightweight complex from examples/protein-ligand-basic/.',
  },
];

export default function ReconstructPlayground() {
  const [dataSource, setDataSource] = useState<'bundled' | 'upload'>('bundled');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(PRESETS[0].id);
  const [poseKind, setPoseKind] = useState<'docking' | 'complex'>('complex');
  const [poseIndex, setPoseIndex] = useState<number>(1);

  const [poseFile, setPoseFile] = useState<File | null>(null);
  const [poseBundledActive, setPoseBundledActive] = useState<boolean>(true);
  const [refFile, setRefFile] = useState<File | null>(null);
  const [refBundledActive, setRefBundledActive] = useState<boolean>(true);
  const [refSmiles, setRefSmiles] = useState<string>('');
  const [ligandResname, setLigandResname] = useState<string>('');

  const [loading, setLoading] = useState(false);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [result, setResult] = useState<ReconstructResponse | null>(null);

  const activePreset = PRESETS.find((p) => p.id === selectedPresetId) || PRESETS[0];
  const isBundled = dataSource === 'bundled';

  const handleDataSourceSwitch = (next: 'bundled' | 'upload') => {
    setDataSource(next);
    const on = next === 'bundled';
    setPoseBundledActive(on);
    setRefBundledActive(on);
    if (next === 'upload' && !poseFile) {
      setPoseKind('docking');
    } else if (next === 'bundled') {
      setPoseKind(activePreset.poseKind);
    }
    setNetworkError(null);
  };

  const handleSelectPreset = (id: string) => {
    const p = PRESETS.find((x) => x.id === id) || PRESETS[0];
    setSelectedPresetId(id);
    setDataSource('bundled');
    setPoseKind(p.poseKind);
    setPoseFile(null);
    setRefFile(null);
    setPoseBundledActive(true);
    setRefBundledActive(true);
    setRefSmiles('');
    setNetworkError(null);
  };

  const handleRun = async () => {
    setLoading(true);
    setNetworkError(null);
    try {
      const usingBundledPose = isBundled && poseBundledActive && !poseFile;
      const usingBundledRef = isBundled && refBundledActive && !refFile && !refSmiles.trim();

      if (!poseFile && !usingBundledPose) {
        setNetworkError('Upload a pose or complex file (.pdbqt, .pdb, .sdf, .mol2, .dlg) or switch to Bundled sample.');
        setLoading(false);
        return;
      }
      if (!refFile && !refSmiles.trim() && !usingBundledRef) {
        setNetworkError('Upload a reference ligand (.sdf/.mol2), paste an isomeric SMILES, or restore the bundled sample.');
        setLoading(false);
        return;
      }

      const fd = new FormData();
      if (usingBundledPose || usingBundledRef) {
        fd.append('sample_id', activePreset.id);
      }
      fd.append('pose_kind', poseKind);
      fd.append('pose_index', String(poseIndex));
      if (poseFile) fd.append('pose_file', poseFile);
      if (refFile) fd.append('reference_file', refFile);
      if (refSmiles.trim()) fd.append('reference_smiles', refSmiles.trim());
      if (ligandResname.trim()) fd.append('ligand_resname', ligandResname.trim());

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

      {/* Explicit Top Mode & Data Source Bar matching Interactions & Ranking */}
      <div
        className="mb-6 flex flex-wrap items-center justify-between gap-4 pb-4"
        style={{ borderBottom: '1px solid var(--rule)' }}
      >
        <div>
          <div className="d2m-mono mb-1 text-[11px] uppercase tracking-[0.08em]" style={{ color: 'var(--ink-3)' }}>
            Coordinate source
          </div>
          <div
            className="inline-flex overflow-hidden rounded-[2px] border text-xs"
            style={{ borderColor: 'var(--rule-strong)' }}
          >
            {(
              [
                ['docking', 'Docked Pose (-d)'],
                ['complex', 'Complex PDB (-c)'],
              ] as const
            ).map(([k, label], idx) => (
              <button
                key={k}
                type="button"
                onClick={() => setPoseKind(k)}
                className={`px-3 py-1.5 font-medium transition ${idx > 0 ? 'border-l' : ''}`}
                style={
                  poseKind === k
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
                  label={poseKind === 'complex' ? 'Complex PDB (coordinate authority)' : 'Docked pose (coordinate authority)'}
                  meta={poseKind === 'complex' ? '.pdb (-c)' : '.pdbqt, .sdf, .sd, .mol, .mol2, .dlg (-d)'}
                  required
                  accept=".pdbqt,.pdb,.sdf,.sd,.mol,.mol2,.dlg"
                  uploadedFiles={poseFile ? [poseFile] : []}
                  bundledLabel={isBundled && poseBundledActive ? activePreset.poseFile : null}
                  onPickFiles={(files) => {
                    const f = files[0] || null;
                    setPoseFile(f);
                    if (f && f.name.toLowerCase().endsWith('.pdbqt')) setPoseKind('docking');
                  }}
                  onClearUploaded={() => setPoseFile(null)}
                  onDismissBundled={() => setPoseBundledActive(false)}
                  onRestoreBundled={() => setPoseBundledActive(true)}
                  canRestoreBundled={isBundled && !poseBundledActive}
                />

                <FileSlotRow
                  label="Reference ligand (chemistry authority)"
                  meta=".sdf, .sd, .mol, .mol2 (-l) · or supply SMILES below"
                  required={!refSmiles.trim()}
                  accept=".sdf,.sd,.mol,.mol2"
                  uploadedFiles={refFile ? [refFile] : []}
                  bundledLabel={isBundled && refBundledActive && !refSmiles.trim() ? activePreset.refFile : null}
                  onPickFiles={(files) => setRefFile(files[0] || null)}
                  onClearUploaded={() => setRefFile(null)}
                  onDismissBundled={() => setRefBundledActive(false)}
                  onRestoreBundled={() => setRefBundledActive(true)}
                  canRestoreBundled={isBundled && !refBundledActive && !refSmiles.trim()}
                />

                <div className="py-2.5 text-xs" style={{ borderBottom: '1px solid var(--rule)' }}>
                  <label className="block">
                    <span className="mb-1 block font-medium" style={{ color: 'var(--ink-2)' }}>
                      Or paste reference isomeric SMILES (<code className="d2m-mono">--reference-smiles</code>)
                    </span>
                    <input
                      type="text"
                      placeholder="Optional — overrides bundled/file reference when filled"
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
                  {poseKind === 'complex' ? 'Complex extraction' : 'Multi-pose selection'}
                </span>
              </div>
              <div className="pt-2.5 text-xs" style={{ borderTop: '1px solid var(--rule-strong)' }}>
                {poseKind === 'docking' ? (
                  <label className="block">
                    <span className="mb-1 block font-medium" style={{ color: 'var(--ink-2)' }}>
                      Pose index (1-based)
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={poseIndex}
                      onChange={(e) => setPoseIndex(Number(e.target.value) || 1)}
                      className="d2m-input d2m-mono w-full"
                    />
                  </label>
                ) : (
                  <label className="block">
                    <span className="mb-1 block font-medium" style={{ color: 'var(--ink-2)' }}>
                      Optional <code className="d2m-mono">ligand_resname</code> (only if cofactors make detection ambiguous)
                    </span>
                    <input
                      type="text"
                      placeholder="Auto-detect (leave blank)"
                      value={ligandResname}
                      onChange={(e) => setLigandResname(e.target.value)}
                      className="d2m-input d2m-mono w-full"
                    />
                  </label>
                )}
              </div>
            </section>

            {/* Step 3 · Run */}
            <section aria-label="Step 3 Run" className="pt-4">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 className="d2m-serif m-0 text-[1.1rem]" style={{ color: 'var(--ink)' }}>
                  3 · Run
                </h2>
                <span className="d2m-mono text-[11px]" style={{ color: 'var(--ink-3)' }}>
                  dock2md reconstruct-ligand
                </span>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleRun()}
                className="d2m-btn-primary inline-flex w-full items-center justify-center gap-2 px-4 py-2 text-sm"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {loading ? 'Running reconstruct-ligand…' : 'Run ligand reconstruction'}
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
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span
                  className="text-[13px] font-semibold"
                  style={{ color: result.ok ? 'var(--ok)' : 'var(--refused)' }}
                >
                  ● {result.ok ? 'Verified reconstruction (exit 0)' : `Typed refusal (exit ${result.returncode})`}
                </span>
                <span className="d2m-mono text-xs" style={{ color: 'var(--ink-3)' }}>
                  {result.elapsed_sec} s
                </span>
              </div>

              {result.ok && result.ligand_stats ? (
                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-2 gap-3 border-y py-2.5" style={{ borderColor: 'var(--rule)' }}>
                    <div>
                      <div className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                        Formula
                      </div>
                      <div className="d2m-mono mt-0.5 text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                        {result.ligand_stats.formula || '—'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                        Atoms (heavy / H)
                      </div>
                      <div className="d2m-mono mt-0.5 text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                        {result.ligand_stats.total_atoms} ({result.ligand_stats.heavy_atoms} /{' '}
                        {result.ligand_stats.explicit_hydrogens} H)
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                        Net formal charge
                      </div>
                      <div className="d2m-mono mt-0.5 text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                        {(result.ligand_stats.net_formal_charge ?? 0) >= 0 ? '+' : ''}
                        {result.ligand_stats.net_formal_charge ?? 0}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                        Realised stereo
                      </div>
                      <div className="d2m-mono mt-0.5 text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                        {result.ligand_stats.chiral_centers && result.ligand_stats.chiral_centers.length > 0
                          ? result.ligand_stats.chiral_centers.map((c) => `C${c.atom_idx}(${c.label})`).join(', ')
                          : 'Achiral'}
                      </div>
                    </div>
                  </div>
                  {result.output_sha256 && (
                    <div className="d2m-mono break-all text-[11px]" style={{ color: 'var(--ink-2)' }}>
                      <strong style={{ color: 'var(--ink)' }}>SHA-256:</strong> {result.output_sha256}
                    </div>
                  )}
                  {result.reconstructed_sdf && (
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          downloadTextFile(
                            result.output_filename || 'reconstructed_ligand.sdf',
                            result.reconstructed_sdf || ''
                          )
                        }
                        className="d2m-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                      >
                        <Download className="h-3.5 w-3.5" /> Download MD-ready SDF
                      </button>
                      <p className="m-0 text-[11px] leading-snug" style={{ color: 'var(--ink-3)' }}>
                        Ready for MD ligand parameterization (ACPYPE/GAFF2, CGenFF, CHARMM-GUI, OpenFF) or{' '}
                        <code className="d2m-mono">dock2md md run</code>.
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
            mode="ligand"
            sdfData={result?.ok ? result.reconstructed_sdf : null}
            chiralCenters={result?.ligand_stats?.chiral_centers || []}
            height={470}
            resizableHeight
            title="Reconstructed 3D Ligand (Explicit Hydrogens & Chiral Centres)"
          />
          <CliCommandBox command={result?.cli_command} stdout={result?.stdout} stderr={result?.stderr} />
        </div>
      </div>
    </div>
  );
}
