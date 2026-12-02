import {
  METRIC_META,
  needsReceptorInCsvMode,
  parseResidueTokens,
  type MetricId,
  type WorkflowConfigState,
} from './workflowContract';

export interface YamlBuildOptions {
  hasLigands?: boolean;
  hasReceptor?: boolean;
  hasScoresInput?: boolean;
  hasRefLigand?: boolean;
  refPoseFilename?: string;
  refLigandFilename?: string;
}

function safeRefName(name: string | undefined, fallback: string): string {
  if (!name) return fallback;
  const cleaned = name.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^[._]+|[._]+$/g, '');
  return cleaned || fallback;
}

/**
 * Emit strictly mode-valid `workflow_existing_docking.yaml`.
 *
 * Contract invariants verified against Dock2MD (`analysis_workflow_config.py`):
 * - `complexes:` never emits `pose:`, `selection:`, `complex_generation:`, `scores_input:`,
 *   or score-based ranking metrics; interaction-only `ranking:` and requirements are supported.
 * - `interactions_csv:` never emits `pose:`, `selection:`, `complex_generation:`, or `scores_input:`.
 * - `docking:` emits only the active engine/pose/complex/selection/requirements/ranking sections.
 */
export function buildWorkflowYaml(cfg: WorkflowConfigState, opts: YamlBuildOptions = {}): string {
  const lines: string[] = [];

  if (cfg.inputMode === 'docking') {
    lines.push('docking:');
    lines.push('  enabled: true');
    lines.push('  receptor: receptor.pdb');
    lines.push('  path: docking/');
    if (opts.hasLigands) {
      lines.push('  ligand_dir: ligands/');
    }
    lines.push('');
    lines.push(`engine: ${cfg.engine}`);
    if (cfg.engine === 'gnina') {
      lines.push(`gnina_score: ${cfg.gninaScore}`);
    }
    lines.push(`pose: ${cfg.pose.trim() || '1-3'}`);
    if (opts.hasScoresInput) {
      lines.push('scores_input: scores_input.csv');
    }
    lines.push('');
    lines.push('complex_generation:');
    lines.push(`  include_hetatm: ${cfg.includeHetatm ? 'true' : 'false'}`);
    lines.push(`  validate: ${cfg.validateComplex ? 'true' : 'false'}`);

    if (cfg.selectionCriterion !== 'off') {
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
    if (opts.hasReceptor) {
      lines.push('receptor: receptor.pdb');
      lines.push('');
    }
    lines.push('complexes:');
    lines.push('  enabled: true');
    lines.push('  path: complexes_in/');
    if (cfg.complexLigandResname.trim()) {
      lines.push(`  ligand_resname: ${cfg.complexLigandResname.trim()}`);
    }
  } else {
    if (opts.hasReceptor || needsReceptorInCsvMode(cfg)) {
      lines.push('receptor: receptor.pdb');
      lines.push('');
    }
    lines.push('interactions_csv:');
    lines.push('  enabled: true');
    lines.push('  path: prior_run/interactions.csv');
  }

  // Active-site requirements (docking, complexes & interactions_csv when ranking is enabled)
  if (cfg.rankingEnabled) {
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

  // Ranking section
  lines.push('');
  lines.push('ranking:');
  lines.push(`  enabled: ${cfg.rankingEnabled ? 'true' : 'false'}`);
  if (cfg.rankingEnabled) {
    const primaryMetric =
      cfg.inputMode === 'complexes' && METRIC_META[cfg.primaryMetric as MetricId]?.requiresScore
        ? 'hydrogen_bonds'
        : cfg.primaryMetric;
    lines.push(`  strategy: ${cfg.strategy}`);
    lines.push(`  primary_metric: ${primaryMetric}`);
    lines.push('  metrics:');
    const needsWeights = cfg.strategy === 'weighted_rank_sum';

    for (const mid of cfg.metricOrder) {
      const meta = METRIC_META[mid];
      if (cfg.inputMode === 'complexes' && meta.requiresScore) continue;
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
          const poseName = safeRefName(opts.refPoseFilename, 'known_binder.pdb');
          lines.push(`        pose: reference/${poseName}`);
          if (opts.hasRefLigand) {
            const ligName = safeRefName(opts.refLigandFilename, 'ligand_reference.sdf');
            lines.push(`        ligand_reference: reference/${ligName}`);
          }
          lines.push('      geometry:');
          lines.push(`        enabled: ${cfg.similarityGeometry ? 'true' : 'false'}`);
        }
      } else if (needsWeights) {
        lines.push(`    ${mid}:`);
        lines.push(`      weight: ${m.weight}`);
      } else {
        lines.push(`    ${mid}: {}`);
      }
    }
  }

  lines.push('');
  lines.push('output:');
  lines.push('  interactions_csv: output/interactions.csv');
  if (cfg.rankingEnabled) {
    lines.push('  final_ranking_csv: output/final_ranking.csv');
  }
  if (cfg.inputMode === 'docking' && cfg.keepComplexes) {
    lines.push('  keep_complexes: output/complexes');
  }
  lines.push('  run_manifest: output/run_manifest.json');
  lines.push('');

  return lines.join('\n');
}
