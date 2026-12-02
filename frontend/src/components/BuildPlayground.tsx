import React, { useEffect, useRef, useState } from 'react';
import { Archive, Download, Loader2 } from 'lucide-react';
import BackendStatusBar from './BackendStatusBar';
import CliCommandBox from './CliCommandBox';
import Viewer3D from './Viewer3D';
import FileSlotRow from './workbench/FileSlotRow';
import {
  createBatchBuildJob,
  downloadTextFile,
  fetchJobComplex,
  fetchJobStatus,
  getJobZipUrl,
  postBuild,
} from '../lib/api';
import type { BatchBuildResponse, BatchFailedItem, BuildResponse, JobStatusResponse } from '../lib/types';

function formatBatchItem(item: BatchFailedItem | string): string {
  if (typeof item === 'string') return item;
  return `${item.file}${item.pose ? ` (pose ${item.pose})` : ''}: ${item.reason}`;
}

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

const BULK_DEMO_PRESET = {
  id: 'ache_bulk_demo',
  shortLabel: 'AChE bulk demo (1 pass + 1 stereo refusal)',
  receptorFile: 'ache_receptor.pdb',
  dockingFilesLabel: 'donepezil_clean.pdbqt, donepezil_inverted.pdbqt',
  refFilesLabel: 'donepezil_clean.sdf, donepezil_inverted.sdf',
  note: 'Runs dock2md batch --mode md on 2 compounds: clean Donepezil builds cleanly while the inverted enantiomer is refused per-compound without aborting the batch.',
};

export default function BuildPlayground() {
  const [runScope, setRunScope] = useState<'single' | 'bulk'>('single');
  const [dataSource, setDataSource] = useState<'bundled' | 'upload'>('bundled');
  const [selectedPresetId, setSelectedPresetId] = useState<string>(PRESETS[0].id);
  const [mode, setMode] = useState<'md' | 'visualization' | 'auto'>('md');
  const [engine, setEngine] = useState<string>('vina');
  const [pose, setPose] = useState<string>('1');
  const [bulkPose, setBulkPose] = useState<string>('1');
  const [includeHetatm, setIncludeHetatm] = useState<boolean>(false);

  // Single-mode file state
  const [receptorFile, setReceptorFile] = useState<File | null>(null);
  const [receptorBundledActive, setReceptorBundledActive] = useState<boolean>(true);
  const [dockingFile, setDockingFile] = useState<File | null>(null);
  const [dockingBundledActive, setDockingBundledActive] = useState<boolean>(true);
  const [refFile, setRefFile] = useState<File | null>(null);
  const [refBundledActive, setRefBundledActive] = useState<boolean>(true);
  const [refSmiles, setRefSmiles] = useState<string>('');

  // Bulk-mode file state
  const [bulkDockingFiles, setBulkDockingFiles] = useState<File[]>([]);
  const [bulkDockingBundledActive, setBulkDockingBundledActive] = useState<boolean>(true);
  const [bulkRefFiles, setBulkRefFiles] = useState<File[]>([]);
  const [bulkRefBundledActive, setBulkRefBundledActive] = useState<boolean>(true);

  const [loading, setLoading] = useState(false);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [result, setResult] = useState<BuildResponse | null>(null);

  // Bulk job state
  const [batchProgress, setBatchProgress] = useState<JobStatusResponse<BatchBuildResponse> | null>(null);
  const [batchResult, setBatchResult] = useState<BatchBuildResponse | null>(null);
  const [selectedBulkStem, setSelectedBulkStem] = useState<string>('');
  const [bulkPdbCache, setBulkPdbCache] = useState<Record<string, string>>({});
  const [loadingBulkStem, setLoadingBulkStem] = useState<string | null>(null);
  const pollAbortRef = useRef<boolean>(false);

  useEffect(() => {
    return () => {
      pollAbortRef.current = true;
    };
  }, []);

  const activePreset = PRESETS.find((p) => p.id === selectedPresetId) || PRESETS[0];
  const isBundled = dataSource === 'bundled';
  const isBulk = runScope === 'bulk';

  const handleScopeSwitch = (next: 'single' | 'bulk') => {
    if (next === runScope) return;
    setRunScope(next);
    if (next === 'single' && engine === 'glide') {
      setEngine('vina');
    }
    setNetworkError(null);
  };

  const handleDataSourceSwitch = (next: 'bundled' | 'upload') => {
    setDataSource(next);
    const on = next === 'bundled';
    setReceptorBundledActive(on);
    setDockingBundledActive(on);
    setRefBundledActive(on);
    setBulkDockingBundledActive(on);
    setBulkRefBundledActive(on);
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

  const handleSelectBulkDemo = () => {
    setDataSource('bundled');
    setReceptorFile(null);
    setBulkDockingFiles([]);
    setBulkRefFiles([]);
    setReceptorBundledActive(true);
    setBulkDockingBundledActive(true);
    setBulkRefBundledActive(true);
    setMode('md');
    setEngine('vina');
    setBulkPose('1');
    setNetworkError(null);
  };

  const handleRunSingle = async () => {
    setLoading(true);
    setNetworkError(null);
    try {
      const usingBundledRec = isBundled && receptorBundledActive && !receptorFile;
      const usingBundledDock = isBundled && dockingBundledActive && !dockingFile;
      const usingBundledRef = Boolean(
        isBundled && refBundledActive && activePreset.refFile && !refFile && !refSmiles.trim()
      );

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

  const handleRunBulk = async () => {
    pollAbortRef.current = false;
    setLoading(true);
    setNetworkError(null);
    setBatchProgress(null);

    try {
      const usingBundledRec = isBundled && receptorBundledActive && !receptorFile;
      const usingBundledDock = isBundled && bulkDockingBundledActive && bulkDockingFiles.length === 0;
      const usingBundledRef = isBundled && bulkRefBundledActive && bulkRefFiles.length === 0;

      if (!receptorFile && !usingBundledRec) {
        setNetworkError('Upload a receptor structure (.pdb/.pdbqt) or switch Data Source to Bundled sample.');
        setLoading(false);
        return;
      }
      if (bulkDockingFiles.length === 0 && !usingBundledDock) {
        setNetworkError('Upload docking pose file(s), a local folder, or a .zip archive (or use the bundled demo).');
        setLoading(false);
        return;
      }

      const fd = new FormData();
      const anyBundled = usingBundledRec || usingBundledDock || usingBundledRef;
      if (anyBundled) {
        fd.append('sample_id', BULK_DEMO_PRESET.id);
        if (!usingBundledRef && bulkRefFiles.length === 0) {
          fd.append('omit_sample_reference', 'true');
        }
      }
      if (receptorFile) fd.append('receptor_file', receptorFile);
      for (const f of bulkDockingFiles) fd.append('docking_files', f);
      for (const f of bulkRefFiles) fd.append('ligand_files', f);
      fd.append('mode', mode);
      fd.append('engine', engine);
      fd.append('pose', bulkPose.trim() || '1');
      fd.append('include_hetatm', String(includeHetatm));

      const created = await createBatchBuildJob(fd);
      setBatchProgress({
        job_id: created.job_id,
        status: created.status,
        poses_completed: 0,
        total_files: bulkDockingFiles.length || 2,
        last_log: 'Bulk build job accepted by Dock2MD compute worker…',
        elapsed_sec: 0,
      });

      const deadline = Date.now() + 960_000;
      while (!pollAbortRef.current && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 1500));
        if (pollAbortRef.current) return;
        const st = await fetchJobStatus<BatchBuildResponse>(created.job_id);
        setBatchProgress(st);

        if (st.status === 'done' && st.result) {
          const res = st.result;
          setBatchResult(res);
          const nextCache: Record<string, string> = {};
          let initialStem = '';
          const complexes = res.built_complexes ?? [];
          if (res.preview_pdb) {
            const matched = complexes.find((c) => c.filename === res.preview_filename);
            initialStem = matched?.stem || complexes[0]?.stem || res.preview_filename || 'preview';
            nextCache[initialStem] = res.preview_pdb;
          } else if (complexes.length > 0) {
            initialStem = complexes[0].stem;
          }
          setBulkPdbCache(nextCache);
          setSelectedBulkStem(initialStem);
          setLoading(false);
          return;
        }
        if (st.status === 'error') {
          setNetworkError(st.error || 'Background batch build job failed with an internal error.');
          setLoading(false);
          return;
        }
      }
      if (!pollAbortRef.current) {
        setNetworkError('Job exceeded web polling window (16 minutes). Try fewer files or run locally via CLI.');
      }
    } catch (e) {
      setNetworkError(e instanceof Error ? e.message : 'Batch build request failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleInspectBulkComplex = async (stem: string) => {
    setSelectedBulkStem(stem);
    if (!stem || bulkPdbCache[stem] || !batchResult?.job_id) return;
    setLoadingBulkStem(stem);
    try {
      const fetched = await fetchJobComplex(batchResult.job_id, stem);
      setBulkPdbCache((prev) => ({ ...prev, [stem]: fetched.pdb, [fetched.key]: fetched.pdb }));
    } catch (e) {
      setNetworkError(e instanceof Error ? e.message : `Could not fetch 3D complex '${stem}'.`);
    } finally {
      setLoadingBulkStem(null);
    }
  };

  const activeViewerPdb = isBulk
    ? selectedBulkStem
      ? bulkPdbCache[selectedBulkStem] || null
      : batchResult?.preview_pdb || null
    : result?.ok
    ? result.complex_pdb
    : null;

  const activeViewerTitle = isBulk
    ? selectedBulkStem
      ? `Verified 3D Complex · ${selectedBulkStem}`
      : 'Verified 3D Protein–Ligand Complex (Batch Preview)'
    : 'Verified 3D Protein–Ligand Complex (Binding Pocket)';

  const activeCli = isBulk ? batchResult : result;

  return (
    <div>
      <BackendStatusBar />

      {/* Explicit Top Scope, Build Mode & Data Source Bar */}
      <div
        className="mb-6 flex flex-wrap items-center justify-between gap-4 pb-4"
        style={{ borderBottom: '1px solid var(--rule)' }}
      >
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <div className="d2m-mono mb-1 text-[11px] uppercase tracking-[0.08em]" style={{ color: 'var(--ink-3)' }}>
              Workflow
            </div>
            <div
              className="inline-flex overflow-hidden rounded-[2px] border text-xs"
              style={{ borderColor: 'var(--rule-strong)' }}
            >
              {(
                [
                  ['single', 'Single (dock2md build)'],
                  ['bulk', 'Bulk (dock2md batch)'],
                ] as const
              ).map(([scope, label], idx) => (
                <button
                  key={scope}
                  type="button"
                  onClick={() => handleScopeSwitch(scope)}
                  className={`px-3 py-1.5 font-medium transition ${idx > 0 ? 'border-l' : ''}`}
                  style={
                    runScope === scope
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
                  {isBulk ? '≤60 files · ≤100 complexes · ≤25 MB' : 'Drop or pick files · ≤4 MB'}
                </span>
              </div>

              {!isBulk && isBundled && (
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

              {isBulk && isBundled && (
                <div className="mb-2.5 flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={handleSelectBulkDemo}
                    className="rounded-[2px] border px-2 py-1 text-[11.5px] font-medium transition"
                    style={{
                      backgroundColor: 'var(--accent-wash)',
                      borderColor: 'var(--accent)',
                      color: 'var(--accent)',
                    }}
                    title={BULK_DEMO_PRESET.note}
                  >
                    <span className="mr-1" style={{ color: 'var(--ok)' }}>
                      ●
                    </span>
                    {BULK_DEMO_PRESET.shortLabel}
                  </button>
                </div>
              )}

              <div style={{ borderTop: '1px solid var(--rule-strong)' }}>
                <FileSlotRow
                  label="Receptor structure"
                  meta=".pdb, .pdbqt (-r)"
                  required
                  accept=".pdb,.pdbqt"
                  uploadedFiles={receptorFile ? [receptorFile] : []}
                  bundledLabel={
                    isBundled && receptorBundledActive
                      ? isBulk
                        ? BULK_DEMO_PRESET.receptorFile
                        : activePreset.receptorFile
                      : null
                  }
                  onPickFiles={(files) => setReceptorFile(files[0] || null)}
                  onClearUploaded={() => setReceptorFile(null)}
                  onDismissBundled={() => setReceptorBundledActive(false)}
                  onRestoreBundled={() => setReceptorBundledActive(true)}
                  canRestoreBundled={isBundled && !receptorBundledActive}
                />

                {!isBulk ? (
                  <>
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
                      canRestoreBundled={Boolean(
                        isBundled && !refBundledActive && activePreset.refFile && !refSmiles.trim()
                      )}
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
                  </>
                ) : (
                  <>
                    <FileSlotRow
                      label="Docking poses (files, folder, or .zip)"
                      meta=".pdbqt, .sdf, .sd, .mol2, .dlg, .mae, .maegz, .pdb, .zip (-d)"
                      required
                      accept=".pdbqt,.sdf,.sd,.mol2,.dlg,.mae,.maegz,.pdb,.zip"
                      multiple
                      allowDirectory
                      uploadedFiles={bulkDockingFiles}
                      bundledLabel={isBundled && bulkDockingBundledActive ? BULK_DEMO_PRESET.dockingFilesLabel : null}
                      onPickFiles={(files) => setBulkDockingFiles(files)}
                      onClearUploaded={() => setBulkDockingFiles([])}
                      onDismissBundled={() => setBulkDockingBundledActive(false)}
                      onRestoreBundled={() => setBulkDockingBundledActive(true)}
                      canRestoreBundled={isBundled && !bulkDockingBundledActive}
                    />

                    <FileSlotRow
                      label="Reference ligands (files, folder, or .zip)"
                      meta=".sdf, .sd, .mol, .mol2, .zip (-l) · matched by filename stem"
                      required={mode === 'md'}
                      accept=".sdf,.sd,.mol,.mol2,.zip"
                      multiple
                      allowDirectory
                      uploadedFiles={bulkRefFiles}
                      bundledLabel={isBundled && bulkRefBundledActive ? BULK_DEMO_PRESET.refFilesLabel : null}
                      onPickFiles={(files) => setBulkRefFiles(files)}
                      onClearUploaded={() => setBulkRefFiles([])}
                      onDismissBundled={() => setBulkRefBundledActive(false)}
                      onRestoreBundled={() => setBulkRefBundledActive(true)}
                      canRestoreBundled={isBundled && !bulkRefBundledActive}
                    />
                  </>
                )}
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
                      {isBulk && <option value="glide">glide</option>}
                      <option value="gold">gold</option>
                      <option value="generic">generic</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block font-medium" style={{ color: 'var(--ink-2)' }}>
                      {isBulk ? 'Pose(s)' : 'Pose #'}
                    </span>
                    {isBulk ? (
                      <input
                        type="text"
                        placeholder="1 or 1-3"
                        value={bulkPose}
                        onChange={(e) => setBulkPose(e.target.value)}
                        className="d2m-input d2m-mono w-full"
                      />
                    ) : (
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={pose}
                        onChange={(e) => setPose(e.target.value)}
                        className="d2m-input d2m-mono w-full"
                      />
                    )}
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
                  {isBulk ? 'dock2md batch' : 'dock2md build'}
                </span>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => void (isBulk ? handleRunBulk() : handleRunSingle())}
                className="d2m-btn-primary inline-flex w-full items-center justify-center gap-2 px-4 py-2 text-sm"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {loading
                  ? isBulk
                    ? 'Running dock2md batch…'
                    : 'Running dock2md build…'
                  : isBulk
                  ? 'Build complexes (batch)'
                  : 'Build complex'}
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

          {/* Live batch progress bar */}
          {isBulk && loading && batchProgress && (
            <div className="d2m-panel overflow-hidden">
              <div className="h-[2px] w-full" style={{ backgroundColor: 'var(--raised)' }}>
                <div className="h-full w-2/3 animate-pulse" style={{ backgroundColor: 'var(--accent)' }} />
              </div>
              <div className="d2m-mono flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs">
                <span style={{ color: 'var(--ink)' }}>
                  ● {batchProgress.status === 'queued' ? 'Queued' : 'Building complexes'}
                  {batchProgress.poses_completed > 0 ? ` · ${batchProgress.poses_completed} done` : ''} ·{' '}
                  {batchProgress.elapsed_sec.toFixed(1)} s
                </span>
                <span
                  className="max-w-full truncate text-[11.5px]"
                  style={{ color: 'var(--ink-3)' }}
                  title={batchProgress.last_log}
                >
                  {batchProgress.last_log}
                </span>
              </div>
            </div>
          )}

          {/* Single-mode result panel */}
          {!isBulk && result && (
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

          {/* Bulk-mode summary & refused list */}
          {isBulk && batchResult && (() => {
            const builtCount = batchResult.built_count ?? 0;
            const failedCount = batchResult.failed_count ?? 0;
            const failedItems = batchResult.failed_items ?? [];
            const skippedItems = batchResult.skipped_items ?? [];
            const elapsedText =
              typeof batchResult.elapsed_sec === 'number' ? batchResult.elapsed_sec.toFixed(1) : '0.0';
            return (
              <div
                className="d2m-panel border-l-[3px] p-4 text-xs"
                style={{
                  borderLeftColor: builtCount > 0 ? 'var(--ok)' : 'var(--refused)',
                  backgroundColor: builtCount > 0 ? 'var(--surface)' : 'var(--refused-wash)',
                }}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className="text-[13px] font-semibold"
                    style={{ color: builtCount > 0 ? 'var(--ok)' : 'var(--refused)' }}
                  >
                    ●{' '}
                    {builtCount > 0
                      ? `Batch complete (${builtCount} built${
                          failedCount > 0 ? `, ${failedCount} refused` : ''
                        })`
                      : `Batch refused (exit ${batchResult.returncode})`}
                  </span>
                  <span className="d2m-mono text-xs" style={{ color: 'var(--ink-3)' }}>
                    {elapsedText} s
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-3 border-y py-2.5" style={{ borderColor: 'var(--rule)' }}>
                  <div>
                    <div className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                      Built
                    </div>
                    <div className="d2m-mono mt-0.5 text-sm font-semibold" style={{ color: 'var(--ok)' }}>
                      {builtCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                      Refused / Failed
                    </div>
                    <div
                      className="d2m-mono mt-0.5 text-sm font-semibold"
                      style={{ color: failedCount > 0 ? 'var(--refused)' : 'var(--ink-2)' }}
                    >
                      {failedCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px]" style={{ color: 'var(--ink-3)' }}>
                      Elapsed
                    </div>
                    <div className="d2m-mono mt-0.5 text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                      {elapsedText} s
                    </div>
                  </div>
                </div>

                {batchResult.job_id && batchResult.has_zip && builtCount > 0 && (
                  <div className="mt-3 space-y-1.5">
                    <a
                      href={getJobZipUrl(batchResult.job_id)}
                      download={`dock2md_batch_complexes_${batchResult.job_id}.zip`}
                      className="d2m-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs no-underline"
                    >
                      <Archive className="h-3.5 w-3.5" /> Download MD-ready ZIP
                    </a>
                    <p className="m-0 text-[11px] leading-snug" style={{ color: 'var(--ink-3)' }}>
                      Includes verified <code className="d2m-mono">complexes/*.pdb</code> and{' '}
                      <code className="d2m-mono">batch_manifest.csv</code> with SHA-256 checksums.
                    </p>
                  </div>
                )}

                {!batchResult.ok && batchResult.error && builtCount === 0 && (
                  <div className="mt-2.5 space-y-1.5 leading-relaxed" style={{ color: 'var(--ink)' }}>
                    <p className="m-0 font-semibold">{batchResult.error}</p>
                    {batchResult.suggestion && (
                      <p className="m-0" style={{ color: 'var(--ink-2)' }}>
                        <strong style={{ color: 'var(--ink)' }}>Suggestion:</strong> {batchResult.suggestion}
                      </p>
                    )}
                  </div>
                )}

                {failedItems.length > 0 && (
                  <div
                    className="mt-3 border-l-[3px] px-3 py-2 text-xs"
                    style={{
                      borderLeftColor: 'var(--refused)',
                      backgroundColor: 'var(--refused-wash)',
                      color: 'var(--ink)',
                    }}
                  >
                    <div className="font-semibold" style={{ color: 'var(--refused)' }}>
                      Refused / Failed ({failedItems.length})
                    </div>
                    <ul className="d2m-mono mt-1 mb-0 list-disc space-y-1 pl-4 text-[11.5px]">
                      {failedItems.map((item, idx) => (
                        <li key={idx} className="break-words">
                          {formatBatchItem(item)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {skippedItems.length > 0 && (
                  <div
                    className="mt-3 border-l-[3px] px-3 py-2 text-xs"
                    style={{
                      borderLeftColor: 'var(--rule-strong)',
                      backgroundColor: 'var(--raised)',
                      color: 'var(--ink)',
                    }}
                  >
                    <div className="font-semibold" style={{ color: 'var(--ink-2)' }}>
                      Skipped ({skippedItems.length})
                    </div>
                    <ul className="d2m-mono mt-1 mb-0 list-disc space-y-1 pl-4 text-[11.5px]">
                      {skippedItems.map((item, idx) => (
                        <li key={idx} className="break-words">
                          {formatBatchItem(item)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        <div className="space-y-4 lg:col-span-7">
          <Viewer3D
            mode="complex"
            pdbData={activeViewerPdb}
            height={490}
            resizableHeight
            title={activeViewerTitle}
          />

          {/* Interactive Built Complexes table in Bulk mode */}
          {isBulk && batchResult && (batchResult.built_complexes ?? []).length > 0 && (
            <div className="d2m-panel overflow-hidden">
              <div
                className="flex flex-wrap items-baseline justify-between gap-2 px-3.5 py-2"
                style={{ borderBottom: '1px solid var(--rule)' }}
              >
                <span className="text-xs font-semibold" style={{ color: 'var(--ink)' }}>
                  Built Complexes ({(batchResult.built_complexes ?? []).length})
                </span>
                <span className="d2m-mono text-[11px]" style={{ color: 'var(--ink-3)' }}>
                  Click Inspect 3D to load any complex
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-[12px]">
                  <thead style={{ backgroundColor: 'var(--paper)', borderBottom: '1px solid var(--rule-strong)' }}>
                    <tr style={{ color: 'var(--ink)' }}>
                      <th className="px-3 py-1.5 font-semibold">Filename</th>
                      <th className="num px-3 py-1.5 font-semibold">Protein</th>
                      <th className="num px-3 py-1.5 font-semibold">Ligand</th>
                      <th className="px-3 py-1.5 font-semibold">SHA-256</th>
                      <th className="px-3 py-1.5 text-right font-semibold">3D</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(batchResult.built_complexes ?? []).map((c) => {
                      const isSelected = selectedBulkStem === c.stem;
                      const isLoadingThis = loadingBulkStem === c.stem;
                      return (
                        <tr
                          key={c.stem}
                          style={{
                            borderBottom: '1px solid var(--rule)',
                            backgroundColor: isSelected ? 'var(--accent-wash)' : 'transparent',
                            boxShadow: isSelected ? 'inset 2px 0 0 var(--accent)' : undefined,
                          }}
                        >
                          <td className="d2m-mono px-3 py-1.5 font-medium" style={{ color: 'var(--ink)' }}>
                            {c.filename}
                          </td>
                          <td className="num px-3 py-1.5" style={{ color: 'var(--ink-2)' }}>
                            {c.protein_atoms.toLocaleString()}
                          </td>
                          <td className="num px-3 py-1.5" style={{ color: 'var(--ink-2)' }}>
                            {c.ligand_atoms}
                          </td>
                          <td className="d2m-mono px-3 py-1.5 text-[11px]" style={{ color: 'var(--ink-3)' }} title={c.sha256}>
                            {c.sha256 ? `${c.sha256.slice(0, 12)}…` : '—'}
                          </td>
                          <td className="px-3 py-1.5 text-right">
                            <button
                              type="button"
                              disabled={isLoadingThis}
                              onClick={() => void handleInspectBulkComplex(c.stem)}
                              className="font-medium underline underline-offset-4"
                              style={{ color: 'var(--accent)' }}
                            >
                              {isLoadingThis ? 'Loading…' : isSelected ? 'Viewing' : 'Inspect 3D'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <CliCommandBox command={activeCli?.cli_command} stdout={activeCli?.stdout} stderr={activeCli?.stderr} />
        </div>
      </div>
    </div>
  );
}
