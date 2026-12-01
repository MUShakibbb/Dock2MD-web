---
title: Existing-Docking Analysis & PLIP Ranking
description: How-to guide for profiling pre-existing docking outputs with pinned PLIP 3.0.0, active-site constraints, geometry grading, and cheap re-ranking.
---

Use **`dock2md interactions --config workflow_existing_docking.yaml`** when you already have docking poses (or complexes, or a prior `interactions.csv`) on disk. It never launches a docking engine — it validates your config, reconstructs poses transiently with reference chemistry, runs pinned **PLIP 3.0.0**, and ranks compounds transparently.

:::tip[Configure and run live in your browser (up to 150 poses)]
The **[Existing-Docking & Live PLIP Workbench](/playground/existing-docking/)** provides a GUI Configurator synced with an interactive YAML editor, multi-file or `.zip` batch uploads (up to 150 poses run asynchronously), all 4 ranking strategies, geometry grading, curated `profile_csv`, AND/OR active-site constraints, 3Dmol.js contact inspection, and `.zip` export.
:::

## Prerequisites & Inputs (Pick Exactly One Input Mode)

| Input Mode in YAML | Required Inputs | Skips | Notes |
|---|---|---|---|
| **`docking:`** | `receptor`, `path` (file or dir), optional `ligand_dir`, `engine` | Docking | Reconstructs in memory + runs PLIP 3.0.0 + ranks |
| **`complexes:`** | `path` (dir of pre-built complex PDBs) | Docking + reconstruction | Runs PLIP 3.0.0 directly; cannot be combined with `ranking:` (no docking scores) |
| **`interactions_csv:`** | `path` to prior `interactions.csv` (+ companion `.summary.csv`) | Docking + reconstruction + PLIP | Re-tests weights and constraints in `<1 s`; add top-level `receptor:` if residue rules are enabled |

---

## Minimal Runnable Config & Commands

```yaml title="workflow_existing_docking.yaml"
docking:
  enabled: true
  receptor: receptor.pdb
  path: docking/
  ligand_dir: ligands/

engine: vina               # vina | smina | gnina | autodock4 | rdock | glide | gold
pose: 1-3

complex_generation:
  include_hetatm: false    # set true to detect water_bridge / metal_complex
  validate: true

selection:                 # optional pre-PLIP cut (enable at most one rule)
  enabled: false
  top_n: { enabled: true, value: 50 }
  unit: compound           # compound | pose

complex_requirements:      # optional AND/OR active-site gate (mutually exclusive with binding_requirements)
  enabled: true
  mandatory:
    all_of:
      - residue: A:PHE295
        interaction: hydrogen_bond
      - any_of:
          - residue: A:TRP86
            interaction: pi_stacking
          - residue: A:TYR341

ranking:
  enabled: true
  strategy: weighted_rank_sum   # single | lexicographic | rank_sum | weighted_rank_sum
  primary_metric: docking_score
  metrics:
    docking_score:
      weight: 0.50
    important_residue_coverage:
      enabled: true
      weight: 0.30
      residues:
        - residue: A:PHE295
          interaction: hydrogen_bond
          weight: 2.0
        - residue: A:TRP86
          interaction: pi_stacking
      geometry:
        enabled: true           # grade contact quality in [0, 1] by distance
    interaction_similarity:
      enabled: false
      weight: 0.20
      reference_compound:
        profile_csv: reference/interaction_profile.csv

output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
  keep_complexes: output/complexes      # optional: omit/null to keep transient
  run_manifest: output/run_manifest.json
```

```bash title="1. Preflight-validate (<1 s) and 2. run PLIP + ranking"
dock2md validate-config --kind interactions workflow_existing_docking.yaml
dock2md interactions --config workflow_existing_docking.yaml
```

---

## Outputs

```text title="Output directory"
output/
├── interactions.csv              # 1 row per PLIP contact (residue, type, atom IDs, distance, angle)
├── interactions.summary.csv      # 1 row per compound/pose (status, score, contact count, failure stage)
├── interactions.coordinates.csv  # 3D coordinates per contact (for viewers & pharmacophore export)
├── final_ranking.csv             # 1 row per compound (rank, per-metric scores, eligibility status)
├── run_manifest.json             # funnel counts, effective weights, dependency versions
├── PROVENANCE.md                 # Methods summary (written alongside run_manifest.json)
└── CITATION.txt                  # invoked tools + versions + homepages
```

## Cheap Re-Ranking, Curated Profiles & Fingerprints (No Re-Running PLIP)

```bash title="Re-rank an existing interactions.csv with new weights/constraints"
dock2md rank \
  --interactions output/interactions.csv \
  --config new_weights.yaml \
  --receptor receptor.pdb \
  -o output/reranked.csv \
  --overwrite
```

```bash title="Generate a curated interaction_profile.csv starter from a co-crystal PDB"
dock2md profile-template -c reference_complex.pdb -o reference/interaction_profile.csv
```

```bash title="Build sparse + dense binary interaction fingerprints (no PLIP re-run)"
dock2md fingerprint \
  -i output/interactions.csv \
  -s output/interactions.summary.csv \
  -o output/fingerprints.csv \
  --matrix output/feature_matrix.csv
```

## Common Tuning Knobs

| YAML Key | Choices / Default | Effect |
|---|---|---|
| `selection.*` | `score_threshold` / `top_percent` / `top_n` (`unit: compound\|pose`) | Population-aware pre-filter applied before expensive PLIP runs |
| `binding_requirements` | `mode: filter` or `penalize` | Flat must-contact residue list (`penalize` keeps failing poses and scores via `essential_residue_satisfaction`) |
| `complex_requirements` | Nested `all_of` / `any_of` | Boolean active-site contact gate (mutually exclusive with `binding_requirements`) |
| `ranking.strategy` | `single`, `lexicographic`, `rank_sum`, `weighted_rank_sum` | `single` requires 1 enabled metric; the other 3 require `>=2` |
| `ranking.metrics` | `docking_score`, `docking_score_per_heavy_atom`, `hydrogen_bonds`, `important_residue_coverage`, `binding_site_coverage`, `interaction_similarity`, plus GNINA `cnn_score` / `cnn_affinity` / `minimized_affinity` | Weights are relative and renormalize over enabled metrics |
| `*.geometry.enabled` | `false` | Grades contacts in `[0, 1]` by ideal distance ranges (or reference-anchored distances on `interaction_similarity`) |

---

## What Refuses Loudly & How to Fix It

| Refusal / Error | Cause | Fix |
|---|---|---|
| Active `A:***` placeholder or mistyped residue (`A:ALA295` vs `A:PHE295`) | Load-time receptor residue validation failed | Replace placeholders or check chain/resname/resnum against `receptor.pdb` |
| Both `binding_requirements` and `complex_requirements` enabled | Mutually exclusive constraint blocks | Keep at most one `enabled: true` |
| `InteractionsConfigError` on `--mode auto\|visualization` | Authoritative PLIP analysis accepts only `--mode md` | Use reference chemistry (`ligand_dir:`); visualization mode diverges on H-bond assignments |
| `PLIPContractViolation` | Installed PLIP version is not `3.0.0` | Reinstall `plip=3.0.0` from `conda-forge` (`environment.yml`) |
| `rank` refuses `binding_requirements` without `--receptor` | Residue-name resolution requires the receptor file | Pass `--receptor receptor.pdb` (or set `receptor:` in the config YAML) |

## Next Steps

- Walk through a full worked AChE ranking lab in [PLIP Active-Site Filtering & Ranking](/tutorials/plip-interaction-ranking/).
- Need to acquire compounds, dock from scratch, or export ML feature matrices? Go to [Full Screening & ML Dataset Export](/workflows/full-screening/).
