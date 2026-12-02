import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import BackendStatusBar from './BackendStatusBar';
import InputsStep from './workbench/InputsStep';
import ConfigureStep from './workbench/ConfigureStep';
import { ResultsTables, ResultsViewport } from './workbench/ResultsWorkspace';
import {
  createExistingDockingJob,
  fetchJobComplex,
  fetchJobStatus,
  postValidateConfigFormData,
} from '../lib/api';
import type { ExistingDockingResponse, JobStatusResponse, ValidateConfigResponse } from '../lib/types';
import {
  BUNDLED_SAMPLE_BY_MODE,
  createDefaultConfigForMode,
  evaluateContractWarnings,
  type DataSource,
  type InputMode,
  type UploadSlotState,
  type WorkflowConfigState,
} from '../lib/workflowContract';
import { buildWorkflowYaml } from '../lib/workflowYaml';

function createInitialSlots(dataSource: DataSource): UploadSlotState {
  const on = dataSource === 'bundled';
  return {
    dataSource,
    receptorFile: null,
    receptorBundledActive: on,
    dockingFiles: [],
    dockingBundledActive: on,
    ligandFiles: [],
    ligandBundledActive: on,
    complexFiles: [],
    complexBundledActive: on,
    interactionsCsvFile: null,
    interactionsCsvBundledActive: on,
    summaryCsvFile: null,
    summaryCsvBundledActive: on,
    coordinatesCsvFile: null,
    coordinatesCsvBundledActive: on,
    scoresInputFile: null,
    refPoseFile: null,
    refLigandFile: null,
    profileCsvFile: null,
  };
}

function buildYamlFromState(cfg: WorkflowConfigState, slots: UploadSlotState): string {
  const isBundled = slots.dataSource === 'bundled';
  const hasLigands =
    cfg.inputMode === 'docking' && (slots.ligandFiles.length > 0 || (isBundled && slots.ligandBundledActive));
  const hasBundledReceptor = Boolean(
    isBundled && slots.receptorBundledActive && BUNDLED_SAMPLE_BY_MODE[cfg.inputMode].files.receptor
  );
  const hasReceptor = Boolean(slots.receptorFile || hasBundledReceptor);
  const hasScoresInput = cfg.inputMode === 'docking' && Boolean(slots.scoresInputFile);
  return buildWorkflowYaml(cfg, {
    hasLigands,
    hasReceptor,
    hasScoresInput,
    hasRefLigand: Boolean(slots.refLigandFile),
    refPoseFilename: slots.refPoseFile?.name,
    refLigandFilename: slots.refLigandFile?.name,
  });
}

function appendWorkflowFormData(
  fd: FormData,
  cfg: WorkflowConfigState,
  slots: UploadSlotState,
  yamlText: string,
  includeRunOptions: boolean
): void {
  const isBundled = slots.dataSource === 'bundled';
  const sampleMeta = BUNDLED_SAMPLE_BY_MODE[cfg.inputMode];

  fd.append('yaml_text', yamlText);
  fd.append('mode', cfg.inputMode);

  if (includeRunOptions) {
    fd.append('keep_complexes', cfg.keepComplexes ? 'true' : 'false');
  } else {
    fd.append('kind', 'interactions');
  }

  // Pass sample_id whenever the user is in Bundled sample mode and at least one bundled slot is still active;
  // any uploaded file overrides ONLY its own slot on the backend.
  const anyBundledUsed =
    isBundled &&
    ((cfg.inputMode === 'docking' &&
      ((!slots.receptorFile && slots.receptorBundledActive) ||
        (slots.dockingFiles.length === 0 && slots.dockingBundledActive) ||
        (slots.ligandFiles.length === 0 && slots.ligandBundledActive))) ||
      (cfg.inputMode === 'complexes' && slots.complexFiles.length === 0 && slots.complexBundledActive) ||
      (cfg.inputMode === 'interactions_csv' &&
        ((!slots.interactionsCsvFile && slots.interactionsCsvBundledActive) ||
          (!slots.summaryCsvFile && slots.summaryCsvBundledActive) ||
          (!slots.coordinatesCsvFile && slots.coordinatesCsvBundledActive) ||
          (!slots.receptorFile && slots.receptorBundledActive))));

  if (anyBundledUsed) {
    fd.append('sample_id', sampleMeta.sampleId);
  }

  if (cfg.inputMode === 'docking') {
    if (slots.receptorFile) fd.append('receptor_file', slots.receptorFile);
    for (const f of slots.dockingFiles) fd.append('docking_files', f);
    for (const f of slots.ligandFiles) fd.append('ligand_files', f);
    if (slots.scoresInputFile) fd.append('scores_input_file', slots.scoresInputFile);
  } else if (cfg.inputMode === 'complexes') {
    for (const f of slots.complexFiles) fd.append('complex_files', f);
    if (slots.receptorFile) fd.append('receptor_file', slots.receptorFile);
  } else {
    if (slots.interactionsCsvFile) fd.append('interactions_csv_file', slots.interactionsCsvFile);
    if (slots.summaryCsvFile) fd.append('summary_csv_file', slots.summaryCsvFile);
    if (slots.coordinatesCsvFile) fd.append('coordinates_csv_file', slots.coordinatesCsvFile);
    if (slots.receptorFile) fd.append('receptor_file', slots.receptorFile);
  }

  if (slots.refPoseFile) {
    fd.append('reference_pose_file', slots.refPoseFile);
    if (slots.refLigandFile) fd.append('reference_ligand_file', slots.refLigandFile);
  }
  if (slots.profileCsvFile) {
    fd.append('profile_csv_file', slots.profileCsvFile);
  } else if (
    cfg.rankingEnabled &&
    cfg.metrics.interaction_similarity?.enabled &&
    cfg.similaritySource === 'profile_csv' &&
    cfg.profileCsvText.trim()
  ) {
    fd.append('profile_csv_text', cfg.profileCsvText);
  }
}

export default function ExistingDockingPlayground() {
  const [config, setConfig] = useState<WorkflowConfigState>(() => createDefaultConfigForMode('docking'));
  const [slots, setSlots] = useState<UploadSlotState>(() => createInitialSlots('bundled'));
  const [yamlText, setYamlText] = useState<string>(() =>
    buildYamlFromState(createDefaultConfigForMode('docking'), createInitialSlots('bundled'))
  );
  const [rawEdited, setRawEdited] = useState(false);

  const [validating, setValidating] = useState(false);
  const [valResult, setValResult] = useState<ValidateConfigResponse | null>(null);

  const [running, setRunning] = useState(false);
  const [jobProgress, setJobProgress] = useState<JobStatusResponse | null>(null);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [result, setResult] = useState<ExistingDockingResponse | null>(null);

  const [selectedComplexKey, setSelectedComplexKey] = useState<string>('');
  const [complexCache, setComplexCache] = useState<Record<string, string>>({});
  const [loadingComplexKey, setLoadingComplexKey] = useState<string | null>(null);

  // Desktop split ratio (% width of left configuration rail); default 62% gives ranking ample space,
  // while keeping the right 3D preview compact (~38%) and freely resizable via the drag divider or expand toggle.
  const DEFAULT_SPLIT_PCT = 62;
  const [leftPct, setLeftPct] = useState<number>(DEFAULT_SPLIT_PCT);
  const [draggingSplit, setDraggingSplit] = useState<boolean>(false);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);

  const pollAbortRef = useRef<boolean>(false);

  const handleSplitDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    setDraggingSplit(true);
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMove = (ev: PointerEvent) => {
      if (rect.width <= 0) return;
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      setLeftPct(Math.min(74, Math.max(30, Math.round(pct * 10) / 10)));
    };
    const onUp = () => {
      setDraggingSplit(false);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleSplitKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setLeftPct((p) => Math.max(30, p - 3));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setLeftPct((p) => Math.min(74, p + 3));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setLeftPct(DEFAULT_SPLIT_PCT);
    }
  };

  const isPreviewExpanded = leftPct <= 48;
  const handleToggleExpandPreview = () => {
    setLeftPct(isPreviewExpanded ? DEFAULT_SPLIT_PCT : 36);
  };

  useEffect(() => {
    return () => {
      pollAbortRef.current = true;
    };
  }, []);

  const warnings = useMemo(() => evaluateContractWarnings(config, slots), [config, slots]);

  const syncYaml = (nextCfg: WorkflowConfigState, nextSlots: UploadSlotState, force = false) => {
    if (!rawEdited || force) {
      setYamlText(buildYamlFromState(nextCfg, nextSlots));
      if (force) setRawEdited(false);
    }
  };

  const handleModeSwitch = (nextMode: InputMode) => {
    if (nextMode === config.inputMode) return;
    const nextCfg = createDefaultConfigForMode(nextMode);
    const nextSlots = createInitialSlots(slots.dataSource);
    setConfig(nextCfg);
    setSlots(nextSlots);
    setYamlText(buildYamlFromState(nextCfg, nextSlots));
    setRawEdited(false);
    setValResult(null);
    setNetworkError(null);
  };

  const handleDataSourceSwitch = (nextSource: DataSource) => {
    if (nextSource === slots.dataSource) return;
    const on = nextSource === 'bundled';
    const nextSlots: UploadSlotState = {
      ...slots,
      dataSource: nextSource,
      receptorBundledActive: on,
      dockingBundledActive: on,
      ligandBundledActive: on,
      complexBundledActive: on,
      interactionsCsvBundledActive: on,
      summaryCsvBundledActive: on,
      coordinatesCsvBundledActive: on,
    };
    setSlots(nextSlots);
    syncYaml(config, nextSlots);
    setValResult(null);
    setNetworkError(null);
  };

  const handleConfigChange = (nextCfg: WorkflowConfigState) => {
    setConfig(nextCfg);
    setYamlText(buildYamlFromState(nextCfg, slots));
    setRawEdited(false);
    setValResult(null);
  };

  const handleSlotsChange = (patch: Partial<UploadSlotState>) => {
    const nextSlots = { ...slots, ...patch };
    setSlots(nextSlots);
    syncYaml(config, nextSlots);
    setValResult(null);
  };

  const handleInjectFault = (kind: 'mistyped_residue' | 'placeholder' | 'typo_key' | 'complexes_ranking') => {
    let base = buildYamlFromState(config, slots);
    if (kind === 'complexes_ranking') {
      const scoreRankingBlock =
        '\nranking:\n  enabled: true\n  strategy: single\n  primary_metric: docking_score\n  metrics:\n    docking_score: {}\n';
      if (base.includes('\nranking:')) {
        base = base.replace(/\nranking:[\s\S]*?(?=\noutput:)/, scoreRankingBlock);
      } else {
        base = `${base.trimEnd()}\n${scoreRankingBlock}`;
      }
      if (!base.includes('final_ranking_csv:')) {
        base = base.replace(
          'interactions_csv: output/interactions.csv',
          'interactions_csv: output/interactions.csv\n  final_ranking_csv: output/final_ranking.csv'
        );
      }
    } else if (kind === 'mistyped_residue') {
      if ((config.inputMode === 'interactions_csv' || config.inputMode === 'complexes') && !base.includes('receptor:')) {
        base = `receptor: receptor.pdb\n\n${base}`;
      }
      if (base.includes('A:PHE295')) {
        base = base.replace('A:PHE295', 'A:ALA295');
      } else {
        base = base.replace(
          '\nranking:',
          '\nbinding_requirements:\n  enabled: true\n  mode: filter\n  essential_residues:\n    - residue: A:ALA295\n      interaction: hydrogen_bond\n\nranking:'
        );
      }
    } else if (kind === 'placeholder') {
      base = base.replace(
        '\nranking:',
        '\nbinding_requirements:\n  enabled: true\n  mode: filter\n  essential_residues:\n    - residue: A:***\n      interaction: hydrogen_bond\n\nranking:'
      );
    } else if (kind === 'typo_key') {
      if (base.includes('strategy:')) {
        base = base.replace('strategy:', 'stratgey:');
      } else {
        base = base.replace('ranking:\n  enabled: false', 'ranking:\n  enabled: true\n  stratgey: single');
      }
    }
    setYamlText(base);
    setRawEdited(true);
    setValResult(null);
  };

  const handleValidate = async () => {
    setValidating(true);
    setNetworkError(null);
    try {
      const fd = new FormData();
      appendWorkflowFormData(fd, config, slots, yamlText, false);
      const r = await postValidateConfigFormData(fd);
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
      const isBundled = slots.dataSource === 'bundled';
      if (config.inputMode === 'docking') {
        const hasRec = Boolean(slots.receptorFile || (isBundled && slots.receptorBundledActive));
        const hasDock = slots.dockingFiles.length > 0 || (isBundled && slots.dockingBundledActive);
        if (!hasRec || !hasDock) {
          setNetworkError(
            'Upload both a receptor (.pdb/.pdbqt) and at least one docking file or .zip archive (or switch Data Source to Bundled sample).'
          );
          setRunning(false);
          return;
        }
      } else if (config.inputMode === 'complexes') {
        const hasComp = slots.complexFiles.length > 0 || (isBundled && slots.complexBundledActive);
        if (!hasComp) {
          setNetworkError(
            'Upload at least one complex .pdb file or .zip archive (or switch Data Source to Bundled sample).'
          );
          setRunning(false);
          return;
        }
      } else {
        const hasIcsv = Boolean(slots.interactionsCsvFile || (isBundled && slots.interactionsCsvBundledActive));
        const hasScsv = Boolean(slots.summaryCsvFile || (isBundled && slots.summaryCsvBundledActive));
        if (!hasIcsv || !hasScsv) {
          setNetworkError(
            'Upload both interactions.csv and interactions.summary.csv (or switch Data Source to Bundled sample).'
          );
          setRunning(false);
          return;
        }
      }

      const fd = new FormData();
      appendWorkflowFormData(fd, config, slots, yamlText, true);

      const created = await createExistingDockingJob(fd);
      setJobProgress({
        job_id: created.job_id,
        status: created.status,
        poses_completed: 0,
        total_files: slots.dockingFiles.length || slots.complexFiles.length || 1,
        last_log: 'Job accepted by Dock2MD compute worker…',
        elapsed_sec: 0,
      });

      const deadline = Date.now() + 960_000;
      while (!pollAbortRef.current && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 1500));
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

  const activePdb = selectedComplexKey ? complexCache[selectedComplexKey] || null : null;

  const runButtonLabel =
    config.inputMode === 'complexes'
      ? config.rankingEnabled
        ? 'Run PLIP + Rank'
        : 'Run PLIP on Complexes'
      : config.inputMode === 'interactions_csv'
      ? config.rankingEnabled
        ? 'Run CSV Ranking'
        : 'Copy & Verify CSV'
      : config.rankingEnabled
      ? 'Run PLIP + Rank'
      : 'Run PLIP Only';

  return (
    <div>
      <BackendStatusBar />

      {/* Top Mode & Data Source Bar */}
      <div
        className="mb-6 flex flex-wrap items-center justify-between gap-4 pb-4"
        style={{ borderBottom: '1px solid var(--rule)' }}
      >
        <div>
          <div className="d2m-mono mb-1 text-[11px] uppercase tracking-[0.08em]" style={{ color: 'var(--ink-3)' }}>
            Starting point
          </div>
          <div
            className="inline-flex overflow-hidden rounded-[2px] border text-xs"
            style={{ borderColor: 'var(--rule-strong)' }}
          >
            {(
              [
                ['docking', 'Docking Poses'],
                ['complexes', 'Pre-built Complexes'],
                ['interactions_csv', 'Interactions CSV'],
              ] as const
            ).map(([m, label], idx) => (
              <button
                key={m}
                type="button"
                onClick={() => handleModeSwitch(m)}
                className={`px-3 py-1.5 font-medium transition ${idx > 0 ? 'border-l' : ''}`}
                style={
                  config.inputMode === m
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
                  slots.dataSource === src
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

      {/* Desktop Resizable Split-Pane: Wide Left Config Rail (62% default) + Draggable Handle + Compact Right 3D Preview (38% default) */}
      <div
        ref={splitContainerRef}
        className="d2m-split-layout"
        style={{ ['--split-left' as string]: `${leftPct}%` }}
      >
        <div className="d2m-split-left space-y-4">
          <div className="d2m-panel px-4 py-4">
            <InputsStep config={config} slots={slots} onSlotsChange={handleSlotsChange} />

            <ConfigureStep
              config={config}
              slots={slots}
              yamlText={yamlText}
              rawEdited={rawEdited}
              warnings={warnings}
              onConfigChange={handleConfigChange}
              onSlotsChange={handleSlotsChange}
              onYamlChange={(next) => {
                setYamlText(next);
                setRawEdited(true);
                setValResult(null);
              }}
              onResetYamlToGui={() => {
                setYamlText(buildYamlFromState(config, slots));
                setRawEdited(false);
                setValResult(null);
              }}
              onInjectFault={handleInjectFault}
            />

            {/* Step 3 · Run Action Bar */}
            <section aria-label="Step 3 Run" className="pt-4">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 className="d2m-serif m-0 text-[1.1rem]" style={{ color: 'var(--ink)' }}>
                  3 · Run
                </h2>
                <span className="d2m-mono text-[11px]" style={{ color: 'var(--ink-3)' }}>
                  dock2md interactions --config
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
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
                  {runButtonLabel}
                </button>
              </div>
            </section>
          </div>

          {valResult && (
            <div
              className="d2m-panel border-l-[3px] px-3.5 py-2.5 text-xs"
              style={{
                borderLeftColor: valResult.ok ? 'var(--ok)' : 'var(--refused)',
                backgroundColor: valResult.ok ? 'var(--surface)' : 'var(--refused-wash)',
              }}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold" style={{ color: valResult.ok ? 'var(--ok)' : 'var(--refused)' }}>
                  ● {valResult.ok ? 'validate-config passed' : 'validate-config refused (load-time)'}
                </span>
                <span className="d2m-mono text-[11px]" style={{ color: 'var(--ink-3)' }}>
                  {valResult.elapsed_sec} s
                </span>
              </div>
              <p className="d2m-mono mt-1 mb-0 whitespace-pre-wrap text-[11.5px]" style={{ color: 'var(--ink-2)' }}>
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

        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize configuration and 3D preview panels"
          aria-valuemin={30}
          aria-valuemax={74}
          aria-valuenow={Math.round(leftPct)}
          tabIndex={0}
          title="Drag left or right to resize panels · Double-click to reset"
          data-dragging={draggingSplit ? 'true' : 'false'}
          onPointerDown={handleSplitDragStart}
          onDoubleClick={() => setLeftPct(DEFAULT_SPLIT_PCT)}
          onKeyDown={handleSplitKeyDown}
          className="d2m-split-handle"
        >
          <span className="d2m-split-handle-grip" />
        </div>

        <div className="d2m-split-right">
          <ResultsViewport
            running={running}
            jobProgress={jobProgress}
            result={result}
            allComplexKeys={allComplexKeys}
            selectedComplexKey={selectedComplexKey}
            loadingComplexKey={loadingComplexKey}
            activePdb={activePdb}
            onSelectComplex={(k) => void selectComplex(k)}
            isPreviewExpanded={isPreviewExpanded}
            onToggleExpandPreview={handleToggleExpandPreview}
          />
        </div>
      </div>

      {/* Full-width Scientific Results Tables (no cramped inner scrollbars) */}
      {result?.ok && (
        <ResultsTables
          result={result}
          allComplexKeys={allComplexKeys}
          selectedComplexKey={selectedComplexKey}
          onSelectComplex={(k) => void selectComplex(k)}
        />
      )}
    </div>
  );
}
