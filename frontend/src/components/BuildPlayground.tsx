import React, { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import BackendStatusBar from './BackendStatusBar';
import CliCommandBox from './CliCommandBox';
import Viewer3D from './Viewer3D';
import { downloadTextFile, postBuild } from '../lib/api';
import type { BuildResponse } from '../lib/types';

const PRESETS = [
  {
    id: 'ache_build_clean',
    title: 'AChE (4EY7) + Vina PDBQT + Donepezil Ref SDF',
    tag: 'Pass · md',
    tagTone: 'pass' as const,
    note: 'Reconstructs bondless Vina pose 1 with reference chemistry and writes a verified complex PDB.',
  },
  {
    id: 'ache_build_inverted',
    title: 'AChE (4EY7) + Vina PDBQT + Inverted Ref SDF',
    tag: 'Refused · stereo',
    tagTone: 'refuse' as const,
    note: 'Opposite enantiomer reference triggers ChiralInversionError before writing complex.',
  },
  {
    id: 'ache_build_missing_ref',
    title: 'AChE (4EY7) + Vina PDBQT Without Reference',
    tag: 'Refused · no -l',
    tagTone: 'refuse' as const,
    note: 'Invokes --mode md without reference chemistry; Dock2MD refuses to guess bond orders.',
  },
];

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
          setNetworkError('Upload both a receptor PDB and a docking pose file.');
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
          <div className="d2m-panel overflow-hidden">
            <div
              className="flex items-center justify-between gap-2 border-b px-4 py-2.5"
              style={{ backgroundColor: 'var(--raised)', borderColor: 'var(--rule)' }}
            >
              <span className="text-[13px] font-semibold" style={{ color: 'var(--ink)' }}>
                1. Complex Inputs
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
                <div className="space-y-3">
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

                  <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
                    <label className="block">
                      <span className="mb-1 block font-medium" style={{ color: 'var(--ink-2)' }}>
                        Pose index
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={9}
                        value={pose}
                        onChange={(e) => setPose(e.target.value)}
                        className="d2m-input d2m-mono w-full"
                      />
                    </label>
                    <label className="mt-6 flex items-center gap-2 font-medium" style={{ color: 'var(--ink-2)' }}>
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
                      <span className="mb-1 block font-medium" style={{ color: 'var(--ink-2)' }}>
                        Mode
                      </span>
                      <select
                        value={mode}
                        onChange={(e) => setMode(e.target.value as 'md' | 'visualization' | 'auto')}
                        className="d2m-input w-full"
                      >
                        <option value="md">md (strict)</option>
                        <option value="auto">auto</option>
                        <option value="visualization">visualization</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-1 block font-medium" style={{ color: 'var(--ink-2)' }}>
                        Engine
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

                  <label className="block">
                    <span className="mb-1 block font-medium" style={{ color: 'var(--ink-2)' }}>
                      Receptor (<code className="d2m-mono">.pdb / .pdbqt</code>, max 4 MB)
                    </span>
                    <input
                      type="file"
                      accept=".pdb,.pdbqt"
                      onChange={(e) => setReceptorFile(e.target.files?.[0] || null)}
                      className="d2m-input w-full"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block font-medium" style={{ color: 'var(--ink-2)' }}>
                      Docked pose (<code className="d2m-mono">.pdbqt / .sdf / .dlg / .pdb</code>)
                    </span>
                    <input
                      type="file"
                      accept=".pdbqt,.sdf,.sd,.mol2,.dlg,.pdb"
                      onChange={(e) => setDockingFile(e.target.files?.[0] || null)}
                      className="d2m-input w-full"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block font-medium" style={{ color: 'var(--ink-2)' }}>
                      Reference ligand (<code className="d2m-mono">.sdf / .mol2</code> — required in md mode)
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
                      Or reference isomeric SMILES
                    </span>
                    <input
                      type="text"
                      placeholder="Optional isomeric SMILES"
                      value={refSmiles}
                      onChange={(e) => setRefSmiles(e.target.value)}
                      className="d2m-input d2m-mono w-full"
                    />
                  </label>

                  <label className="flex items-center gap-2 font-medium" style={{ color: 'var(--ink-2)' }}>
                    <input
                      type="checkbox"
                      checked={includeHetatm}
                      onChange={(e) => setIncludeHetatm(e.target.checked)}
                    />
                    Retain receptor waters / cofactors (<code className="d2m-mono">--include-hetatm</code>)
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
                {loading ? 'Running dock2md build…' : 'Build complex'}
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
                    <button
                      type="button"
                      onClick={() =>
                        downloadTextFile(result.output_filename || 'complex.pdb', result.complex_pdb || '')
                      }
                      className="d2m-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" /> Download complex PDB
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
            mode="complex"
            pdbData={result?.ok ? result.complex_pdb : null}
            height={490}
            title="Verified 3D Protein–Ligand Complex (Binding Pocket)"
          />
          <CliCommandBox command={result?.cli_command} stdout={result?.stdout} stderr={result?.stderr} />
        </div>
      </div>
    </div>
  );
}
