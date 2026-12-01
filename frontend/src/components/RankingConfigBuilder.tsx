import React from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Plus, Trash2, Upload } from 'lucide-react';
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
    shortDesc: 'Weighted key-residue fraction (+ optional geometry grading)',
  },
  binding_site_coverage: {
    label: 'binding_site_coverage',
    shortDesc: 'Unweighted fraction of pocket residues engaged',
  },
  interaction_similarity: {
    label: 'interaction_similarity',
    shortDesc: 'Overlap vs reference pose (Jaccard) or curated profile_csv',
  },
  essential_residue_satisfaction: {
    label: 'essential_residue_satisfaction',
    shortDesc: 'Soft penalty fraction (requires mode: penalize)',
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
        { kind: 'single', residue: 'A:TYR341', interaction: 'any', options: [] },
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
      { kind: 'single', residue: 'A:PHE295', interaction: 'hydrogen_bond', options: [] },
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

const BAR_PALETTE = ['#2A3BCB', '#2E8B57', '#B47B19', '#8250DF', '#008B8B', '#C84B31', '#4A5260'];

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
  const [openSec, setOpenSec] = React.useState({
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
  const totalWeight = enabledMetrics.reduce(
    (acc, m) => acc + Math.max(0, Number(config.metrics[m]?.weight || 0)),
    0
  );

  const contractWarnings: string[] = [];
  if (config.inputMode !== 'complexes' && config.rankingEnabled) {
    if (enabledMetrics.length === 0) {
      contractWarnings.push('Enable at least one ranking metric (or turn ranking off).');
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
      contractWarnings.push('essential_residue_satisfaction requires binding requirements in "penalize" mode.');
    }
    if (
      config.metrics.interaction_similarity?.enabled &&
      config.similaritySource === 'pose' &&
      !refPoseFile
    ) {
      contractWarnings.push('Reference Pose mode requires an uploaded reference pose (or switch to profile_csv).');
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
    <div className="text-xs" style={{ borderTop: '1px solid var(--rule)' }}>
      {/* 1. Docking Engine & Pose Settings */}
      {config.inputMode === 'docking' && (
        <div style={{ borderBottom: '1px solid var(--rule)' }}>
          <button
            type="button"
            onClick={() => setOpenSec((s) => ({ ...s, input: !s.input }))}
            className="flex w-full items-center justify-between py-2.5 text-left"
          >
            <span className="text-[13px] font-semibold" style={{ color: 'var(--ink)' }}>
              1. Engine, poses & complex build
            </span>
            <span className="d2m-mono flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--ink-3)' }}>
              {config.engine} · pose {config.pose}
              {openSec.input ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </span>
          </button>
          {openSec.input && (
            <div className="grid grid-cols-2 gap-2.5 pb-3.5 pt-1">
              <label className="block">
                <span className="mb-1 block text-xs" style={{ color: 'var(--ink-2)' }}>
                  Engine format
                </span>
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
                  className="d2m-input w-full"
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
                <span className="mb-1 block text-xs" style={{ color: 'var(--ink-2)' }}>
                  Pose spec (≤150 total)
                </span>
                <input
                  type="text"
                  value={config.pose}
                  onChange={(e) => setField('pose', e.target.value)}
                  placeholder="1-3 or 1-10 or 1,2,5"
                  className="d2m-input d2m-mono w-full"
                />
              </label>

              {config.engine === 'gnina' && (
                <label className="col-span-2 block">
                  <span className="mb-1 block text-xs" style={{ color: 'var(--ink-2)' }}>
                    GNINA native score term
                  </span>
                  <select
                    value={config.gninaScore}
                    onChange={(e) => setField('gninaScore', e.target.value as GninaScoreType)}
                    className="d2m-input d2m-mono w-full"
                  >
                    <option value="cnnscore">cnnscore</option>
                    <option value="cnnaffinity">cnnaffinity</option>
                    <option value="minimizedaffinity">minimizedaffinity</option>
                  </select>
                </label>
              )}

              <label className="flex items-center gap-2 pt-0.5 text-xs" style={{ color: 'var(--ink-2)' }}>
                <input
                  type="checkbox"
                  checked={config.includeHetatm}
                  onChange={(e) => setField('includeHetatm', e.target.checked)}
                />
                <span>Keep receptor HETATM</span>
              </label>
              <label className="flex items-center gap-2 pt-0.5 text-xs" style={{ color: 'var(--ink-2)' }}>
                <input
                  type="checkbox"
                  checked={config.keepComplexes}
                  onChange={(e) => setField('keepComplexes', e.target.checked)}
                />
                <span>Keep 3D complex PDBs</span>
              </label>
            </div>
          )}
        </div>
      )}

      {config.inputMode === 'complexes' && (
        <div className="py-3" style={{ borderBottom: '1px solid var(--rule)' }}>
          <div className="mb-1.5 text-[13px] font-semibold" style={{ color: 'var(--ink)' }}>
            Complexes mode settings
          </div>
          <label className="block">
            <span className="mb-1 block text-xs" style={{ color: 'var(--ink-2)' }}>
              Optional <code className="d2m-mono">ligand_resname</code> (only when cofactors/ions are present)
            </span>
            <input
              type="text"
              value={config.complexLigandResname}
              onChange={(e) => setField('complexLigandResname', e.target.value)}
              placeholder="Leave blank for auto-detect"
              className="d2m-input d2m-mono w-full"
            />
          </label>
          <p className="mt-2 mb-0 text-xs" style={{ color: 'var(--ink-3)' }}>
            Pre-built complexes carry no docking score, so ranking is disabled and PLIP 3.0.0 runs directly on each PDB.
          </p>
        </div>
      )}

      {/* 2. Pre-PLIP Population Selection */}
      {config.inputMode === 'docking' && (
        <div style={{ borderBottom: '1px solid var(--rule)' }}>
          <button
            type="button"
            onClick={() => setOpenSec((s) => ({ ...s, selection: !s.selection }))}
            className="flex w-full items-center justify-between py-2.5 text-left"
          >
            <span className="text-[13px] font-semibold" style={{ color: 'var(--ink)' }}>
              2. Pre-PLIP population selection
            </span>
            <span className="d2m-mono flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--ink-3)' }}>
              {config.selectionEnabled ? `${config.selectionCriterion} (${config.selectionUnit})` : 'Off'}
              {openSec.selection ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </span>
          </button>
          {openSec.selection && (
            <div className="space-y-2.5 pb-3.5 pt-1">
              <label className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--ink)' }}>
                <input
                  type="checkbox"
                  checked={config.selectionEnabled}
                  onChange={(e) => setField('selectionEnabled', e.target.checked)}
                />
                <span>Filter candidates by score before running PLIP</span>
              </label>

              {config.selectionEnabled && (
                <div className="grid grid-cols-3 gap-2">
                  <label className="col-span-2 block">
                    <span className="mb-1 block text-xs" style={{ color: 'var(--ink-2)' }}>
                      Criterion
                    </span>
                    <select
                      value={config.selectionCriterion}
                      onChange={(e) => setField('selectionCriterion', e.target.value as SelectionCriterion)}
                      className="d2m-input w-full"
                    >
                      <option value="top_n">top_n (best N)</option>
                      <option value="top_percent">top_percent (best N%)</option>
                      <option value="score_threshold">score_threshold (cutoff)</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-xs" style={{ color: 'var(--ink-2)' }}>
                      {config.selectionCriterion === 'score_threshold'
                        ? 'Threshold'
                        : config.selectionCriterion === 'top_percent'
                        ? 'Percent'
                        : 'Count'}
                    </span>
                    {config.selectionCriterion === 'score_threshold' ? (
                      <input
                        type="number"
                        step="0.5"
                        value={config.selectionThreshold}
                        onChange={(e) => setField('selectionThreshold', Number(e.target.value))}
                        className="d2m-input d2m-mono w-full"
                      />
                    ) : config.selectionCriterion === 'top_percent' ? (
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={config.selectionTopPercent}
                        onChange={(e) => setField('selectionTopPercent', Number(e.target.value))}
                        className="d2m-input d2m-mono w-full"
                      />
                    ) : (
                      <input
                        type="number"
                        min={1}
                        max={150}
                        value={config.selectionTopN}
                        onChange={(e) => setField('selectionTopN', Number(e.target.value))}
                        className="d2m-input d2m-mono w-full"
                      />
                    )}
                  </label>

                  <div className="col-span-3 flex items-center gap-4 text-xs" style={{ color: 'var(--ink-2)' }}>
                    <span>Unit:</span>
                    {(['compound', 'pose'] as const).map((u) => (
                      <label key={u} className="d2m-mono flex items-center gap-1.5">
                        <input
                          type="radio"
                          name="sel_unit"
                          checked={config.selectionUnit === u}
                          onChange={() => setField('selectionUnit', u)}
                        />
                        {u}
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
        <div style={{ borderBottom: '1px solid var(--rule)' }}>
          <button
            type="button"
            onClick={() => setOpenSec((s) => ({ ...s, requirements: !s.requirements }))}
            className="flex w-full items-center justify-between py-2.5 text-left"
          >
            <span className="text-[13px] font-semibold" style={{ color: 'var(--ink)' }}>
              3. Binding / complex requirements
            </span>
            <span className="d2m-mono flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--ink-3)' }}>
              {config.reqMode === 'none'
                ? 'Off'
                : config.reqMode === 'binding'
                ? `binding (${config.bindingReqBehavior})`
                : 'complex (AND/OR)'}
              {openSec.requirements ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </span>
          </button>
          {openSec.requirements && (
            <div className="space-y-3 pb-3.5 pt-1">
              <div
                className="grid grid-cols-3 overflow-hidden rounded-[2px] border text-xs"
                style={{ borderColor: 'var(--rule-strong)' }}
              >
                {(
                  [
                    ['none', 'None'],
                    ['binding', 'Binding (flat)'],
                    ['complex', 'Complex (AND/OR)'],
                  ] as const
                ).map(([val, lbl], idx) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setField('reqMode', val)}
                    className={`px-2 py-1.5 font-medium transition ${idx > 0 ? 'border-l' : ''}`}
                    style={
                      config.reqMode === val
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
                    {lbl}
                  </button>
                ))}
              </div>

              {config.reqMode === 'binding' && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-4 text-xs" style={{ color: 'var(--ink-2)' }}>
                    <span>Mode:</span>
                    {(['filter', 'penalize'] as const).map((m) => (
                      <label key={m} className="flex items-center gap-1.5">
                        <input
                          type="radio"
                          name="req_behavior"
                          checked={config.bindingReqBehavior === m}
                          onChange={() => setField('bindingReqBehavior', m)}
                        />
                        <span className="d2m-mono" style={{ color: 'var(--ink)' }}>
                          {m}
                        </span>
                        <span style={{ color: 'var(--ink-3)' }}>
                          {m === 'filter' ? '(exclude failing)' : '(soft metric)'}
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
                          className="d2m-input d2m-mono w-28"
                        />
                        <select
                          value={row.interaction}
                          onChange={(e) => {
                            const next = [...config.essentialResidues];
                            next[idx] = { ...next[idx], interaction: e.target.value };
                            setField('essentialResidues', next);
                          }}
                          className="d2m-input flex-1"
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
                          className="p-1.5"
                          style={{ color: 'var(--refused)' }}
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
                      className="d2m-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-xs"
                    >
                      <Plus className="h-3 w-3" /> Add essential residue
                    </button>
                  </div>
                </div>
              )}

              {config.reqMode === 'complex' && (
                <div className="space-y-2">
                  <p className="m-0 text-xs" style={{ color: 'var(--ink-3)' }}>
                    All clauses below must hold (<code className="d2m-mono">mandatory.all_of</code>).
                  </p>
                  {config.complexClauses.map((clause, idx) => (
                    <div
                      key={idx}
                      className="rounded-[2px] border p-2.5"
                      style={{ borderColor: 'var(--rule)', backgroundColor: 'var(--raised)' }}
                    >
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="d2m-mono text-[11px] font-semibold" style={{ color: 'var(--ink)' }}>
                          {clause.kind === 'single' ? `Clause ${idx + 1} · MUST` : `Clause ${idx + 1} · ANY OF`}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setField(
                              'complexClauses',
                              config.complexClauses.filter((_, i) => i !== idx)
                            )
                          }
                          style={{ color: 'var(--refused)' }}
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
                            className="d2m-input d2m-mono w-28"
                          />
                          <select
                            value={clause.interaction}
                            onChange={(e) => {
                              const next = [...config.complexClauses];
                              next[idx] = { ...next[idx], interaction: e.target.value };
                              setField('complexClauses', next);
                            }}
                            className="d2m-input flex-1"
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
                                className="d2m-input d2m-mono w-28"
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
                                className="d2m-input flex-1"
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
                                style={{ color: 'var(--refused)' }}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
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
                            className="d2m-btn-secondary inline-flex items-center gap-1 px-2 py-0.5 text-xs"
                          >
                            <Plus className="h-3 w-3" /> Add OR option
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setField('complexClauses', [
                          ...config.complexClauses,
                          { kind: 'single', residue: 'A:PHE295', interaction: 'hydrogen_bond', options: [] },
                        ])
                      }
                      className="d2m-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-xs"
                    >
                      <Plus className="h-3 w-3" /> Add MUST clause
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
                      className="d2m-btn-secondary inline-flex items-center gap-1 px-2.5 py-1 text-xs"
                    >
                      <Plus className="h-3 w-3" /> Add ANY_OF group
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
        <div>
          <button
            type="button"
            onClick={() => setOpenSec((s) => ({ ...s, ranking: !s.ranking }))}
            className="flex w-full items-center justify-between py-2.5 text-left"
          >
            <span className="text-[13px] font-semibold" style={{ color: 'var(--ink)' }}>
              4. Full ranking engine ({enabledMetrics.length} metric{enabledMetrics.length === 1 ? '' : 's'})
            </span>
            <span className="d2m-mono flex items-center gap-1.5 text-[11px]" style={{ color: 'var(--ink-3)' }}>
              {config.rankingEnabled ? config.strategy : 'Off'}
              {openSec.ranking ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </span>
          </button>

          {openSec.ranking && (
            <div className="space-y-3 pb-2 pt-1">
              <label className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--ink)' }}>
                <input
                  type="checkbox"
                  checked={config.rankingEnabled}
                  onChange={(e) => setField('rankingEnabled', e.target.checked)}
                />
                <span>
                  Write ranked table (<code className="d2m-mono">final_ranking.csv</code>)
                </span>
              </label>

              {config.rankingEnabled && (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block">
                      <span className="mb-1 block text-xs" style={{ color: 'var(--ink-2)' }}>
                        Strategy
                      </span>
                      <select
                        value={config.strategy}
                        onChange={(e) => setField('strategy', e.target.value as RankingStrategy)}
                        className="d2m-input d2m-mono w-full"
                      >
                        <option value="weighted_rank_sum">weighted_rank_sum</option>
                        <option value="rank_sum">rank_sum</option>
                        <option value="lexicographic">lexicographic</option>
                        <option value="single">single</option>
                      </select>
                    </label>

                    <label className="block">
                      <span className="mb-1 block text-xs" style={{ color: 'var(--ink-2)' }}>
                        Primary pose metric
                      </span>
                      <select
                        value={config.primaryMetric}
                        onChange={(e) => setField('primaryMetric', e.target.value)}
                        className="d2m-input d2m-mono w-full"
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
                    <div
                      className="border-l-[3px] px-3 py-2 text-xs"
                      style={{
                        borderLeftColor: 'var(--warn)',
                        backgroundColor: 'var(--warn-wash)',
                        color: 'var(--ink)',
                      }}
                    >
                      {contractWarnings.map((w, i) => (
                        <div key={i}>{w}</div>
                      ))}
                    </div>
                  )}

                  {/* Effective Weight Stacked Bar */}
                  {config.strategy === 'weighted_rank_sum' && enabledMetrics.length > 0 && totalWeight > 0 && (
                    <div className="space-y-1">
                      <div className="flex h-1.5 w-full overflow-hidden" style={{ backgroundColor: 'var(--raised)' }}>
                        {enabledMetrics.map((mid, idx) => {
                          const w = Math.max(0, Number(config.metrics[mid]?.weight || 0));
                          const pct = (w / totalWeight) * 100;
                          return (
                            <div
                              key={mid}
                              style={{ width: `${pct}%`, backgroundColor: BAR_PALETTE[idx % BAR_PALETTE.length] }}
                              title={`${METRIC_META[mid].label}: ${pct.toFixed(0)}%`}
                            />
                          );
                        })}
                      </div>
                      <div className="d2m-mono flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]" style={{ color: 'var(--ink-3)' }}>
                        {enabledMetrics.map((mid) => {
                          const w = Math.max(0, Number(config.metrics[mid]?.weight || 0));
                          const pct = Math.round((w / totalWeight) * 100);
                          return (
                            <span key={mid}>
                              {mid.replace(/_coverage|_satisfaction|_per_heavy_atom/, '')}{' '}
                              <strong style={{ color: 'var(--ink)' }}>{pct}%</strong>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Canonical Metrics Ruled List */}
                  <div style={{ borderTop: '1px solid var(--rule)' }}>
                    {visibleMetrics.map((mid) => {
                      const meta = METRIC_META[mid];
                      const m = config.metrics[mid];
                      const effPct =
                        m.enabled && totalWeight > 0
                          ? Math.round((Math.max(0, Number(m.weight || 0)) / totalWeight) * 100)
                          : 0;
                      const penalizeLocked =
                        meta.needsPenalize &&
                        !(config.reqMode === 'binding' && config.bindingReqBehavior === 'penalize');

                      return (
                        <div
                          key={mid}
                          className="border-b py-2.5"
                          style={{
                            borderColor: 'var(--rule)',
                            borderLeft: m.enabled ? '2px solid var(--accent)' : '2px solid transparent',
                            paddingLeft: '0.6rem',
                          }}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="flex cursor-pointer items-start gap-2">
                              <input
                                type="checkbox"
                                className="mt-0.5"
                                checked={m.enabled}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  if (checked && meta.needsPenalize && penalizeLocked) {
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
                                <div className="d2m-mono text-xs font-semibold" style={{ color: 'var(--ink)' }}>
                                  {meta.label}
                                </div>
                                <div className="text-xs" style={{ color: 'var(--ink-3)' }}>
                                  {meta.shortDesc}
                                </div>
                              </div>
                            </label>

                            <div className="flex items-center gap-1.5">
                              {config.strategy === 'lexicographic' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => moveMetric(mid, -1)}
                                    className="d2m-btn-secondary p-1"
                                    title="Move priority up"
                                  >
                                    <ArrowUp className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => moveMetric(mid, 1)}
                                    className="d2m-btn-secondary p-1"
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
                                    className="h-1.5 w-16 cursor-pointer"
                                    style={{ accentColor: 'var(--accent)' }}
                                    title="Drag to adjust relative weight"
                                  />
                                  <input
                                    type="number"
                                    min={0}
                                    step={0.05}
                                    value={m.weight}
                                    onChange={(e) => updateMetric(mid, { weight: Number(e.target.value) })}
                                    className="d2m-input num w-14"
                                    style={{ minHeight: '26px', padding: '0.15rem 0.35rem' }}
                                  />
                                  <span className="num w-9 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                                    {effPct}%
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Nested metric sub-controls */}
                          {m.enabled && mid === 'important_residue_coverage' && (
                            <div className="mt-2.5 space-y-2 border-t pt-2.5" style={{ borderColor: 'var(--rule)' }}>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-medium" style={{ color: 'var(--ink-2)' }}>
                                  Weighted key residues
                                </span>
                                <label className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--ink)' }}>
                                  <input
                                    type="checkbox"
                                    checked={config.importantGeometry}
                                    onChange={(e) => setField('importantGeometry', e.target.checked)}
                                  />
                                  <code className="d2m-mono text-[11px]">geometry: true</code>
                                </label>
                              </div>
                              {config.importantResidues.map((r, rIdx) => (
                                <div key={rIdx} className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={r.residue}
                                    onChange={(e) => {
                                      const next = [...config.importantResidues];
                                      next[rIdx] = { ...next[rIdx], residue: e.target.value };
                                      setField('importantResidues', next);
                                    }}
                                    placeholder="A:PHE295"
                                    className="d2m-input d2m-mono w-24"
                                    style={{ minHeight: '28px' }}
                                  />
                                  <select
                                    value={r.interaction}
                                    onChange={(e) => {
                                      const next = [...config.importantResidues];
                                      next[rIdx] = { ...next[rIdx], interaction: e.target.value };
                                      setField('importantResidues', next);
                                    }}
                                    className="d2m-input flex-1"
                                    style={{ minHeight: '28px' }}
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
                                    title="Residue weight"
                                    onChange={(e) => {
                                      const next = [...config.importantResidues];
                                      next[rIdx] = { ...next[rIdx], weight: Number(e.target.value) };
                                      setField('importantResidues', next);
                                    }}
                                    className="d2m-input num w-14"
                                    style={{ minHeight: '28px' }}
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setField(
                                        'importantResidues',
                                        config.importantResidues.filter((_, j) => j !== rIdx)
                                      )
                                    }
                                    style={{ color: 'var(--refused)' }}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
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
                                className="d2m-btn-secondary inline-flex items-center gap-1 px-2 py-1 text-xs"
                              >
                                <Plus className="h-3 w-3" /> Add residue
                              </button>
                            </div>
                          )}

                          {m.enabled && mid === 'binding_site_coverage' && (
                            <div className="mt-2.5 border-t pt-2.5" style={{ borderColor: 'var(--rule)' }}>
                              <span className="mb-1 block text-xs" style={{ color: 'var(--ink-2)' }}>
                                Pocket residues (comma-separated, unweighted)
                              </span>
                              <input
                                type="text"
                                value={config.bindingSiteText}
                                onChange={(e) => setField('bindingSiteText', e.target.value)}
                                placeholder="A:TYR72, A:TRP86, A:PHE295, A:TYR341"
                                className="d2m-input d2m-mono w-full"
                              />
                            </div>
                          )}

                          {m.enabled && mid === 'interaction_similarity' && (
                            <div className="mt-2.5 space-y-2.5 border-t pt-2.5" style={{ borderColor: 'var(--rule)' }}>
                              <div
                                className="grid grid-cols-2 overflow-hidden rounded-[2px] border text-xs"
                                style={{ borderColor: 'var(--rule-strong)' }}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    onChange({
                                      ...config,
                                      similaritySource: 'profile_csv',
                                      similarityGeometry: false,
                                    })
                                  }
                                  className="px-2 py-1 font-medium"
                                  style={
                                    config.similaritySource === 'profile_csv'
                                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }
                                      : { backgroundColor: 'var(--surface)', color: 'var(--ink-2)' }
                                  }
                                >
                                  Curated profile_csv
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setField('similaritySource', 'pose')}
                                  className="border-l px-2 py-1 font-medium"
                                  style={
                                    config.similaritySource === 'pose'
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
                                  Reference pose
                                </button>
                              </div>

                              {config.similaritySource === 'profile_csv' ? (
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-2)' }}>
                                    <span>Edit profile inline or upload CSV:</span>
                                    <label className="d2m-btn-secondary inline-flex cursor-pointer items-center gap-1 px-2 py-0.5 text-xs">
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
                                  <p className="m-0 text-[11px]" style={{ color: 'var(--ink-3)' }}>
                                    <code className="d2m-mono">geometry: false</code> is required for curated profiles; omit distance bands on <code className="d2m-mono">hydrophobic</code> rows.
                                  </p>
                                </div>
                              ) : (
                                <div className="space-y-2">
                                  <label className="block text-xs">
                                    <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                                      Known binder pose (<code className="d2m-mono">.pdb / .sdf / .pdbqt</code>)
                                    </span>
                                    <input
                                      type="file"
                                      accept=".pdb,.sdf,.sd,.mol2,.pdbqt"
                                      onChange={(e) => onRefPoseFile(e.target.files?.[0] || null)}
                                      className="d2m-input w-full"
                                    />
                                  </label>
                                  <label className="block text-xs">
                                    <span className="mb-1 block" style={{ color: 'var(--ink-2)' }}>
                                      Optional <code className="d2m-mono">ligand_reference</code> (<code className="d2m-mono">.sdf</code>)
                                    </span>
                                    <input
                                      type="file"
                                      accept=".sdf,.sd,.mol2"
                                      onChange={(e) => onRefLigandFile(e.target.files?.[0] || null)}
                                      className="d2m-input w-full"
                                    />
                                  </label>
                                  <label className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--ink)' }}>
                                    <input
                                      type="checkbox"
                                      checked={config.similarityGeometry}
                                      onChange={(e) => setField('similarityGeometry', e.target.checked)}
                                    />
                                    <span>
                                      <code className="d2m-mono">geometry: true</code> (reference-distance graded Jaccard)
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
