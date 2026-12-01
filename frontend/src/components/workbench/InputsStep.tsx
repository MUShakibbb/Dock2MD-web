import React, { useRef, useState } from 'react';
import { Upload, X } from 'lucide-react';
import {
  BUNDLED_SAMPLE_BY_MODE,
  needsReceptorInCsvMode,
  type UploadSlotState,
  type WorkflowConfigState,
} from '../../lib/workflowContract';

interface Props {
  config: WorkflowConfigState;
  slots: UploadSlotState;
  onSlotsChange: (patch: Partial<UploadSlotState>) => void;
}

interface SlotRowProps {
  label: string;
  meta: string;
  required?: boolean;
  accept: string;
  multiple?: boolean;
  uploadedFiles: File[];
  bundledLabel?: string | null;
  onPickFiles: (files: File[]) => void;
  onClearUploaded: () => void;
  onDismissBundled?: () => void;
  onRestoreBundled?: () => void;
  canRestoreBundled?: boolean;
}

function SlotRow({
  label,
  meta,
  required,
  accept,
  multiple,
  uploadedFiles,
  bundledLabel,
  onPickFiles,
  onClearUploaded,
  onDismissBundled,
  onRestoreBundled,
  canRestoreBundled,
}: SlotRowProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const hasUploaded = uploadedFiles.length > 0;
  const hasBundled = !hasUploaded && Boolean(bundledLabel);

  const handleFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    onPickFiles(Array.from(list));
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
      className="flex flex-wrap items-center justify-between gap-2 py-2.5 transition-colors"
      style={{
        borderBottom: '1px solid var(--rule)',
        backgroundColor: dragging ? 'var(--accent-wash)' : 'transparent',
      }}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-1.5 text-[13px]">
          <span className="font-medium" style={{ color: 'var(--ink)' }}>
            {label}
          </span>
          <span className="d2m-mono text-[11px]" style={{ color: required ? 'var(--ink-2)' : 'var(--ink-3)' }}>
            {required ? 'required' : 'optional'}
          </span>
        </div>
        <div className="d2m-mono mt-0.5 text-[11.5px]" style={{ color: 'var(--ink-3)' }}>
          {meta}
        </div>

        {/* Active file chip(s) */}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {hasUploaded && (
            <span
              className="d2m-mono inline-flex max-w-full items-center gap-1.5 rounded-[2px] border px-2 py-0.5 text-[11.5px]"
              style={{
                borderColor: 'var(--accent)',
                backgroundColor: 'var(--accent-wash)',
                color: 'var(--accent)',
              }}
            >
              <span className="truncate">
                {uploadedFiles.length === 1
                  ? uploadedFiles[0].name
                  : `${uploadedFiles.length} files (${uploadedFiles[0].name} +${uploadedFiles.length - 1})`}
              </span>
              <button
                type="button"
                aria-label={`Remove uploaded ${label}`}
                onClick={() => {
                  if (inputRef.current) inputRef.current.value = '';
                  onClearUploaded();
                }}
                className="inline-flex items-center hover:opacity-75"
                style={{ color: 'var(--accent)' }}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          )}

          {hasBundled && (
            <span
              className="d2m-mono inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-0.5 text-[11.5px]"
              style={{
                borderColor: 'var(--rule-strong)',
                backgroundColor: 'var(--raised)',
                color: 'var(--ink-2)',
              }}
            >
              <span>{bundledLabel}</span>
              <span style={{ color: 'var(--ink-3)' }}>(bundled)</span>
              {onDismissBundled && (
                <button
                  type="button"
                  aria-label={`Clear bundled ${label}`}
                  onClick={onDismissBundled}
                  className="inline-flex items-center hover:opacity-75"
                  style={{ color: 'var(--ink-3)' }}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </span>
          )}

          {!hasUploaded && !hasBundled && (
            <span className="text-xs" style={{ color: 'var(--ink-3)' }}>
              No file selected
              {canRestoreBundled && onRestoreBundled && (
                <>
                  {' · '}
                  <button
                    type="button"
                    onClick={onRestoreBundled}
                    className="underline underline-offset-2"
                    style={{ color: 'var(--accent)' }}
                  >
                    restore sample
                  </button>
                </>
              )}
            </span>
          )}
        </div>
      </div>

      <div className="shrink-0">
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={(e) => handleFiles(e.target.files)}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="d2m-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1 text-xs"
        >
          <Upload className="h-3 w-3" />
          {hasUploaded || hasBundled ? 'Replace' : 'Choose'}
        </button>
      </div>
    </div>
  );
}

export default function InputsStep({ config, slots, onSlotsChange }: Props) {
  const sampleMeta = BUNDLED_SAMPLE_BY_MODE[config.inputMode];
  const isBundled = slots.dataSource === 'bundled';
  const showCsvReceptor =
    config.inputMode === 'interactions_csv' &&
    (needsReceptorInCsvMode(config) ||
      Boolean(slots.receptorFile) ||
      (isBundled && slots.receptorBundledActive));

  return (
    <section aria-label="Step 1 Inputs">
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h2 className="d2m-serif m-0 text-[1.1rem]" style={{ color: 'var(--ink)' }}>
          1 · Inputs
        </h2>
        <span className="d2m-mono text-[11px]" style={{ color: 'var(--ink-3)' }}>
          {isBundled ? sampleMeta.label : 'Drop or pick files · ≤25 MB'}
        </span>
      </div>

      <div style={{ borderTop: '1px solid var(--rule-strong)' }}>
        {config.inputMode === 'docking' && (
          <>
            <SlotRow
              label="Receptor structure"
              meta=".pdb, .pdbqt"
              required
              accept=".pdb,.pdbqt"
              uploadedFiles={slots.receptorFile ? [slots.receptorFile] : []}
              bundledLabel={isBundled && slots.receptorBundledActive ? sampleMeta.files.receptor : null}
              onPickFiles={(files) => onSlotsChange({ receptorFile: files[0] || null })}
              onClearUploaded={() => onSlotsChange({ receptorFile: null })}
              onDismissBundled={() => onSlotsChange({ receptorBundledActive: false })}
              onRestoreBundled={() => onSlotsChange({ receptorBundledActive: true })}
              canRestoreBundled={isBundled && !slots.receptorBundledActive}
            />
            <SlotRow
              label="Docking file(s) or archive"
              meta=".pdbqt, .sdf, .sd, .mol2, .dlg, .mae, .maegz, .pdb, .zip (≤150 poses)"
              required
              accept=".pdbqt,.sdf,.sd,.mol2,.dlg,.mae,.maegz,.pdb,.zip"
              multiple
              uploadedFiles={slots.dockingFiles}
              bundledLabel={isBundled && slots.dockingBundledActive ? sampleMeta.files.docking : null}
              onPickFiles={(files) => onSlotsChange({ dockingFiles: files })}
              onClearUploaded={() => onSlotsChange({ dockingFiles: [] })}
              onDismissBundled={() => onSlotsChange({ dockingBundledActive: false })}
              onRestoreBundled={() => onSlotsChange({ dockingBundledActive: true })}
              canRestoreBundled={isBundled && !slots.dockingBundledActive}
            />
            <SlotRow
              label="Reference ligand(s)"
              meta=".sdf, .sd, .mol, .mol2, .zip · matched by filename stem"
              accept=".sdf,.sd,.mol,.mol2,.zip"
              multiple
              uploadedFiles={slots.ligandFiles}
              bundledLabel={isBundled && slots.ligandBundledActive ? sampleMeta.files.ligands : null}
              onPickFiles={(files) => onSlotsChange({ ligandFiles: files })}
              onClearUploaded={() => onSlotsChange({ ligandFiles: [] })}
              onDismissBundled={() => onSlotsChange({ ligandBundledActive: false })}
              onRestoreBundled={() => onSlotsChange({ ligandBundledActive: true })}
              canRestoreBundled={isBundled && !slots.ligandBundledActive}
            />
          </>
        )}

        {config.inputMode === 'complexes' && (
          <SlotRow
            label="Pre-built complex PDB(s) or archive"
            meta=".pdb, .zip · one complex per file (no receptor needed)"
            required
            accept=".pdb,.zip"
            multiple
            uploadedFiles={slots.complexFiles}
            bundledLabel={isBundled && slots.complexBundledActive ? sampleMeta.files.complexes : null}
            onPickFiles={(files) => onSlotsChange({ complexFiles: files })}
            onClearUploaded={() => onSlotsChange({ complexFiles: [] })}
            onDismissBundled={() => onSlotsChange({ complexBundledActive: false })}
            onRestoreBundled={() => onSlotsChange({ complexBundledActive: true })}
            canRestoreBundled={isBundled && !slots.complexBundledActive}
          />
        )}

        {config.inputMode === 'interactions_csv' && (
          <>
            <SlotRow
              label="interactions.csv"
              meta="Dock2MD-schema PLIP interactions table (.csv)"
              required
              accept=".csv"
              uploadedFiles={slots.interactionsCsvFile ? [slots.interactionsCsvFile] : []}
              bundledLabel={isBundled && slots.interactionsCsvBundledActive ? sampleMeta.files.interactions_csv : null}
              onPickFiles={(files) => onSlotsChange({ interactionsCsvFile: files[0] || null })}
              onClearUploaded={() => onSlotsChange({ interactionsCsvFile: null })}
              onDismissBundled={() => onSlotsChange({ interactionsCsvBundledActive: false })}
              onRestoreBundled={() => onSlotsChange({ interactionsCsvBundledActive: true })}
              canRestoreBundled={isBundled && !slots.interactionsCsvBundledActive}
            />
            <SlotRow
              label="interactions.summary.csv"
              meta="Companion per-pose summary with scores & heavy-atom counts (.csv)"
              required
              accept=".csv"
              uploadedFiles={slots.summaryCsvFile ? [slots.summaryCsvFile] : []}
              bundledLabel={isBundled && slots.summaryCsvBundledActive ? sampleMeta.files.summary_csv : null}
              onPickFiles={(files) => onSlotsChange({ summaryCsvFile: files[0] || null })}
              onClearUploaded={() => onSlotsChange({ summaryCsvFile: null })}
              onDismissBundled={() => onSlotsChange({ summaryCsvBundledActive: false })}
              onRestoreBundled={() => onSlotsChange({ summaryCsvBundledActive: true })}
              canRestoreBundled={isBundled && !slots.summaryCsvBundledActive}
            />
            <SlotRow
              label="interactions.coordinates.csv"
              meta="3D contact coordinates sidecar (.csv)"
              accept=".csv"
              uploadedFiles={slots.coordinatesCsvFile ? [slots.coordinatesCsvFile] : []}
              bundledLabel={
                isBundled && slots.coordinatesCsvBundledActive ? sampleMeta.files.coordinates_csv : null
              }
              onPickFiles={(files) => onSlotsChange({ coordinatesCsvFile: files[0] || null })}
              onClearUploaded={() => onSlotsChange({ coordinatesCsvFile: null })}
              onDismissBundled={() => onSlotsChange({ coordinatesCsvBundledActive: false })}
              onRestoreBundled={() => onSlotsChange({ coordinatesCsvBundledActive: true })}
              canRestoreBundled={isBundled && !slots.coordinatesCsvBundledActive}
            />
            {showCsvReceptor && (
              <SlotRow
                label="Receptor structure"
                meta=".pdb, .pdbqt · validates residue rules/metrics & reference poses"
                required={needsReceptorInCsvMode(config)}
                accept=".pdb,.pdbqt"
                uploadedFiles={slots.receptorFile ? [slots.receptorFile] : []}
                bundledLabel={isBundled && slots.receptorBundledActive ? sampleMeta.files.receptor : null}
                onPickFiles={(files) => onSlotsChange({ receptorFile: files[0] || null })}
                onClearUploaded={() => onSlotsChange({ receptorFile: null })}
                onDismissBundled={() => onSlotsChange({ receptorBundledActive: false })}
                onRestoreBundled={() => onSlotsChange({ receptorBundledActive: true })}
                canRestoreBundled={isBundled && !slots.receptorBundledActive}
              />
            )}
          </>
        )}
      </div>
    </section>
  );
}
