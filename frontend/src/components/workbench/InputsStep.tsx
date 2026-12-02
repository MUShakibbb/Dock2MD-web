import React from 'react';
import FileSlotRow from './FileSlotRow';
import {
  BUNDLED_SAMPLE_BY_MODE,
  needsReceptorInComplexesMode,
  needsReceptorInCsvMode,
  type UploadSlotState,
  type WorkflowConfigState,
} from '../../lib/workflowContract';

interface Props {
  config: WorkflowConfigState;
  slots: UploadSlotState;
  onSlotsChange: (patch: Partial<UploadSlotState>) => void;
}

const SlotRow = FileSlotRow;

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
          <>
            <SlotRow
              label="Pre-built complex PDB(s) or archive"
              meta=".pdb, .zip · one complex per file"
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
            <SlotRow
              label="Receptor PDB"
              meta=".pdb, .pdbqt · optional — needed for key-residue / pocket / reference-pose ranking"
              required={needsReceptorInComplexesMode(config)}
              accept=".pdb,.pdbqt"
              uploadedFiles={slots.receptorFile ? [slots.receptorFile] : []}
              onPickFiles={(files) => onSlotsChange({ receptorFile: files[0] || null })}
              onClearUploaded={() => onSlotsChange({ receptorFile: null })}
            />
          </>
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
