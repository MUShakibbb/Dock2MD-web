---
title: Filter & Rank Existing Docking Results by PLIP Interactions
description: Hands-on lab profiling pre-existing docking outputs, pre-built complexes, or finished interactions.csv with pinned PLIP 3.0.0, active-site gates, curated profiles, and sub-second re-ranking.
---

**Goal:** `docking poses / complexes / interactions.csv → pinned PLIP 3.0.0 contacts → auditable final_ranking.csv`

Bridge the library-scale gap between blind affinity sorting and manual top-10–30 PyMOL inspection using one load-time-validated YAML (`workflow_existing_docking.yaml`). Active-site constraints and multi-metric ranking enforce transparent triage criteria — Dock2MD makes **no** claim of predictive BEDROC enrichment superiority over docking scores alone.

:::tip[Run interactively in your browser (up to 150 poses)]
Open the **[Existing-Docking & Live PLIP Workbench](/playground/existing-docking/)** to run all three input modes asynchronously with real PLIP 3.0.0, toggle GUI/YAML settings, export publication-grade 3D interaction PNGs, and download the full `.zip` bundle.
:::

## Choose Exactly One Input Mode

| Input Mode | Required Inputs | Behavior & Constraints |
|---|---|---|
| **`docking:`** | `receptor`, `path`, optional `ligand_dir`, `engine` | Reconstructs poses transiently, runs PLIP 3.0.0, and ranks |
| **`complexes:`** | `path` (complex PDB dir), optional `ligand_resname` | Runs PLIP directly; supports interaction-only `ranking:` (score metrics like `docking_score` / GNINA terms are refused; add top-level `receptor:` if residue rules are enabled) |
| **`interactions_csv:`** | `path` to prior `interactions.csv` (+ `.summary.csv`) | Skips reconstruction & PLIP for `<1 s` re-ranking and requirement eligibility gating; add top-level `receptor:` if residue rules are enabled |

---

## Step 1: Author a Curated Interaction Profile (`profile_csv`, Optional)

Declare target contacts directly — or bootstrap from a co-crystal via `dock2md profile-template -c complex.pdb -o reference/interaction_profile.csv`:

```csv title="reference/interaction_profile.csv"
chain,residue,interaction_type,distance,angle,comment
A,PHE295,hydrogen_bond,<=3.8,,Backbone NH anchor
A,TRP86,pi_stacking,<=5.5,,Catalytic anionic site
_,TYR341,hydrophobic,,,Wildcard chain (presence only)
```

Load-time rules enforced against `receptor.pdb` and PLIP's detection limits:
- Leave `chain` blank or use `_` to wildcard-match any chain.
- `distance` / `angle` take `<=`, `<`, `>=`, `>`, `min-max`, or blank (presence only); `hydrophobic` forbids distance bands, and `angle` applies only to `hydrogen_bond`, `water_bridge`, `pi_stacking`, and `halogen_bond`.

## Step 2: Configure `workflow_existing_docking.yaml`

Combine active-site `all_of`/`any_of` rules (`complex_requirements:` — mutually exclusive with flat `binding_requirements:`), geometry-graded coverage, and your curated profile:

```yaml title="workflow_existing_docking.yaml"
docking: { enabled: true, receptor: receptor.pdb, path: docking/, ligand_dir: ligands/ }
engine: vina                        # vina | smina | gnina | autodock4 | rdock | glide | gold
pose: 1-3
complex_generation: { include_hetatm: false, validate: true }

complex_requirements:
  enabled: true
  mandatory:
    all_of:
      - { residue: A:PHE295, interaction: hydrogen_bond }
      - any_of:
          - { residue: A:TRP86, interaction: pi_stacking }
          - { residue: A:TYR341 }

ranking:
  enabled: true
  strategy: weighted_rank_sum       # single | lexicographic | rank_sum | weighted_rank_sum
  primary_metric: docking_score
  metrics:
    docking_score: { weight: 0.35 }
    docking_score_per_heavy_atom: { weight: 0.15 }
    important_residue_coverage:
      enabled: true
      weight: 0.25
      residues:
        - { residue: A:PHE295, interaction: hydrogen_bond, weight: 2.0 }
        - { residue: A:TRP86, interaction: pi_stacking, weight: 1.0 }
      geometry: { enabled: true }   # grades each contact in [0, 1] by ideal distance
    interaction_similarity:
      enabled: true
      weight: 0.25
      reference_compound: { profile_csv: reference/interaction_profile.csv }

output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
  keep_complexes: output/complexes  # directory path or null/false (`true` is refused)
  run_manifest: output/run_manifest.json
```

*(Note: `output.keep_complexes` requires a path or `null`/`false` — unlike `dock2md run`, `true` is refused at load time. Keep `interaction_similarity.geometry` off/omitted with `profile_csv`, since acceptance bands live in the CSV itself.)*

## Step 3: Validate Against `receptor.pdb` & Run PLIP 3.0.0

```bash title="Preflight residue/schema check (<1 s) and execute PLIP 3.0.0"
dock2md validate-config --kind interactions workflow_existing_docking.yaml
dock2md interactions --config workflow_existing_docking.yaml
```

Mistyped residues (e.g., `A:ALA295` instead of `A:PHE295`) or out-of-range profile bands fail immediately before PLIP launches. Outputs land in `output/`: `interactions.csv`, `interactions.summary.csv`, `interactions.coordinates.csv`, `final_ranking.csv`, `run_manifest.json`, `PROVENANCE.md`, and `CITATION.txt`.

## Step 4: Re-Rank & Re-Filter in `<1 s` (Skip PLIP)

Re-test strategies, weights, or active-site requirements directly on finished `output/interactions.csv`:

```bash title="Instant re-ranking from existing interactions.csv"
dock2md rank \
  --interactions output/interactions.csv \
  --config new_weights.yaml \
  --receptor receptor.pdb \
  -o output/final_ranking_v2.csv --overwrite
```

<details>
<summary><strong>Optional: YAML <code>interactions_csv:</code> mode for sub-second re-filtering + re-ranking</strong></summary>

Swap `docking:` for `interactions_csv:` and add top-level `receptor:` to re-evaluate `complex_requirements` / `binding_requirements` eligibility expressions and ranking through `dock2md interactions --config` without re-running PLIP:

```yaml title="rerank_only.yaml (reuses existing PLIP output)"
receptor: receptor.pdb
interactions_csv: { enabled: true, path: output/interactions.csv }
# keep your complex_requirements: and ranking: sections here
output:
  interactions_csv: output_v2/interactions.csv
  final_ranking_csv: output_v2/final_ranking.csv
```

</details>

## Next Steps

- Build binary interaction fingerprints in [Existing-Docking Analysis & PLIP Ranking](/workflows/existing-docking/).
- Export ML-ready feature tables in [Full Screening & ML Dataset Export](/workflows/full-screening/).
