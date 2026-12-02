export type InputMode = 'docking' | 'complexes' | 'interactions_csv';
export type DataSource = 'bundled' | 'upload';
export type DockingEngine = 'vina' | 'smina' | 'gnina' | 'autodock4' | 'rdock' | 'glide' | 'gold';
export type GninaScoreType = 'cnnscore' | 'cnnaffinity' | 'minimizedaffinity';
export type SelectionCriterion = 'off' | 'score_threshold' | 'top_percent' | 'top_n';
export type RequirementsMode = 'none' | 'binding' | 'complex';
export type RankingStrategy = 'weighted_rank_sum' | 'rank_sum' | 'lexicographic' | 'single';
export type SimilaritySource = 'profile_csv' | 'pose';
export type QuickPresetId =
  | 'affinity_hbonds'
  | 'affinity_only'
  | 'pocket_profile'
  | 'complex_hbonds'
  | 'complex_hbonds_key_residues';

export type MetricId =
  | 'docking_score'
  | 'docking_score_per_heavy_atom'
  | 'hydrogen_bonds'
  | 'important_residue_coverage'
  | 'binding_site_coverage'
  | 'interaction_similarity'
  | 'essential_residue_satisfaction'
  | 'cnn_score'
  | 'cnn_affinity'
  | 'minimized_affinity';

export interface ResidueRule {
  residue: string;
  interaction: string;
}

export interface ImportantResidueRule extends ResidueRule {
  weight: number;
}

export interface ComplexClause {
  kind: 'single' | 'any_of';
  residue: string;
  interaction: string;
  options: ResidueRule[];
}

export interface MetricConfig {
  enabled: boolean;
  weight: number;
}

export interface WorkflowConfigState {
  inputMode: InputMode;
  engine: DockingEngine;
  gninaScore: GninaScoreType;
  pose: string;
  includeHetatm: boolean;
  validateComplex: boolean;
  keepComplexes: boolean;
  complexLigandResname: string;

  selectionCriterion: SelectionCriterion;
  selectionThreshold: number;
  selectionTopPercent: number;
  selectionTopN: number;
  selectionUnit: 'compound' | 'pose';

  reqMode: RequirementsMode;
  bindingReqBehavior: 'filter' | 'penalize';
  essentialResidues: ResidueRule[];
  complexClauses: ComplexClause[];

  rankingEnabled: boolean;
  strategy: RankingStrategy;
  primaryMetric: string;
  metricOrder: MetricId[];
  metrics: Record<MetricId, MetricConfig>;

  importantResidues: ImportantResidueRule[];
  importantGeometry: boolean;
  bindingSiteText: string;

  similaritySource: SimilaritySource;
  similarityGeometry: boolean;
  profileCsvText: string;
}

export interface UploadSlotState {
  dataSource: DataSource;
  receptorFile: File | null;
  receptorBundledActive: boolean;
  dockingFiles: File[];
  dockingBundledActive: boolean;
  ligandFiles: File[];
  ligandBundledActive: boolean;
  complexFiles: File[];
  complexBundledActive: boolean;
  interactionsCsvFile: File | null;
  interactionsCsvBundledActive: boolean;
  summaryCsvFile: File | null;
  summaryCsvBundledActive: boolean;
  coordinatesCsvFile: File | null;
  coordinatesCsvBundledActive: boolean;
  scoresInputFile: File | null;
  refPoseFile: File | null;
  refLigandFile: File | null;
  profileCsvFile: File | null;
}

export interface ContractWarning {
  severity: 'warn' | 'error';
  message: string;
}

export interface BundledSampleMeta {
  sampleId: string;
  label: string;
  files: Record<string, string>;
}

export const BUNDLED_SAMPLE_BY_MODE: Record<InputMode, BundledSampleMeta> = {
  docking: {
    sampleId: 'ache_4ey7_docking',
    label: 'AChE (4EY7) + Donepezil Vina poses 1–3',
    files: {
      receptor: 'ache_receptor.pdb',
      docking: 'donepezil.pdbqt',
      ligands: 'donepezil.sdf',
    },
  },
  complexes: {
    sampleId: 'ache_complex_pdb',
    label: 'AChE (4EY7)–Donepezil pre-built complex',
    files: {
      complexes: 'ache_complex.pdb',
    },
  },
  interactions_csv: {
    sampleId: 'ache_interactions_csv',
    label: '3-compound AChE interactions dataset',
    files: {
      interactions_csv: 'sample_interactions.csv',
      summary_csv: 'sample_interactions.summary.csv',
      coordinates_csv: 'sample_interactions.coordinates.csv',
      receptor: 'ache_receptor.pdb',
    },
  },
};

export const ENGINE_OPTIONS: { value: DockingEngine; label: string; hint: string }[] = [
  { value: 'vina', label: 'AutoDock Vina (.pdbqt)', hint: 'Reads REMARK VINA RESULT' },
  { value: 'smina', label: 'Smina (.pdbqt / .sdf)', hint: 'Reads REMARK minimizedAffinity' },
  { value: 'gnina', label: 'GNINA (.sdf / .pdbqt)', hint: 'Supports CNNscore, CNNaffinity, minimizedAffinity' },
  { value: 'autodock4', label: 'AutoDock4 (.dlg)', hint: 'Reads GA docking logs' },
  { value: 'rdock', label: 'rDock (.sd / .sdf)', hint: 'Reads SCORE / rxdock.score tags' },
  { value: 'glide', label: 'Glide (.mae / .maegz)', hint: 'Read-only Maestro pose-viewer container' },
  { value: 'gold', label: 'GOLD (gold_soln_*.sdf)', hint: 'Read-only GOLD solution SDFs' },
];

export const INTERACTION_TYPES = [
  { value: 'any', label: 'Any contact' },
  { value: 'hydrogen_bond', label: 'hydrogen_bond' },
  { value: 'hydrophobic', label: 'hydrophobic' },
  { value: 'pi_stacking', label: 'pi_stacking' },
  { value: 'pi_cation', label: 'pi_cation' },
  { value: 'salt_bridge', label: 'salt_bridge' },
  { value: 'halogen_bond', label: 'halogen_bond' },
  { value: 'water_bridge', label: 'water_bridge' },
  { value: 'metal_complex', label: 'metal_complex' },
];

export const DEFAULT_PROFILE_CSV_TEXT = `chain,residue,interaction_type,distance,angle,comment
A,PHE295,hydrogen_bond,<=3.8,,Backbone NH anchor in AChE acyl pocket
A,TRP86,pi_stacking,<=5.5,,Indole pi-stacking in catalytic anionic site
A,TYR341,hydrophobic,,,Peripheral anionic site aromatic gorge contact
`;

export const METRIC_META: Record<
  MetricId,
  { label: string; shortDesc: string; gninaOnly?: boolean; needsPenalize?: boolean; requiresScore?: boolean }
> = {
  docking_score: {
    label: 'docking_score',
    shortDesc: 'Engine-native binding affinity score',
    requiresScore: true,
  },
  docking_score_per_heavy_atom: {
    label: 'docking_score_per_heavy_atom',
    shortDesc: 'Ligand efficiency (score / heavy atoms)',
    requiresScore: true,
  },
  hydrogen_bonds: {
    label: 'hydrogen_bonds',
    shortDesc: 'PLIP hydrogen bond count',
  },
  important_residue_coverage: {
    label: 'important_residue_coverage',
    shortDesc: 'Weighted key-residue coverage (+ optional geometry)',
  },
  binding_site_coverage: {
    label: 'binding_site_coverage',
    shortDesc: 'Unweighted fraction of pocket residues contacted',
  },
  interaction_similarity: {
    label: 'interaction_similarity',
    shortDesc: 'Overlap vs known-binder pose or curated profile_csv',
  },
  essential_residue_satisfaction: {
    label: 'essential_residue_satisfaction',
    shortDesc: 'Soft satisfaction score (requires binding_requirements mode: penalize)',
    needsPenalize: true,
  },
  cnn_score: {
    label: 'cnn_score',
    shortDesc: 'GNINA CNN pose score',
    gninaOnly: true,
    requiresScore: true,
  },
  cnn_affinity: {
    label: 'cnn_affinity',
    shortDesc: 'GNINA CNN affinity (pK)',
    gninaOnly: true,
    requiresScore: true,
  },
  minimized_affinity: {
    label: 'minimized_affinity',
    shortDesc: 'GNINA Vina-minimized affinity (kcal/mol)',
    gninaOnly: true,
    requiresScore: true,
  },
};

export const ALL_METRIC_IDS: MetricId[] = [
  'docking_score',
  'docking_score_per_heavy_atom',
  'hydrogen_bonds',
  'important_residue_coverage',
  'binding_site_coverage',
  'interaction_similarity',
  'essential_residue_satisfaction',
  'cnn_score',
  'cnn_affinity',
  'minimized_affinity',
];

export function makeDefaultMetrics(
  overrides: Partial<Record<MetricId, Partial<MetricConfig>>> = {}
): Record<MetricId, MetricConfig> {
  const base: Record<MetricId, MetricConfig> = {
    docking_score: { enabled: true, weight: 0.6 },
    docking_score_per_heavy_atom: { enabled: false, weight: 0.15 },
    hydrogen_bonds: { enabled: true, weight: 0.4 },
    important_residue_coverage: { enabled: false, weight: 0.2 },
    binding_site_coverage: { enabled: false, weight: 0.15 },
    interaction_similarity: { enabled: false, weight: 0.2 },
    essential_residue_satisfaction: { enabled: false, weight: 0.15 },
    cnn_score: { enabled: false, weight: 0.2 },
    cnn_affinity: { enabled: false, weight: 0.2 },
    minimized_affinity: { enabled: false, weight: 0.2 },
  };
  for (const [k, v] of Object.entries(overrides) as [MetricId, Partial<MetricConfig>][]) {
    base[k] = { ...base[k], ...v };
  }
  return base;
}

export function createDefaultConfigForMode(mode: InputMode): WorkflowConfigState {
  const base: WorkflowConfigState = {
    inputMode: mode,
    engine: 'vina',
    gninaScore: 'cnnscore',
    pose: '1-3',
    includeHetatm: false,
    validateComplex: true,
    keepComplexes: true,
    complexLigandResname: '',

    selectionCriterion: 'off',
    selectionThreshold: -7.0,
    selectionTopPercent: 20,
    selectionTopN: 50,
    selectionUnit: 'compound',

    reqMode: mode === 'interactions_csv' ? 'binding' : 'none',
    bindingReqBehavior: 'filter',
    essentialResidues: [{ residue: 'A:PHE295', interaction: 'hydrogen_bond' }],
    complexClauses: [
      { kind: 'single', residue: 'A:TYR341', interaction: 'any', options: [] },
      {
        kind: 'any_of',
        residue: '',
        interaction: 'any',
        options: [
          { residue: 'A:PHE295', interaction: 'hydrogen_bond' },
          { residue: 'A:TRP86', interaction: 'pi_stacking' },
        ],
      },
    ],

    rankingEnabled: mode !== 'complexes',
    strategy: mode === 'complexes' ? 'single' : 'weighted_rank_sum',
    primaryMetric: mode === 'complexes' ? 'hydrogen_bonds' : 'docking_score',
    metricOrder: [...ALL_METRIC_IDS],
    metrics:
      mode === 'interactions_csv'
        ? makeDefaultMetrics({
            docking_score: { enabled: true, weight: 0.5 },
            hydrogen_bonds: { enabled: true, weight: 0.3 },
            important_residue_coverage: { enabled: true, weight: 0.2 },
          })
        : mode === 'complexes'
        ? makeDefaultMetrics({
            docking_score: { enabled: false, weight: 0.6 },
            hydrogen_bonds: { enabled: true, weight: 1.0 },
          })
        : makeDefaultMetrics({
            docking_score: { enabled: true, weight: 0.6 },
            hydrogen_bonds: { enabled: true, weight: 0.4 },
          }),

    importantResidues: [
      { residue: 'A:PHE295', interaction: 'any', weight: 1.0 },
      { residue: 'A:TRP86', interaction: 'any', weight: 1.0 },
      { residue: 'A:TYR341', interaction: 'any', weight: 1.0 },
    ],
    importantGeometry: false,
    bindingSiteText: 'A:TYR72, A:TRP86, A:TYR124, A:TRP286, A:PHE295, A:TYR337, A:TYR341',

    similaritySource: 'profile_csv',
    similarityGeometry: false,
    profileCsvText: DEFAULT_PROFILE_CSV_TEXT,
  };

  return base;
}

export function applyQuickPreset(cfg: WorkflowConfigState, preset: QuickPresetId): WorkflowConfigState {
  if (cfg.inputMode === 'complexes') {
    if (preset === 'complex_hbonds_key_residues') {
      return {
        ...cfg,
        rankingEnabled: true,
        strategy: 'weighted_rank_sum',
        primaryMetric: 'important_residue_coverage',
        metrics: makeDefaultMetrics({
          docking_score: { enabled: false, weight: 0.6 },
          hydrogen_bonds: { enabled: true, weight: 0.5 },
          important_residue_coverage: { enabled: true, weight: 0.5 },
        }),
      };
    }
    // complex_hbonds
    return {
      ...cfg,
      rankingEnabled: true,
      strategy: 'single',
      primaryMetric: 'hydrogen_bonds',
      reqMode: 'none',
      metrics: makeDefaultMetrics({
        docking_score: { enabled: false, weight: 0.6 },
        hydrogen_bonds: { enabled: true, weight: 1.0 },
      }),
    };
  }

  if (preset === 'affinity_only') {
    return {
      ...cfg,
      rankingEnabled: true,
      strategy: 'single',
      primaryMetric: 'docking_score',
      reqMode: 'none',
      metrics: makeDefaultMetrics({
        docking_score: { enabled: true, weight: 1.0 },
        hydrogen_bonds: { enabled: false, weight: 0.4 },
      }),
    };
  }

  if (preset === 'pocket_profile') {
    return {
      ...cfg,
      rankingEnabled: true,
      strategy: 'weighted_rank_sum',
      primaryMetric: 'docking_score',
      reqMode: 'binding',
      bindingReqBehavior: 'penalize',
      essentialResidues: [
        { residue: 'A:PHE295', interaction: 'hydrogen_bond' },
        { residue: 'A:TRP86', interaction: 'pi_stacking' },
      ],
      metrics: makeDefaultMetrics({
        docking_score: { enabled: true, weight: 0.25 },
        docking_score_per_heavy_atom: { enabled: true, weight: 0.1 },
        hydrogen_bonds: { enabled: false, weight: 0.1 },
        important_residue_coverage: { enabled: true, weight: 0.2 },
        binding_site_coverage: { enabled: true, weight: 0.15 },
        interaction_similarity: { enabled: true, weight: 0.15 },
        essential_residue_satisfaction: { enabled: true, weight: 0.15 },
      }),
      importantResidues: [
        { residue: 'A:PHE295', interaction: 'hydrogen_bond', weight: 2.0 },
        { residue: 'A:TRP86', interaction: 'pi_stacking', weight: 1.0 },
      ],
      importantGeometry: true,
      similaritySource: 'profile_csv',
      similarityGeometry: false,
    };
  }

  // affinity_hbonds
  return {
    ...cfg,
    rankingEnabled: true,
    strategy: 'weighted_rank_sum',
    primaryMetric: 'docking_score',
    metrics: makeDefaultMetrics({
      docking_score: { enabled: true, weight: 0.6 },
      hydrogen_bonds: { enabled: true, weight: 0.4 },
    }),
  };
}

export function detectActiveQuickPreset(cfg: WorkflowConfigState): QuickPresetId | null {
  if (!cfg.rankingEnabled) return null;
  if (cfg.inputMode === 'complexes') {
    const enabled = getVisibleMetrics(cfg).filter((m) => cfg.metrics[m]?.enabled);
    if (cfg.strategy === 'single' && enabled.length === 1 && enabled[0] === 'hydrogen_bonds' && cfg.reqMode === 'none') {
      return 'complex_hbonds';
    }
    if (
      cfg.strategy === 'weighted_rank_sum' &&
      enabled.length === 2 &&
      enabled.includes('hydrogen_bonds') &&
      enabled.includes('important_residue_coverage')
    ) {
      return 'complex_hbonds_key_residues';
    }
    return null;
  }
  const enabled = ALL_METRIC_IDS.filter((m) => cfg.metrics[m]?.enabled);
  if (cfg.strategy === 'single' && enabled.length === 1 && enabled[0] === 'docking_score' && cfg.reqMode === 'none') {
    return 'affinity_only';
  }
  if (
    cfg.strategy === 'weighted_rank_sum' &&
    enabled.length === 2 &&
    enabled.includes('docking_score') &&
    enabled.includes('hydrogen_bonds')
  ) {
    return 'affinity_hbonds';
  }
  if (
    cfg.strategy === 'weighted_rank_sum' &&
    cfg.metrics.important_residue_coverage?.enabled &&
    cfg.metrics.binding_site_coverage?.enabled &&
    cfg.metrics.interaction_similarity?.enabled
  ) {
    return 'pocket_profile';
  }
  return null;
}

export function parseResidueTokens(raw: string): string[] {
  return raw
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function needsReceptorInCsvMode(cfg: WorkflowConfigState): boolean {
  if (cfg.inputMode !== 'interactions_csv') return false;
  if (cfg.reqMode !== 'none') return true;
  if (!cfg.rankingEnabled) return false;
  if (cfg.metrics.important_residue_coverage?.enabled) return true;
  if (cfg.metrics.binding_site_coverage?.enabled) return true;
  if (cfg.metrics.interaction_similarity?.enabled && cfg.similaritySource === 'pose') return true;
  return false;
}

export function needsReceptorInComplexesMode(cfg: WorkflowConfigState): boolean {
  if (cfg.inputMode !== 'complexes') return false;
  if (!cfg.rankingEnabled) return false;
  if (cfg.reqMode !== 'none') return true;
  if (cfg.metrics.important_residue_coverage?.enabled) return true;
  if (cfg.metrics.binding_site_coverage?.enabled) return true;
  if (cfg.metrics.interaction_similarity?.enabled && cfg.similaritySource === 'pose') return true;
  return false;
}

export function getPrimaryMetricOptions(engine: DockingEngine, inputMode?: InputMode): string[] {
  if (inputMode === 'complexes') {
    return [
      'hydrogen_bonds',
      'important_residue_coverage',
      'binding_site_coverage',
      'interaction_similarity',
      'essential_residue_satisfaction',
    ];
  }
  return engine === 'gnina'
    ? ['docking_score', 'docking_score_per_heavy_atom', 'cnn_score', 'cnn_affinity', 'minimized_affinity']
    : ['docking_score', 'docking_score_per_heavy_atom'];
}

export function getVisibleMetrics(cfg: WorkflowConfigState): MetricId[] {
  return cfg.metricOrder.filter((m) => {
    const meta = METRIC_META[m];
    if (cfg.inputMode === 'complexes' && meta.requiresScore) return false;
    if (meta.gninaOnly && cfg.engine !== 'gnina') return false;
    return true;
  });
}

export function evaluateContractWarnings(
  cfg: WorkflowConfigState,
  slots: UploadSlotState
): ContractWarning[] {
  const warnings: ContractWarning[] = [];

  if (cfg.inputMode === 'docking') {
    const hasReceptor = Boolean(slots.receptorFile || (slots.dataSource === 'bundled' && slots.receptorBundledActive));
    const hasDock = slots.dockingFiles.length > 0 || (slots.dataSource === 'bundled' && slots.dockingBundledActive);
    if (!hasReceptor) {
      warnings.push({ severity: 'warn', message: 'Receptor (.pdb or .pdbqt) is required in Docking Poses mode.' });
    }
    if (!hasDock) {
      warnings.push({ severity: 'warn', message: 'At least one docking output file or .zip archive is required.' });
    }
  } else if (cfg.inputMode === 'complexes') {
    const hasComp = slots.complexFiles.length > 0 || (slots.dataSource === 'bundled' && slots.complexBundledActive);
    if (!hasComp) {
      warnings.push({ severity: 'warn', message: 'At least one complex .pdb file or .zip archive is required.' });
    }
    if (cfg.rankingEnabled) {
      const enabledScoreMetrics = ALL_METRIC_IDS.filter(
        (m) => METRIC_META[m].requiresScore && cfg.metrics[m]?.enabled
      );
      if (enabledScoreMetrics.length > 0) {
        warnings.push({
          severity: 'error',
          message: `Score-based metric(s) (${enabledScoreMetrics.join(', ')}) cannot be used in complexes mode because pre-built .pdb files carry no docking score.`,
        });
      }
      if (needsReceptorInComplexesMode(cfg) && !slots.receptorFile) {
        warnings.push({
          severity: 'warn',
          message:
            'Upload a Receptor PDB in Step 1 to validate key-residue, pocket, active-site requirement, or reference-pose selectors in complexes mode.',
        });
      }
    }
  } else {
    const hasIcsv = Boolean(
      slots.interactionsCsvFile || (slots.dataSource === 'bundled' && slots.interactionsCsvBundledActive)
    );
    const hasScsv = Boolean(
      slots.summaryCsvFile || (slots.dataSource === 'bundled' && slots.summaryCsvBundledActive)
    );
    const hasRec = Boolean(slots.receptorFile || (slots.dataSource === 'bundled' && slots.receptorBundledActive));
    if (!hasIcsv || !hasScsv) {
      warnings.push({
        severity: 'warn',
        message: 'Both interactions.csv and its companion interactions.summary.csv are required.',
      });
    }
    if (needsReceptorInCsvMode(cfg) && !hasRec) {
      warnings.push({
        severity: 'error',
        message:
          'A receptor PDB/PDBQT is required to resolve residue selectors or analyze a reference_compound.pose.',
      });
    }
  }

  if (!cfg.rankingEnabled) return warnings;

  const visible = getVisibleMetrics(cfg);
  const enabled = visible.filter((m) => cfg.metrics[m]?.enabled);

  if (enabled.length === 0) {
    warnings.push({
      severity: 'error',
      message: 'Enable at least one ranking metric or turn ranking off.',
    });
  } else if (cfg.strategy === 'single' && enabled.length > 1) {
    warnings.push({
      severity: 'error',
      message: `Strategy "single" requires exactly 1 enabled metric (currently ${enabled.length}).`,
    });
  } else if (cfg.strategy !== 'single' && enabled.length < 2) {
    warnings.push({
      severity: 'error',
      message: `Strategy "${cfg.strategy}" requires 2 or more enabled metrics (currently ${enabled.length}).`,
    });
  }

  if (
    cfg.metrics.essential_residue_satisfaction?.enabled &&
    !(cfg.reqMode === 'binding' && cfg.bindingReqBehavior === 'penalize')
  ) {
    warnings.push({
      severity: 'error',
      message: 'essential_residue_satisfaction requires Active-Site Requirements in Simple → penalize mode.',
    });
  }

  if (cfg.metrics.interaction_similarity?.enabled && cfg.similaritySource === 'pose' && !slots.refPoseFile) {
    warnings.push({
      severity: 'warn',
      message: 'Upload a known-binder reference pose file (or switch Reference Compound to Curated profile_csv).',
    });
  }

  if (cfg.metrics.important_residue_coverage?.enabled) {
    const validImp = cfg.importantResidues.filter((r) => r.residue.trim());
    if (validImp.length === 0) {
      warnings.push({
        severity: 'error',
        message: 'important_residue_coverage requires at least one residue selector (e.g. A:PHE295).',
      });
    }
  }

  if (cfg.metrics.binding_site_coverage?.enabled && parseResidueTokens(cfg.bindingSiteText).length === 0) {
    warnings.push({
      severity: 'error',
      message: 'binding_site_coverage requires at least one pocket residue (e.g. A:TRP86, A:TYR341).',
    });
  }

  return warnings;
}
