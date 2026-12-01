---
title: Filter & Rank Existing Docking Results by PLIP Interactions
description: Hands-on lab configuring workflow_existing_docking.yaml with selection gates, AND/OR active-site requirements, geometry grading, curated profile_csv, and instant re-ranking.
---

Already have docked poses from Vina, Smina, GNINA, AutoDock4, rDock, Glide, or GOLD? This lab builds a complete `workflow_existing_docking.yaml` on Acetylcholinesterase (`4EY7`) to filter poses by active-site contacts, score interaction geometry, apply a curated interaction profile, and re-rank in under 1 second without re-running PLIP.

:::tip[Build and run this interactively in your browser]
Open the **[Existing-Docking & Live PLIP Workbench](/playground/existing-docking/)** to configure every option below via the GUI Configurator or synced YAML editor, upload multi-file or `.zip` batches (up to 150 poses run asynchronously with real PLIP 3.0.0), inspect 3D contacts, and download the full `.zip` bundle.
:::

## Prerequisites

- Working `dock2md` environment (`dock2md doctor --profile docking`)
- `receptor.pdb`, `docking/` (`.pdbqt` files), and `ligands/` (reference `.sdf` files)

---

## Step 1: Author a Curated Interaction Profile (`profile_csv`, Optional)

Instead of requiring a crystal pose for `interaction_similarity`, declare the exact contacts your target demands in a CSV (or generate a starter from a co-crystal with `dock2md profile-template -c complex.pdb -o reference/interaction_profile.csv`):

```csv title="reference/interaction_profile.csv"
chain,residue,interaction_type,distance,angle,comment
A,PHE295,hydrogen_bond,<=3.8,,Backbone NH anchor in AChE acyl pocket
A,TRP86,pi_stacking,<=5.5,,Indole pi-stacking in catalytic anionic site
A,TYR341,hydrophobic,,,Peripheral anionic site contact (presence only)
```

Load-time rules enforced on `profile_csv`:
- `distance` / `angle` operators: `<=`, `<`, `>=`, `>`, `min-max`, or blank (presence only).
- `hydrogen_bond` distance is donor···acceptor; `angle` applies only to `hydrogen_bond`, `water_bridge`, `pi_stacking`, and `halogen_bond`.
- `hydrophobic` forbids distance bands (refused at config load).
- Bands outside PLIP's own detection range are refused immediately so a criterion can never silently score zero.

## Step 2: Configure Constraints, Geometry Grading & Ranking

Create `workflow_existing_docking.yaml` combining population pre-selection, active-site requirements, geometry-graded coverage, and your curated profile:

```yaml title="workflow_existing_docking.yaml"
docking:
  enabled: true
  receptor: receptor.pdb
  path: docking/
  ligand_dir: ligands/

engine: vina
pose: 1-3

complex_generation:
  include_hetatm: false
  validate: true

selection:                          # optional pre-PLIP cut (enable at most one)
  enabled: false
  top_percent: { enabled: true, value: 25 }
  unit: compound                    # compound | pose

# Option A: flat required residues (mode: filter excludes; mode: penalize scores via essential_residue_satisfaction)
binding_requirements:
  enabled: false
  mode: penalize
  essential_residues:
    - residue: A:PHE295
      interaction: hydrogen_bond
    - residue: A:TRP86
      interaction: pi_stacking

# Option B (mutually exclusive with binding_requirements): nested Boolean AND/OR logic
complex_requirements:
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
  strategy: weighted_rank_sum       # single | lexicographic | rank_sum | weighted_rank_sum
  primary_metric: docking_score
  metrics:
    docking_score:
      weight: 0.35
    docking_score_per_heavy_atom:
      weight: 0.15
    important_residue_coverage:
      enabled: true
      weight: 0.25
      residues:
        - residue: A:PHE295
          interaction: hydrogen_bond
          weight: 2.0
        - residue: A:TRP86
          interaction: pi_stacking
          weight: 1.0
      geometry:
        enabled: true               # grades each contact in [0, 1] by ideal distance
    interaction_similarity:
      enabled: true
      weight: 0.25
      reference_compound:
        profile_csv: reference/interaction_profile.csv
      geometry:
        enabled: false              # keep false when using profile_csv bands

output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
  keep_complexes: output/complexes
  run_manifest: output/run_manifest.json
```

## Step 3: Validate Against `receptor.pdb` Before Running PLIP

```bash title="Check YAML schema, residue names, and profile bands (<1 s)"
dock2md validate-config --kind interactions workflow_existing_docking.yaml
```

If you accidentally wrote `A:ALA295` instead of `A:PHE295`, Dock2MD checks `receptor.pdb` at load time and refuses immediately (`Error: residue 'A:ALA295' does not match the receptor: chain A residue 295 is PHE.`).

## Step 4: Execute PLIP 3.0.0 & Inspect Outputs

```bash title="Reconstruct poses, stream PLIP 3.0.0 contacts, and rank"
dock2md interactions --config workflow_existing_docking.yaml
```

```text title="Artifacts produced"
output/
├── interactions.csv              # 1 row per PLIP contact
├── interactions.summary.csv      # 1 row per pose (status, score, failure stage)
├── interactions.coordinates.csv  # 3D endpoints for viewers and pharmacophore export
├── final_ranking.csv             # compound ranks, per-metric scores, eligibility
├── run_manifest.json             # funnel counts, effective weights, dependency versions
├── PROVENANCE.md
└── CITATION.txt
```

## Step 5: Re-Test Weights & Strategies in `<1 s` (Skip PLIP)

Once `output/interactions.csv` exists, you never need to re-run PLIP to test new strategies (`single`, `lexicographic`, `rank_sum`, `weighted_rank_sum`) or weights. Either switch the YAML input mode to `interactions_csv:` (with top-level `receptor: receptor.pdb`) or call `dock2md rank` directly:

```bash title="Instant re-ranking from finished interactions.csv"
dock2md rank \
  --interactions output/interactions.csv \
  --config new_weights.yaml \
  --receptor receptor.pdb \
  -o output/final_ranking_v2.csv \
  --overwrite
```

## Next Steps

- Build sparse/dense interaction fingerprint matrices in [Existing-Docking Analysis & PLIP Ranking](/workflows/existing-docking/).
- Export ML-ready feature tables from `interactions.csv` in [Full Screening & ML Dataset Export](/workflows/full-screening/).
