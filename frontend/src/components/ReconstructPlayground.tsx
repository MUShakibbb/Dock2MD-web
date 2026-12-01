import React, { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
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
    tagTone: 'pass' as const,
    note: 'Real AChE–Donepezil complex paired with matching (R)-Donepezil reference SDF.',
  },
  {
    id: 'ache_donepezil_inverted',
    title: 'AChE (4EY7) + Inverted Enantiomer Ref',
    tag: 'Refused · C6 stereo',
    tagTone: 'refuse' as const,
    note: 'Same (R)-pose paired against opposite (S)-reference triggers realised-geometry stereo refusal on C6.',
  },
  {
    id: 't4l_basic_clean',
    title: 'T4 Lysozyme (Bundled Example)',
    tag: 'Pass · Fast',
    tagTone: 'pass' as const,
    note: 'Lightweight complex from examples/protein-ligand-basic/.',
  },
];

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
          setNetworkError('Upload a pose file (.pdbqt, .sdf, .mol2, or complex .pdb).');
          setLoading(false);
          return;
        }
        if (!refFile && !refSmiles.trim()) {
          setNetworkError('Upload a reference ligand (.sdf/.mol2) or paste an isomeric SMILES string.');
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
        <div className="space-y-4 lg:col-span-5">
          <div className="d2m-panel overflow-hidden">
            <div
              className="flex items-center justify-between gap-2 border-b px-4 py-2.5"
              style={{ backgroundColor: 'var(--raised)', borderColor: 'var(--rule)' }}
            >
              <span className="text-[13px] font-semibold" style={{ color: 'var(--ink)' }}>
                1. Coordinate & Chemistry Authorities
              </span>
              <div
                className="inline-flex overflow-hidden rounded-[2px] border text-xs"
                style={{ borderColor: 'var(--rule-strong)' }}
              >
                {(['preset', 'upload'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setInputMode(m)}
                    className="px-2.5 py-1 font-medium transition"
                    style={
                      inputMode === m
                        ? { backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }
                        : { backgroundColor: 'var(--surface)', color: 'var(--ink-2)' }
                    }
                  >
                    {m === 'preset' ? 'Presets' : 'Upload Files'}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4">
              {inputMode === 'preset' ? (
                <div style={{ borderTop: '1px solid var(--rule)' }}>
                  {PRESETS.map((p) => {
                    const active = selectedPreset === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPreset(p.id)}
                        className="w-full border-b px-3 py-2.5 text-left transition"
                        style={{
                          borderColor: 'var(--rule)',
                          borderLeft: active ? '2px solid var(--accent)' : '2px solid transparent',
                          backgroundColor: active ? 'var(--accent-wash)' : 'transparent',
                        }}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[13px] font-semibold" style={{ color: 'var(--ink)' }}>
                            {p.title}
                          </span>
                          <span
                            className="d2m-mono shrink-0 text-[11px] font-semibold"
                            style={{ color: p.tagTone === 'pass' ? 'var(--ok)' : 'var(--refused)' }}
                          >
                            ● {p.tag}
                          </span>
                        </div>
                        <p className="mt-1 mb-0 text-xs leading-relaxed" style={{ color: 'var(--ink-2)' }}>
                          {p.note}
                        </p>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block">
                      <span className="mb-1 block font-medium" style={{ color: 'var(--ink-2)' }}>
                        Pose input kind
                      </span>
                      <select
                        value={poseKind}
                        onChange={(e) => setPoseKind(e.target.value as 'docking' | 'complex')}
                        className="d2m-input w-full"
                      >
                        <option value="docking">Docked pose (.pdbqt / .sdf / .dlg)</option>
                        <option value="complex">Complex PDB (-c)</option>
                      </select>
                    </label>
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
                          Ligand resname (optional)
                        </span>
                        <input
                          type="text"
                          placeholder="Auto-detect"
                          value={ligandResname}
                          onChange={(e) => setLigandResname(e.target.value)}
                          className="d2m-input d2m-mono w-full"
                        />
                      </label>
                    )}
                  </div>

                  <label className="block">
                    <span className="mb-1 block font-medium" style={{ color: 'var(--ink-2)' }}>
                      Coordinate authority (pose file, max 4 MB)
                    </span>
                    <input
                      type="file"
                      accept=".pdbqt,.pdb,.sdf,.sd,.mol,.mol2,.dlg"
                      onChange={(e) => setPoseFile(e.target.files?.[0] || null)}
                      className="d2m-input w-full"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block font-medium" style={{ color: 'var(--ink-2)' }}>
                      Chemistry authority (reference <code className="d2m-mono">.sdf / .mol2</code>)
                    </span>
                    <input
                      type="file"
                      accept=".sdf,.sd,.mol,.mol2"
                      onChange={(e) => setRefFile(e.target.files?.[0] || null)}
                      className="d2m-input w-full"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block font-medium" style={{ color: 'var(--ink-2)' }}>
                      Or paste reference isomeric SMILES
                    </span>
                    <input
                      type="text"
                      placeholder="e.g. COc1cc2c(cc1OC)C(=O)[C@@H](CC1CCN(Cc3ccccc3)CC1)C2"
                      value={refSmiles}
                      onChange={(e) => setRefSmiles(e.target.value)}
                      className="d2m-input d2m-mono w-full"
                    />
                  </label>
                </div>
              )}

              <button
                type="button"
                disabled={loading}
                onClick={() => void handleRun()}
                className="d2m-btn-primary mt-4 inline-flex w-full items-center justify-center gap-2 px-4 py-2 text-sm"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {loading ? 'Running reconstruct-ligand…' : 'Run ligand reconstruction'}
              </button>
            </div>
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
                      <Download className="h-3.5 w-3.5" /> Download verified SDF
                    </button>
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
            title="Reconstructed 3D Ligand (Explicit Hydrogens & Chiral Centres)"
          />
          <CliCommandBox command={result?.cli_command} stdout={result?.stdout} stderr={result?.stderr} />
        </div>
      </div>
    </div>
  );
}
