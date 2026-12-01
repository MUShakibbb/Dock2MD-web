import React from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Plus,
  Sliders,
  Trash2,
  Upload,
} from 'lucide-react';
import YamlCodeEditor from './YamlCodeEditor';

export type InputMode = 'docking' | 'complexes' | 'interactions_csv';
export type DockingEngine = 'vina' | 'smina' | 'gnina' | 'autodock4' | 'rdock' | 'glide' | 'gold';
export type GninaScoreType = 'cnnscore' | 'cnnaffinity' | 'minimizedaffinity';
export type SelectionCriterion = 'score_threshold' | 'top_percent' | 'top_n';
export type RequirementsMode = 'none' | 'binding' | 'complex';
export type RankingStrategy = 'weighted_rank_sum' | 'rank_sum' | 'lexicographic' | 'single';
export type SimilaritySource = 'profile_csv' | 'pose';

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
  interaction: string; // 'any' or PLIP interaction type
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

export interface BuilderConfig {
  inputMode: InputMode;
  engine: DockingEngine;
  gninaScore: GninaScoreType;
  pose: string;
  includeHetatm: boolean;
  validateComplex: boolean;
  keepComplexes: boolean;
  complexLigandResname: string;
  hasLigands: boolean;

  selectionEnabled: boolean;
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

export const INTERACTION_TYPES = [
  { value: 'any', label: 'Any interaction' },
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
  { label: string; shortDesc: string; gninaOnly?: boolean; needsPenalize?: boolean }
> = {
  docking_score: {
    label: 'docking_score',
    shortDesc: 'Engine-native binding affinity score',
  },
  docking_score_per_heavy_atom: {
    label: 'docking_score_per_heavy_atom',
    shortDesc: 'Ligand efficiency (score / heavy atoms)',
  },
  hydrogen_bonds: {
    label: 'hydrogen_bonds',
    shortDesc: 'PLIP hydrogen bond count',
  },
  important_residue_coverage: {
    label: 'important_residue_coverage',
    shortDesc: 'Weighted key-residue contact fraction (+ optional geometry grading)',
  },
  binding_site_coverage: {
    label: 'binding_site_coverage',
    shortDesc: 'Unweighted fraction of pocket residues engaged',
  },
  interaction_similarity: {
    label: 'interaction_similarity',
    shortDesc: 'Contact overlap vs reference pose (Jaccard) or curated profile_csv (DD-205)',
  },
  essential_residue_satisfaction: {
    label: 'essential_residue_satisfaction',
    shortDesc: 'Soft penalty fraction from binding_requirements.mode: penalize',
    needsPenalize: true,
  },
  cnn_score: {
    label: 'cnn_score',
    shortDesc: 'GNINA CNN pose probability score',
    gninaOnly: true,
  },
  cnn_affinity: {
    label: 'cnn_affinity',
    shortDesc: 'GNINA CNN predicted affinity (pK)',
    gninaOnly: true,
  },
  minimized_affinity: {
    label: 'minimized_affinity',
    shortDesc: 'GNINA Vina-minimized affinity (kcal/mol)',
    gninaOnly: true,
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

export function makeDefaultMetrics(overrides: Partial<Record<MetricId, Partial<MetricConfig>>> = {}): Record<MetricId, MetricConfig> {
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

export function createPresetBuilderConfig(
  preset: 'ache_donepezil_live_plip' | 'ache_csv_rerank' | 'ache_csv_full_ranking' | 'custom'
): BuilderConfig {
  if (preset === 'ache_csv_rerank') {
    return {
      inputMode: 'interactions_csv',
      engine: 'vina',
      gninaScore: 'cnnscore',
      pose: '1-3',
      includeHetatm: false,
      validateComplex: true,
      keepComplexes: true,
      complexLigandResname: '',
      hasLigands: false,
      selectionEnabled: false,
      selectionCriterion: 'top_n',
      selectionThreshold: -8.0,
      selectionTopPercent: 25,
      selectionTopN: 50,
      selectionUnit: 'compound',
      reqMode: 'binding',
      bindingReqBehavior: 'filter',
      essentialResidues: [{ residue: 'A:PHE295', interaction: 'hydrogen_bond' }],
      complexClauses: [
        {
          kind: 'single',
          residue: 'A:TYR341',
          interaction: 'any',
          options: [],
        },
        {
          kind: 'any_of',
          residue: '',
          interaction: 'any',
          options: [
            { residue: 'A:PHE295', interaction: 'hydrogen_bond' },
            { residue: 'A:SER203', interaction: 'hydrogen_bond' },
          ],
        },
      ],
      rankingEnabled: true,
      strategy: 'weighted_rank_sum',
      primaryMetric: 'docking_score',
      metricOrder: [...ALL_METRIC_IDS],
      metrics: makeDefaultMetrics({
        docking_score: { enabled: true, weight: 0.5 },
        hydrogen_bonds: { enabled: true, weight: 0.3 },
        important_residue_coverage: { enabled: true, weight: 0.2 },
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
  }

  if (preset === 'ache_csv_full_ranking') {
    return {
      inputMode: 'interactions_csv',
      engine: 'vina',
      gninaScore: 'cnnscore',
      pose: '1-3',
      includeHetatm: false,
      validateComplex: true,
      keepComplexes: true,
      complexLigandResname: '',
      hasLigands: false,
      selectionEnabled: false,
      selectionCriterion: 'top_n',
      selectionThreshold: -8.0,
      selectionTopPercent: 25,
      selectionTopN: 50,
      selectionUnit: 'compound',
      reqMode: 'binding',
      bindingReqBehavior: 'penalize',
      essentialResidues: [
        { residue: 'A:PHE295', interaction: 'hydrogen_bond' },
        { residue: 'A:TRP86', interaction: 'pi_stacking' },
      ],
      complexClauses: [
        {
          kind: 'single',
          residue: 'A:TYR341',
          interaction: 'any',
          options: [],
        },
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
      rankingEnabled: true,
      strategy: 'weighted_rank_sum',
      primaryMetric: 'docking_score',
      metricOrder: [...ALL_METRIC_IDS],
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
      bindingSiteText: 'A:TYR72, A:TRP86, A:TYR124, A:TRP286, A:PHE295, A:TYR337, A:TYR341',
      similaritySource: 'profile_csv',
      similarityGeometry: false,
      profileCsvText: DEFAULT_PROFILE_CSV_TEXT,
    };
  }

  // Default: ache_donepezil_live_plip or custom
  return {
    inputMode: 'docking',
    engine: 'vina',
    gninaScore: 'cnnscore',
    pose: preset === 'custom' ? '1-5' : '1-3',
    includeHetatm: false,
    validateComplex: true,
    keepComplexes: true,
    complexLigandResname: '',
    hasLigands: true,
    selectionEnabled: false,
    selectionCriterion: 'top_n',
    selectionThreshold: -8.0,
    selectionTopPercent: 20,
    selectionTopN: 50,
    selectionUnit: 'compound',
    reqMode: 'none',
    bindingReqBehavior: 'filter',
    essentialResidues: [{ residue: 'A:TRP86', interaction: 'pi_stacking' }],
    complexClauses: [
      {
        kind: 'single',
        residue: 'A:PHE295',
        interaction: 'hydrogen_bond',
        options: [],
      },
      {
        kind: 'any_of',
        residue: '',
        interaction: 'any',
        options: [
          { residue: 'A:TRP86', interaction: 'pi_stacking' },
          { residue: 'A:TYR341', interaction: 'pi_stacking' },
        ],
      },
    ],
    rankingEnabled: true,
    strategy: 'weighted_rank_sum',
    primaryMetric: 'docking_score',
    metricOrder: [...ALL_METRIC_IDS],
    metrics: makeDefaultMetrics({
      docking_score: { enabled: true, weight: 0.6 },
      hydrogen_bonds: { enabled: true, weight: 0.4 },
    }),
    importantResidues: [
      { residue: 'A:PHE295', interaction: 'hydrogen_bond', weight: 1.0 },
      { residue: 'A:TRP86', interaction: 'pi_stacking', weight: 1.0 },
    ],
    importantGeometry: false,
    bindingSiteText: 'A:TYR72, A:TRP86, A:TYR124, A:TRP286, A:PHE295, A:TYR337, A:TYR341',
    similaritySource: 'profile_csv',
    similarityGeometry: false,
    profileCsvText: DEFAULT_PROFILE_CSV_TEXT,
  };
}

function parseResidueTokens(raw: string): string[] {
  return raw
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function buildWorkflowYaml(cfg: BuilderConfig, opts?: { hasRefLigand?: boolean }): string {
  const lines: string[] = [];

  if (cfg.inputMode === 'docking') {
    lines.push('docking:');
    lines.push('  enabled: true');
    lines.push('  receptor: receptor.pdb');
    lines.push('  path: docking/');
    if (cfg.hasLigands) {
      lines.push('  ligand_dir: ligands/');
    }
    lines.push('');
    lines.push(`engine: ${cfg.engine}`);
    if (cfg.engine === 'gnina') {
      lines.push(`gnina_score: ${cfg.gninaScore}`);
    }
    lines.push(`pose: ${cfg.pose.trim() || '1-3'}`);
    lines.push('');
    lines.push('complex_generation:');
    lines.push(`  include_hetatm: ${cfg.includeHetatm ? 'true' : 'false'}`);
    lines.push(`  validate: ${cfg.validateComplex ? 'true' : 'false'}`);

    if (cfg.selectionEnabled) {
      lines.push('');
      lines.push('selection:');
      lines.push('  enabled: true');
      if (cfg.selectionCriterion === 'score_threshold') {
        lines.push('  score_threshold:');
        lines.push('    enabled: true');
        lines.push(`    threshold: ${cfg.selectionThreshold}`);
      } else if (cfg.selectionCriterion === 'top_percent') {
        lines.push('  top_percent:');
        lines.push('    enabled: true');
        lines.push(`    value: ${cfg.selectionTopPercent}`);
      } else {
        lines.push('  top_n:');
        lines.push('    enabled: true');
        lines.push(`    value: ${cfg.selectionTopN}`);
      }
      lines.push(`  unit: ${cfg.selectionUnit}`);
    }
  } else if (cfg.inputMode === 'complexes') {
    lines.push('complexes:');
    lines.push('  enabled: true');
    lines.push('  path: complexes_in/');
    if (cfg.complexLigandResname.trim()) {
      lines.push(`  ligand_resname: ${cfg.complexLigandResname.trim()}`);
    }
  } else {
    if (cfg.rankingEnabled || cfg.reqMode !== 'none') {
      lines.push('receptor: receptor.pdb');
      lines.push('');
    }
    lines.push('interactions_csv:');
    lines.push('  enabled: true');
    lines.push('  path: prior_run/interactions.csv');
  }

  // Requirements (binding_requirements OR complex_requirements)
  if (cfg.inputMode !== 'complexes') {
    if (cfg.reqMode === 'binding') {
      const validRows = cfg.essentialResidues.filter((r) => r.residue.trim());
      if (validRows.length > 0) {
        lines.push('');
        lines.push('binding_requirements:');
        lines.push('  enabled: true');
        lines.push(`  mode: ${cfg.bindingReqBehavior}`);
        lines.push('  essential_residues:');
        for (const r of validRows) {
          lines.push(`    - residue: ${r.residue.trim()}`);
          if (r.interaction && r.interaction !== 'any') {
            lines.push(`      interaction: ${r.interaction}`);
          }
        }
      }
    } else if (cfg.reqMode === 'complex') {
      const validClauses = cfg.complexClauses.filter((c) =>
        c.kind === 'single' ? Boolean(c.residue.trim()) : c.options.some((o) => o.residue.trim())
      );
      if (validClauses.length > 0) {
        lines.push('');
        lines.push('complex_requirements:');
        lines.push('  enabled: true');
        lines.push('  mandatory:');
        lines.push('    all_of:');
        for (const c of validClauses) {
          if (c.kind === 'single') {
            lines.push(`      - residue: ${c.residue.trim()}`);
            if (c.interaction && c.interaction !== 'any') {
              lines.push(`        interaction: ${c.interaction}`);
            }
          } else {
            const optsValid = c.options.filter((o) => o.residue.trim());
            lines.push('      - any_of:');
            for (const o of optsValid) {
              lines.push(`          - residue: ${o.residue.trim()}`);
              if (o.interaction && o.interaction !== 'any') {
                lines.push(`            interaction: ${o.interaction}`);
              }
            }
          }
        }
      }
    }
  }

  // Ranking (all 4 strategies + all canonical metrics; never emitted in complexes mode)
  const effectiveRanking = cfg.inputMode !== 'complexes' && cfg.rankingEnabled;
  if (cfg.inputMode !== 'complexes') {
    lines.push('');
    lines.push('ranking:');
    lines.push(`  enabled: ${effectiveRanking ? 'true' : 'false'}`);
    if (effectiveRanking) {
      lines.push(`  strategy: ${cfg.strategy}`);
      lines.push(`  primary_metric: ${cfg.primaryMetric}`);
      lines.push('  metrics:');
      const needsWeights = cfg.strategy === 'weighted_rank_sum';

      for (const mid of cfg.metricOrder) {
        const meta = METRIC_META[mid];
        if (meta.gninaOnly && cfg.engine !== 'gnina') continue;
        const m = cfg.metrics[mid];
        if (!m?.enabled) continue;

        if (mid === 'important_residue_coverage') {
          lines.push('    important_residue_coverage:');
          lines.push('      enabled: true');
          if (needsWeights) lines.push(`      weight: ${m.weight}`);
          lines.push('      residues:');
          const validImp = cfg.importantResidues.filter((r) => r.residue.trim());
          const rows = validImp.length ? validImp : [{ residue: 'A:PHE295', interaction: 'any', weight: 1.0 }];
          for (const r of rows) {
            const hasInter = r.interaction && r.interaction !== 'any';
            const hasWeight = Number(r.weight) !== 1 && Number(r.weight) > 0;
            if (!hasInter && !hasWeight) {
              lines.push(`        - ${r.residue.trim()}`);
            } else {
              lines.push(`        - residue: ${r.residue.trim()}`);
              if (hasInter) lines.push(`          interaction: ${r.interaction}`);
              if (hasWeight) lines.push(`          weight: ${r.weight}`);
            }
          }
          if (cfg.importantGeometry) {
            lines.push('      geometry:');
            lines.push('        enabled: true');
          }
        } else if (mid === 'binding_site_coverage') {
          lines.push('    binding_site_coverage:');
          lines.push('      enabled: true');
          if (needsWeights) lines.push(`      weight: ${m.weight}`);
          lines.push('      residues:');
          const tokens = parseResidueTokens(cfg.bindingSiteText);
          for (const tok of tokens.length ? tokens : ['A:PHE295', 'A:TRP86']) {
            lines.push(`        - ${tok}`);
          }
        } else if (mid === 'interaction_similarity') {
          lines.push('    interaction_similarity:');
          lines.push('      enabled: true');
          if (needsWeights) lines.push(`      weight: ${m.weight}`);
          lines.push('      reference_compound:');
          if (cfg.similaritySource === 'profile_csv') {
            lines.push('        profile_csv: reference/interaction_profile.csv');
            lines.push('      geometry:');
            lines.push('        enabled: false');
          } else {
            lines.push('        pose: reference/known_binder.pdb');
            if (opts?.hasRefLigand) {
              lines.push('        ligand_reference: reference/ligand_reference.sdf');
            }
            lines.push('      geometry:');
            lines.push(`        enabled: ${cfg.similarityGeometry ? 'true' : 'false'}`);
          }
        } else {
          if (needsWeights) {
            lines.push(`    ${mid}:`);
            lines.push(`      weight: ${m.weight}`);
          } else {
            lines.push(`    ${mid}: {}`);
          }
        }
      }
    }
  }

  lines.push('');
  lines.push('output:');
  lines.push('  interactions_csv: output/interactions.csv');
  if (effectiveRanking) {
    lines.push('  final_ranking_csv: output/final_ranking.csv');
  }
  if (cfg.inputMode === 'docking' && cfg.keepComplexes) {
    lines.push('  keep_complexes: output/complexes');
  }
  lines.push('  run_manifest: output/run_manifest.json');
  lines.push('');

  return lines.join('\n');
}

interface Props {
  config: BuilderConfig;
  onChange: (next: BuilderConfig) => void;
  showModeInputs: boolean;
  refPoseFile: File | null;
  onRefPoseFile: (f: File | null) => void;
  refLigandFile: File | null;
  onRefLigandFile: (f: File | null) => void;
  profileCsvFile: File | null;
  onProfileCsvFile: (f: File | null) => void;
}

export default function RankingConfigBuilder({
  config,
  onChange,
  showModeInputs,
  refPoseFile,
  onRefPoseFile,
  refLigandFile,
  onRefLigandFile,
  profileCsvFile,
  onProfileCsvFile,
}: Props) {
  const [openSec, setOpenSec] = React.useState<{
    input: boolean;
    selection: boolean;
    requirements: boolean;
    ranking: boolean;
  }>({
    input: showModeInputs,
    selection: config.selectionEnabled,
    requirements: config.reqMode !== 'none',
    ranking: true,
  });

  const setField = <K extends keyof BuilderConfig>(k: K, v: BuilderConfig[K]) => {
    onChange({ ...config, [k]: v });
  };

  const visibleMetrics = config.metricOrder.filter(
    (m) => !METRIC_META[m].gninaOnly || config.engine === 'gnina'
  );
  const enabledMetrics = visibleMetrics.filter((m) => config.metrics[m]?.enabled);
  const totalWeight = enabledMetrics.reduce((acc, m) => acc + Math.max(0, Number(config.metrics[m]?.weight || 0)), 0);

  // Live contract validation hints
  const contractWarnings: string[] = [];
  if (config.inputMode !== 'complexes' && config.rankingEnabled) {
    if (enabledMetrics.length === 0) {
      contractWarnings.push('Enable at least one ranking metric (or turn Ranking off).');
    } else if (config.strategy === 'single' && enabledMetrics.length > 1) {
      contractWarnings.push(
        `Strategy "single" requires exactly 1 enabled metric (currently ${enabledMetrics.length}).`
      );
    } else if (config.strategy !== 'single' && enabledMetrics.length < 2) {
      contractWarnings.push(
        `Strategy "${config.strategy}" requires 2+ enabled metrics (currently ${enabledMetrics.length}).`
      );
    }
    if (
      config.metrics.essential_residue_satisfaction?.enabled &&
      !(config.reqMode === 'binding' && config.bindingReqBehavior === 'penalize')
    ) {
      contractWarnings.push(
        'essential_residue_satisfaction requires Binding Requirements in "penalize" mode.'
      );
    }
    if (
      config.metrics.interaction_similarity?.enabled &&
      config.similaritySource === 'pose' &&
      !refPoseFile
    ) {
      contractWarnings.push(
        'interaction_similarity (Reference Pose mode) needs a reference pose file uploaded below (or switch to Curated profile_csv).'
      );
    }
  }

  const moveMetric = (id: MetricId, dir: -1 | 1) => {
    const idx = config.metricOrder.indexOf(id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= config.metricOrder.length) return;
    const nextOrder = [...config.metricOrder];
    const [item] = nextOrder.splice(idx, 1);
    nextOrder.splice(target, 0, item);
    setField('metricOrder', nextOrder);
  };

  const updateMetric = (id: MetricId, patch: Partial<MetricConfig>) => {
    onChange({
      ...config,
      metrics: {
        ...config.metrics,
        [id]: { ...config.metrics[id], ...patch },
      },
    });
  };

  const primaryOptions =
    config.engine === 'gnina'
      ? ['docking_score', 'docking_score_per_heavy_atom', 'cnn_score', 'cnn_affinity', 'minimized_affinity']
      : ['docking_score', 'docking_score_per_heavy_atom'];

  return (
    <div className="space-y-2.5 text-xs">
      {/* 1. Docking Engine & Pose Settings */}
      {config.inputMode === 'docking' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700/80">
          <button
            type="button"
            onClick={() => setOpenSec((s) => ({ ...s, input: !s.input }))}
            className="flex w-full items-center justify-between px-3 py-2 text-left font-semibold text-slate-800 dark:text-slate-100"
          >
            <span>1. Engine, Poses & Complex Build</span>
            <span className="flex items-center gap-1.5 font-mono text-[10px] font-normal text-slate-500">
              {config.engine} · pose {config.pose}
              {openSec.input ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </span>
          </button>
          {openSec.input && (
            <div className="grid grid-cols-2 gap-2 border-t border-slate-200/80 p-3 dark:border-slate-700/60">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium opacity-80">Docking Engine Format</span>
                <select
                  value={config.engine}
                  onChange={(e) => {
                    const eng = e.target.value as DockingEngine;
                    const pm =
                      eng !== 'gnina' && ['cnn_score', 'cnn_affinity', 'minimized_affinity'].includes(config.primaryMetric)
                        ? 'docking_score'
                        : config.primaryMetric;
                    onChange({ ...config, engine: eng, primaryMetric: pm });
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="vina">vina (.pdbqt)</option>
                  <option value="smina">smina (.pdbqt/.sdf)</option>
                  <option value="gnina">gnina (.sdf/.pdbqt)</option>
                  <option value="autodock4">autodock4 (.dlg)</option>
                  <option value="rdock">rdock (.sd/.sdf)</option>
                  <option value="glide">glide (read-only .sdf)</option>
                  <option value="gold">gold (read-only .mol2/.sdf)</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium opacity-80">Pose Spec (≤150 total)</span>
                <input
                  type="text"
                  value={config.pose}
                  onChange={(e) => setField('pose', e.target.value)}
                  placeholder="1-3 or 1-10 or 1,2,5"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </label>

              {config.engine === 'gnina' && (
                <label className="col-span-2 block">
                  <span className="mb-1 block text-[11px] font-medium opacity-80">GNINA Native Score Term</span>
                  <select
                    value={config.gninaScore}
                    onChange={(e) => setField('gninaScore', e.target.value as GninaScoreType)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="cnnscore">cnnscore</option>
                    <option value="cnnaffinity">cnnaffinity</option>
                    <option value="minimizedaffinity">minimizedaffinity</option>
                  </select>
                </label>
              )}

              <label className="flex items-center gap-2 pt-1 text-[11px]">
                <input
                  type="checkbox"
                  checked={config.includeHetatm}
                  onChange={(e) => setField('includeHetatm', e.target.checked)}
                />
                <span>Keep receptor HETATM (waters/metals)</span>
              </label>
              <label className="flex items-center gap-2 pt-1 text-[11px]">
                <input
                  type="checkbox"
                  checked={config.keepComplexes}
                  onChange={(e) => setField('keepComplexes', e.target.checked)}
                />
                <span>Keep PDB complexes for 3D viewer</span>
              </label>
            </div>
          )}
        </div>
      )}

      {config.inputMode === 'complexes' && (
        <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700/80">
          <div className="mb-1.5 font-semibold">Complexes Mode Settings</div>
          <label className="block">
            <span className="mb-1 block text-[11px] opacity-80">
              Optional <code>ligand_resname</code> (only if PDB holds cofactors/ions)
            </span>
            <input
              type="text"
              value={config.complexLigandResname}
              onChange={(e) => setField('complexLigandResname', e.target.value)}
              placeholder="e.g. LIG or E20 (leave blank for auto-detect)"
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
            />
          </label>
          <p className="mt-2 text-[11px] text-slate-500">
            Pre-built complexes carry no docking score, so Dock2MD skips ranking and runs PLIP 3.0.0 directly on each complex.
          </p>
        </div>
      )}

      {/* 2. Pre-PLIP Population Selection (docking mode) */}
      {config.inputMode === 'docking' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700/80">
          <button
            type="button"
            onClick={() => setOpenSec((s) => ({ ...s, selection: !s.selection }))}
            className="flex w-full items-center justify-between px-3 py-2 text-left font-semibold text-slate-800 dark:text-slate-100"
          >
            <span>2. Pre-PLIP Population Selection</span>
            <span className="flex items-center gap-1.5 font-mono text-[10px] font-normal text-slate-500">
              {config.selectionEnabled ? `${config.selectionCriterion} (${config.selectionUnit})` : 'Off'}
              {openSec.selection ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </span>
          </button>
          {openSec.selection && (
            <div className="space-y-2 border-t border-slate-200/80 p-3 dark:border-slate-700/60">
              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={config.selectionEnabled}
                  onChange={(e) => setField('selectionEnabled', e.target.checked)}
                />
                <span>Filter population by docking score before running PLIP</span>
              </label>

              {config.selectionEnabled && (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <label className="col-span-2 block">
                    <span className="mb-1 block text-[11px] opacity-80">Criterion (mutually exclusive)</span>
                    <select
                      value={config.selectionCriterion}
                      onChange={(e) => setField('selectionCriterion', e.target.value as SelectionCriterion)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      <option value="top_n">top_n (best N)</option>
                      <option value="top_percent">top_percent (best N%)</option>
                      <option value="score_threshold">score_threshold (cutoff)</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-[11px] opacity-80">
                      {config.selectionCriterion === 'score_threshold'
                        ? 'Threshold'
                        : config.selectionCriterion === 'top_percent'
                        ? 'Percent %'
                        : 'Count N'}
                    </span>
                    {config.selectionCriterion === 'score_threshold' ? (
                      <input
                        type="number"
                        step="0.5"
                        value={config.selectionThreshold}
                        onChange={(e) => setField('selectionThreshold', Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    ) : config.selectionCriterion === 'top_percent' ? (
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={config.selectionTopPercent}
                        onChange={(e) => setField('selectionTopPercent', Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    ) : (
                      <input
                        type="number"
                        min={1}
                        max={150}
                        value={config.selectionTopN}
                        onChange={(e) => setField('selectionTopN', Number(e.target.value))}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
                      />
                    )}
                  </label>

                  <div className="col-span-3 flex items-center gap-3 text-[11px]">
                    <span className="font-medium opacity-80">Unit:</span>
                    {(['compound', 'pose'] as const).map((u) => (
                      <label key={u} className="flex items-center gap-1">
                        <input
                          type="radio"
                          name="sel_unit"
                          checked={config.selectionUnit === u}
                          onChange={() => setField('selectionUnit', u)}
                        />
                        <span className="font-mono">{u}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 3. Binding & Complex Requirements */}
      {config.inputMode !== 'complexes' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700/80">
          <button
            type="button"
            onClick={() => setOpenSec((s) => ({ ...s, requirements: !s.requirements }))}
            className="flex w-full items-center justify-between px-3 py-2 text-left font-semibold text-slate-800 dark:text-slate-100"
          >
            <span>3. Binding / Complex Requirements</span>
            <span className="flex items-center gap-1.5 font-mono text-[10px] font-normal text-slate-500">
              {config.reqMode === 'none'
                ? 'Off'
                : config.reqMode === 'binding'
                ? `binding (${config.bindingReqBehavior})`
                : 'complex (AND/OR)'}
              {openSec.requirements ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </span>
          </button>
          {openSec.requirements && (
            <div className="space-y-2.5 border-t border-slate-200/80 p-3 dark:border-slate-700/60">
              <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                {(
                  [
                    ['none', 'None'],
                    ['binding', 'Binding (Flat)'],
                    ['complex', 'Complex (AND/OR)'],
                  ] as const
                ).map(([val, lbl]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setField('reqMode', val)}
                    className={`rounded-lg border px-2 py-1.5 font-semibold transition ${
                      config.reqMode === val
                        ? 'border-teal-500 bg-teal-600 text-white'
                        : 'border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {config.reqMode === 'binding' && (
                <div className="space-y-2">
                  <div className="flex items-center gap-3 text-[11px]">
                    <span className="font-medium opacity-80">Mode:</span>
                    {(['filter', 'penalize'] as const).map((m) => (
                      <label key={m} className="flex items-center gap-1">
                        <input
                          type="radio"
                          name="req_behavior"
                          checked={config.bindingReqBehavior === m}
                          onChange={() => setField('bindingReqBehavior', m)}
                        />
                        <span className="font-mono">{m}</span>
                        <span className="opacity-65">
                          {m === 'filter' ? '(exclude failing)' : '(soft penalty metric)'}
                        </span>
                      </label>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    {config.essentialResidues.map((row, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={row.residue}
                          onChange={(e) => {
                            const next = [...config.essentialResidues];
                            next[idx] = { ...next[idx], residue: e.target.value };
                            setField('essentialResidues', next);
                          }}
                          placeholder="A:PHE295"
                          className="w-28 rounded-lg border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                        />
                        <select
                          value={row.interaction}
                          onChange={(e) => {
                            const next = [...config.essentialResidues];
                            next[idx] = { ...next[idx], interaction: e.target.value };
                            setField('essentialResidues', next);
                          }}
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900"
                        >
                          {INTERACTION_TYPES.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setField(
                              'essentialResidues',
                              config.essentialResidues.filter((_, i) => i !== idx)
                            )
                          }
                          className="rounded-md p-1 text-rose-600 hover:bg-rose-500/10"
                          title="Remove rule"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setField('essentialResidues', [
                          ...config.essentialResidues,
                          { residue: 'A:TRP86', interaction: 'pi_stacking' },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <Plus className="h-3 w-3" /> Add Essential Residue
                    </button>
                  </div>
                </div>
              )}

              {config.reqMode === 'complex' && (
                <div className="space-y-2">
                  <p className="text-[11px] text-slate-500">
                    All clauses below must hold (<code>mandatory.all_of</code>). Add an <code>any_of</code> group for OR logic.
                  </p>
                  {config.complexClauses.map((clause, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 p-2 dark:border-slate-700 dark:bg-slate-900/50"
                    >
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="font-mono text-[10px] font-bold uppercase text-teal-700 dark:text-teal-300">
                          {clause.kind === 'single' ? `Clause ${idx + 1}: MUST` : `Clause ${idx + 1}: ANY OF (OR)`}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setField(
                              'complexClauses',
                              config.complexClauses.filter((_, i) => i !== idx)
                            )
                          }
                          className="text-rose-600 hover:text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {clause.kind === 'single' ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={clause.residue}
                            onChange={(e) => {
                              const next = [...config.complexClauses];
                              next[idx] = { ...next[idx], residue: e.target.value };
                              setField('complexClauses', next);
                            }}
                            placeholder="A:TYR341"
                            className="w-28 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                          />
                          <select
                            value={clause.interaction}
                            onChange={(e) => {
                              const next = [...config.complexClauses];
                              next[idx] = { ...next[idx], interaction: e.target.value };
                              setField('complexClauses', next);
                            }}
                            className="flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900"
                          >
                            {INTERACTION_TYPES.map((t) => (
                              <option key={t.value} value={t.value}>
                                {t.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {clause.options.map((opt, oIdx) => (
                            <div key={oIdx} className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={opt.residue}
                                onChange={(e) => {
                                  const next = [...config.complexClauses];
                                  const opts = [...next[idx].options];
                                  opts[oIdx] = { ...opts[oIdx], residue: e.target.value };
                                  next[idx] = { ...next[idx], options: opts };
                                  setField('complexClauses', next);
                                }}
                                placeholder="A:PHE295"
                                className="w-28 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                              />
                              <select
                                value={opt.interaction}
                                onChange={(e) => {
                                  const next = [...config.complexClauses];
                                  const opts = [...next[idx].options];
                                  opts[oIdx] = { ...opts[oIdx], interaction: e.target.value };
                                  next[idx] = { ...next[idx], options: opts };
                                  setField('complexClauses', next);
                                }}
                                className="flex-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-900"
                              >
                                {INTERACTION_TYPES.map((t) => (
                                  <option key={t.value} value={t.value}>
                                    {t.label}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...config.complexClauses];
                                  next[idx] = {
                                    ...next[idx],
                                    options: next[idx].options.filter((_, j) => j !== oIdx),
                                  };
                                  setField('complexClauses', next);
                                }}
                                className="text-rose-600"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...config.complexClauses];
                              next[idx] = {
                                ...next[idx],
                                options: [...next[idx].options, { residue: 'A:TRP86', interaction: 'pi_stacking' }],
                              };
                              setField('complexClauses', next);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-0.5 text-[10px] dark:border-slate-700"
                          >
                            <Plus className="h-3 w-3" /> Add OR option
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setField('complexClauses', [
                          ...config.complexClauses,
                          { kind: 'single', residue: 'A:PHE295', interaction: 'hydrogen_bond', options: [] },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <Plus className="h-3 w-3" /> Add MUST Clause
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setField('complexClauses', [
                          ...config.complexClauses,
                          {
                            kind: 'any_of',
                            residue: '',
                            interaction: 'any',
                            options: [
                              { residue: 'A:PHE295', interaction: 'hydrogen_bond' },
                              { residue: 'A:TRP86', interaction: 'pi_stacking' },
                            ],
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 text-[11px] font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <Plus className="h-3 w-3" /> Add ANY_OF (OR) Group
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 4. Full Ranking Engine */}
      {config.inputMode !== 'complexes' && (
        <div className="rounded-xl border border-teal-500/35 dark:border-teal-500/30">
          <button
            type="button"
            onClick={() => setOpenSec((s) => ({ ...s, ranking: !s.ranking }))}
            className="flex w-full items-center justify-between px-3 py-2 text-left font-semibold text-teal-900 dark:text-teal-100"
          >
            <span className="flex items-center gap-1.5">
              <Sliders className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              4. Full Ranking Engine ({enabledMetrics.length} metric{enabledMetrics.length === 1 ? '' : 's'})
            </span>
            <span className="flex items-center gap-1.5 font-mono text-[10px] font-normal text-slate-500">
              {config.rankingEnabled ? config.strategy : 'Off'}
              {openSec.ranking ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </span>
          </button>

          {openSec.ranking && (
            <div className="space-y-3 border-t border-slate-200/80 p-3 dark:border-slate-700/60">
              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={config.rankingEnabled}
                  onChange={(e) => setField('rankingEnabled', e.target.checked)}
                />
                <span>Enable multi-metric ranking (<code>final_ranking.csv</code>)</span>
              </label>

              {config.rankingEnabled && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-medium opacity-80">Strategy</span>
                      <select
                        value={config.strategy}
                        onChange={(e) => setField('strategy', e.target.value as RankingStrategy)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                      >
                        <option value="weighted_rank_sum">weighted_rank_sum</option>
                        <option value="rank_sum">rank_sum (equal weights)</option>
                        <option value="lexicographic">lexicographic (ordered priority)</option>
                        <option value="single">single (1 metric only)</option>
                      </select>
                    </label>

                    <label className="block">
                      <span className="mb-1 block text-[11px] font-medium opacity-80">Primary Pose Metric</span>
                      <select
                        value={config.primaryMetric}
                        onChange={(e) => setField('primaryMetric', e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                      >
                        {primaryOptions.map((pm) => (
                          <option key={pm} value={pm}>
                            {pm}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {contractWarnings.length > 0 && (
                    <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-[11px] text-amber-900 dark:text-amber-200">
                      {contractWarnings.map((w, i) => (
                        <div key={i} className="flex items-start gap-1.5">
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Live Effective Weight Stacked Bar (weighted_rank_sum) */}
                  {config.strategy === 'weighted_rank_sum' && enabledMetrics.length > 0 && totalWeight > 0 && (
                    <div className="space-y-1">
                      <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        {enabledMetrics.map((mid, idx) => {
                          const w = Math.max(0, Number(config.metrics[mid]?.weight || 0));
                          const pct = (w / totalWeight) * 100;
                          const palette = [
                            '#0d9488',
                            '#2563eb',
                            '#7c3aed',
                            '#d97706',
                            '#059669',
                            '#db2777',
                            '#4f46e5',
                          ];
                          return (
                            <div
                              key={mid}
                              style={{ width: `${pct}%`, backgroundColor: palette[idx % palette.length] }}
                              title={`${METRIC_META[mid].label}: ${pct.toFixed(0)}%`}
                            />
                          );
                        })}
                      </div>
                      <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[10px] text-slate-500">
                        {enabledMetrics.map((mid) => {
                          const w = Math.max(0, Number(config.metrics[mid]?.weight || 0));
                          const pct = Math.round((w / totalWeight) * 100);
                          return (
                            <span key={mid} className="font-mono">
                              {mid.replace(/_coverage|_satisfaction|_per_heavy_atom/, '')}: <strong>{pct}%</strong>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Metrics List */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                      <span>
                        Canonical Metrics {config.strategy === 'lexicographic' ? '(↑↓ = tie-break order)' : ''}
                      </span>
                      {config.strategy === 'weighted_rank_sum' && (
                        <span>Drag Slider or Type Weight (auto-normalized)</span>
                      )}
                    </div>

                    {visibleMetrics.map((mid) => {
                      const meta = METRIC_META[mid];
                      const m = config.metrics[mid];
                      const effPct =
                        m.enabled && totalWeight > 0
                          ? Math.round((Math.max(0, Number(m.weight || 0)) / totalWeight) * 100)
                          : 0;
                      const penalizeLocked =
                        meta.needsPenalize && !(config.reqMode === 'binding' && config.bindingReqBehavior === 'penalize');

                      return (
                        <div
                          key={mid}
                          className={`rounded-lg border p-2 transition ${
                            m.enabled
                              ? 'border-teal-500/40 bg-teal-500/5'
                              : 'border-slate-200/80 dark:border-slate-800'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <label className="flex cursor-pointer items-center gap-2">
                              <input
                                type="checkbox"
                                checked={m.enabled}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  if (checked && meta.needsPenalize && penalizeLocked) {
                                    // Automatically switch requirements to binding_requirements.mode: penalize for convenience
                                    onChange({
                                      ...config,
                                      reqMode: 'binding',
                                      bindingReqBehavior: 'penalize',
                                      metrics: { ...config.metrics, [mid]: { ...m, enabled: true } },
                                    });
                                    return;
                                  }
                                  updateMetric(mid, { enabled: checked });
                                }}
                              />
                              <div>
                                <div className="font-mono text-[11px] font-semibold">{meta.label}</div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400">{meta.shortDesc}</div>
                              </div>
                            </label>

                            <div className="flex items-center gap-1">
                              {config.strategy === 'lexicographic' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => moveMetric(mid, -1)}
                                    className="rounded border border-slate-300 p-0.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                                    title="Move priority up"
                                  >
                                    <ArrowUp className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => moveMetric(mid, 1)}
                                    className="rounded border border-slate-300 p-0.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
                                    title="Move priority down"
                                  >
                                    <ArrowDown className="h-3 w-3" />
                                  </button>
                                </>
                              )}

                              {config.strategy === 'weighted_rank_sum' && m.enabled && (
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="range"
                                    min={0}
                                    max={1}
                                    step={0.05}
                                    value={Math.min(1, Math.max(0, Number(m.weight || 0)))}
                                    onChange={(e) => updateMetric(mid, { weight: Number(e.target.value) })}
                                    className="h-1.5 w-16 cursor-pointer accent-teal-600"
                                    title="Drag to adjust relative weight"
                                  />
                                  <input
                                    type="number"
                                    min={0}
                                    step={0.05}
                                    value={m.weight}
                                    onChange={(e) => updateMetric(mid, { weight: Number(e.target.value) })}
                                    className="w-14 rounded border border-slate-300 bg-white px-1 py-0.5 text-right font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                                  />
                                  <span className="w-8 text-right font-mono text-[10px] font-semibold text-teal-700 dark:text-teal-300">
                                    {effPct}%
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Metric-specific nested configuration panels */}
                          {m.enabled && mid === 'important_residue_coverage' && (
                            <div className="mt-2 space-y-1.5 border-t border-teal-500/20 pt-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-semibold opacity-80">Key Residues (weighted)</span>
                                <label className="flex items-center gap-1.5 text-[10px] font-medium">
                                  <input
                                    type="checkbox"
                                    checked={config.importantGeometry}
                                    onChange={(e) => setField('importantGeometry', e.target.checked)}
                                  />
                                  <span>
                                    <code>geometry: true</code> (distance-graded)
                                  </span>
                                </label>
                              </div>
                              {config.importantResidues.map((r, rIdx) => (
                                <div key={rIdx} className="flex items-center gap-1">
                                  <input
                                    type="text"
                                    value={r.residue}
                                    onChange={(e) => {
                                      const next = [...config.importantResidues];
                                      next[rIdx] = { ...next[rIdx], residue: e.target.value };
                                      setField('importantResidues', next);
                                    }}
                                    placeholder="A:PHE295"
                                    className="w-24 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                                  />
                                  <select
                                    value={r.interaction}
                                    onChange={(e) => {
                                      const next = [...config.importantResidues];
                                      next[rIdx] = { ...next[rIdx], interaction: e.target.value };
                                      setField('importantResidues', next);
                                    }}
                                    className="flex-1 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] dark:border-slate-700 dark:bg-slate-900"
                                  >
                                    {INTERACTION_TYPES.map((t) => (
                                      <option key={t.value} value={t.value}>
                                        {t.label}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="number"
                                    min={0.1}
                                    step={0.5}
                                    value={r.weight}
                                    title="Residue relative weight"
                                    onChange={(e) => {
                                      const next = [...config.importantResidues];
                                      next[rIdx] = { ...next[rIdx], weight: Number(e.target.value) };
                                      setField('importantResidues', next);
                                    }}
                                    className="w-12 rounded border border-slate-300 bg-white px-1 py-0.5 text-right font-mono text-[10px] dark:border-slate-700 dark:bg-slate-900"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setField(
                                        'importantResidues',
                                        config.importantResidues.filter((_, j) => j !== rIdx)
                                      )
                                    }
                                    className="text-rose-600"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              ))}
                              <button
                                type="button"
                                onClick={() =>
                                  setField('importantResidues', [
                                    ...config.importantResidues,
                                    { residue: 'A:TYR341', interaction: 'any', weight: 1.0 },
                                  ])
                                }
                                className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-0.5 text-[10px] dark:border-slate-700"
                              >
                                <Plus className="h-3 w-3" /> Add Residue
                              </button>
                            </div>
                          )}

                          {m.enabled && mid === 'binding_site_coverage' && (
                            <div className="mt-2 border-t border-teal-500/20 pt-2">
                              <span className="mb-1 block text-[10px] font-semibold opacity-80">
                                Pocket Residues (comma-separated, unweighted)
                              </span>
                              <input
                                type="text"
                                value={config.bindingSiteText}
                                onChange={(e) => setField('bindingSiteText', e.target.value)}
                                placeholder="A:TYR72, A:TRP86, A:PHE295, A:TYR341"
                                className="w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
                              />
                            </div>
                          )}

                          {m.enabled && mid === 'interaction_similarity' && (
                            <div className="mt-2 space-y-2 border-t border-teal-500/20 pt-2">
                              <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onChange({
                                      ...config,
                                      similaritySource: 'profile_csv',
                                      similarityGeometry: false,
                                    })
                                  }
                                  className={`rounded-md border px-2 py-1 font-semibold ${
                                    config.similaritySource === 'profile_csv'
                                      ? 'border-teal-500 bg-teal-600 text-white'
                                      : 'border-slate-300 dark:border-slate-700'
                                  }`}
                                >
                                  Curated profile_csv (DD-205)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setField('similaritySource', 'pose')}
                                  className={`rounded-md border px-2 py-1 font-semibold ${
                                    config.similaritySource === 'pose'
                                      ? 'border-teal-500 bg-teal-600 text-white'
                                      : 'border-slate-300 dark:border-slate-700'
                                  }`}
                                >
                                  Reference Binder Pose
                                </button>
                              </div>

                              {config.similaritySource === 'profile_csv' ? (
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between text-[10px] opacity-80">
                                    <span>Edit curated <code>interaction_profile.csv</code> or upload CSV:</span>
                                    <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-300 px-1.5 py-0.5 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
                                      <Upload className="h-3 w-3" />
                                      <span>{profileCsvFile ? profileCsvFile.name : 'Upload CSV'}</span>
                                      <input
                                        type="file"
                                        accept=".csv"
                                        className="hidden"
                                        onChange={(e) => onProfileCsvFile(e.target.files?.[0] || null)}
                                      />
                                    </label>
                                  </div>
                                  <YamlCodeEditor
                                    value={config.profileCsvText}
                                    onChange={(next) => {
                                      onProfileCsvFile(null);
                                      setField('profileCsvText', next);
                                    }}
                                    filename="interaction_profile.csv"
                                    heightPx={115}
                                    language="csv"
                                  />
                                  <p className="text-[10px] text-slate-500">
                                    Note: <code>geometry.enabled</code> stays <code>false</code> for curated profiles; omit distance bands on <code>hydrophobic</code> rows.
                                  </p>
                                </div>
                              ) : (
                                <div className="space-y-1.5">
                                  <label className="block text-[10px]">
                                    <span className="mb-0.5 block font-medium">
                                      Known Binder Pose (<code>.pdb</code> / <code>.sdf</code> / <code>.pdbqt</code>)
                                    </span>
                                    <input
                                      type="file"
                                      accept=".pdb,.sdf,.sd,.mol2,.pdbqt"
                                      onChange={(e) => onRefPoseFile(e.target.files?.[0] || null)}
                                      className="w-full text-[10px]"
                                    />
                                  </label>
                                  <label className="block text-[10px]">
                                    <span className="mb-0.5 block font-medium">
                                      Optional <code>ligand_reference</code> (<code>.sdf</code>, for bare PDB/PDBQT pose)
                                    </span>
                                    <input
                                      type="file"
                                      accept=".sdf,.sd,.mol2"
                                      onChange={(e) => onRefLigandFile(e.target.files?.[0] || null)}
                                      className="w-full text-[10px]"
                                    />
                                  </label>
                                  <label className="flex items-center gap-1.5 text-[10px] font-medium">
                                    <input
                                      type="checkbox"
                                      checked={config.similarityGeometry}
                                      onChange={(e) => setField('similarityGeometry', e.target.checked)}
                                    />
                                    <span>
                                      <code>geometry: true</code> (reference-distance graded Jaccard)
                                    </span>
                                  </label>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
