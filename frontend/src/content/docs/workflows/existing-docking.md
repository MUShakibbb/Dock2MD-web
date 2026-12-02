---
title: Existing-Docking Analysis & PLIP Ranking
description: Profile pre-existing docking poses, complexes, or interaction CSVs with pinned PLIP 3.0.0, active-site constraints, geometry grading, and cheap re-ranking.
---

Use **`dock2md interactions --config workflow_existing_docking.yaml`** to analyze docking outputs you already have on disk — it never runs a docking engine, keeps complexes transient by default, runs pinned **PLIP 3.0.0**, and ranks compounds transparently.

:::tip[Run live in your browser (all 3 input modes, up to 150 poses)]
Try the **[Existing-Docking & Live PLIP Workbench](/playground/existing-docking/)** for a GUI Configurator synced with YAML, batch `.zip` uploads, all 4 ranking strategies, geometry grading, curated `profile_csv`, 3Dmol.js contact inspection, and publication 3D interaction export.
:::

## Input Modes (Enable Exactly One)

| YAML Block | Inputs Required | What Runs |
|---|---|---|
| **`docking:`** | `receptor`, `path` *(file or dir)*, optional `ligand`/`ligand_dir`, `engine`, `pose` | Transient MD reconstruction → PLIP 3.0.0 → optional `selection:` / constraints / `ranking:` |
| **`complexes:`** | `path` *(dir of complex PDBs)*, optional `ligand_resname` | PLIP 3.0.0 directly + optional interaction-only `ranking:` / active-site requirements (refuses score metrics like `docking_score` or GNINA terms) |
| **`interactions_csv:`** | `path` *(prior `interactions.csv` + `.summary.csv`)* | Sub-second re-ranking & active-site eligibility filtering (no PLIP); add top-level `receptor:` for residue rules |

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
  include_hetatm: false    # true required for water_bridge / metal_complex
  validate: true

selection:                 # optional pre-PLIP cut (enable at most one rule)
  enabled: false
  top_n: { enabled: true, value: 50 }
  unit: compound           # compound | pose

complex_requirements:      # AND/OR gate (mutually exclusive with binding_requirements)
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
    docking_score: { weight: 0.50 }
    important_residue_coverage:
      enabled: true
      weight: 0.30
      residues:
        - { residue: A:PHE295, interaction: hydrogen_bond, weight: 2.0 }
        - { residue: A:TRP86, interaction: pi_stacking }
      geometry: { enabled: true }
    interaction_similarity:
      enabled: false
      weight: 0.20
      reference_compound:
        profile_csv: reference/interaction_profile.csv

output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
  keep_complexes: null          # directory path or null/false (refuses `true`)
  run_manifest: output/run_manifest.json
```

```bash title="Preflight-validate (<1 s) and run PLIP + ranking"
dock2md validate-config --kind interactions workflow_existing_docking.yaml
dock2md interactions --config workflow_existing_docking.yaml
```

```text title="Outputs written"
output/
├── interactions.csv              # 1 row per contact (residue, type, atoms, distance, angle)
├── interactions.summary.csv      # 1 row per compound/pose (status, score, contact count)
├── interactions.coordinates.csv  # 3D contact coordinates (viewers & pharmacophore export)
├── final_ranking.csv             # 1 row per compound (rank, per-metric scores, eligibility)
└── run_manifest.json             # + PROVENANCE.md and CITATION.txt alongside
```

---

## Re-Ranking, Curated Profiles & Fingerprints (No PLIP Re-Run)

```bash title="Re-rank an existing interactions.csv (with optional pose-level ranking CSV)"
dock2md rank \
  --interactions output/interactions.csv \
  --config new_weights.yaml \
  --receptor receptor.pdb \
  -o output/reranked.csv \
  --pose-level-ranking-csv output/pose_ranking.csv \
  --overwrite
```

```bash title="Starter curated interaction_profile.csv from a co-crystal PDB"
dock2md profile-template -c reference_complex.pdb -o reference/interaction_profile.csv
```

```bash title="Sparse + dense binary interaction fingerprints"
dock2md fingerprint \
  -i output/interactions.csv \
  -s output/interactions.summary.csv \
  -o output/fingerprints.csv \
  --matrix output/feature_matrix.csv
```

:::note[No enrichment superiority claim]
Dock2MD's multi-metric ranking makes pose selection transparent, auditable, and reproducible — it makes no claim of universal virtual-screening enrichment superiority over standalone docking scores (see [Benchmarks & Citation](/reference/benchmarks/)).
:::

## Tuning Knobs

| YAML Key | Choices / Default | Effect |
|---|---|---|
| `identifier` | `fetch_pubchem: false`, `source: auto\|pubchem` | Resolve PubChem CIDs (`CID_1234` markers, or bare numeric IDs when `source: pubchem`) if no local reference matches |
| `scores_input` | `null` | Precomputed score-manifest CSV (`identifier, docking_file, pose, score_value`) — skips pose score scanning |
| `selection.*` | `score_threshold` / `top_percent` / `top_n` (`unit: compound\|pose`) | Population-aware pre-filter before PLIP (`docking:` mode) |
| `binding_requirements` vs `complex_requirements` | `mode: filter\|penalize` vs nested `all_of`/`any_of` | Flat list vs Boolean active-site gate (enable at most one) |
| `ranking.strategy` | `single`, `lexicographic`, `rank_sum`, `weighted_rank_sum` | `single` needs 1 enabled metric; others need `>=2`; weights renormalize automatically |
| `*.geometry.enabled` | `false` | Grades contacts in `[0, 1]` by ideal or reference-anchored distance |

<details>
<summary>Advanced options: screen, fingerprint flags &amp; curated profile_csv wildcards</summary>

```bash title="One-command reference-retention screening (interactions + fingerprints + retention)"
dock2md screen \
  -r receptor.pdb -d docking/ --ligand-dir ligands/ \
  --reference-id REF_CMPD --reference-pose 1 \
  -o screen_out/
```

| `fingerprint` Flag | Effect |
|---|---|
| `--comparison FILE` / `--pairwise FILE` | Jaccard similarity vs. `--reference-id`/`--reference-pose`, or all-vs-all `O(n²)` matrix |
| `--screening FILE` / `--retention-detail FILE` | Compact scalar retention vs. full shared/lost/gained feature lists against a reference |
| `--feature-schema-output` / `--feature-schema-input` | Freeze and reuse a fixed feature column vocabulary across datasets (requires `--matrix`) |
| `--summary-bundle DIR` | Descriptive prevalence tables (`fingerprint_summary.csv`, `feature_prevalence.csv`, `residue_prevalence.csv`, `interaction_type_prevalence.csv`) |
| `--interaction-types` / `--residues` / `--require-features` | Restrict feature universe (or exclude via `--exclude-*`) and flag required canonical features (`A:PHE295:hydrogen_bond`) |

- **Curated `profile_csv` wildcards & bands:** Leave `chain` blank or `_` to match any chain; optional `distance` (e.g. `<=3.2`, `2.7-3.1`) and `angle` (e.g. `>=140`) acceptance bands are validated against PLIP's detection limits at load time.

</details>

## What Refuses Loudly

| Refusal / Error | Cause | Fix |
|---|---|---|
| Placeholder `A:***` or mistyped residue | Load-time receptor check failed | Replace placeholders; verify `CHAIN:RESNUM` in `receptor.pdb` |
| `InteractionsConfigError` vs `AnalysisWorkflowConfigError` (`mode`) | CLI `--mode auto\|visualization` raises `InteractionsConfigError` (PLIP accepts only `--mode md`); `workflow_existing_docking.yaml` omits `mode:` and raises `AnalysisWorkflowConfigError` if supplied | Use `--mode md` with reference chemistry on CLI; remove any `mode:` key from YAML |
| `AnalysisWorkflowConfigError` on `keep_complexes: true` | `workflow_existing_docking.yaml` accepts only a directory path, `null`, or `false` (unlike `workflow_standard.yaml`) | Set `keep_complexes: output/complexes` or `null` |
| `complexes:` with score metrics in `ranking:` | Pre-built complexes carry no docking scores | Use interaction-only metrics (e.g. `hydrogen_bonds`, `important_residue_coverage`) or use `docking:` / `interactions_csv:` |
| `PLIPContractViolation` / `rank` without `--receptor` | PLIP is not `3.0.0`, or residue rules lack a receptor | Reinstall `plip=3.0.0`; pass `--receptor receptor.pdb` |

## Next Steps

- Walk through a worked AChE lab in [PLIP Active-Site Filtering & Ranking](/tutorials/plip-interaction-ranking/).
- Run acquisition, docking, and ML export from scratch in [Full Screening & ML Dataset Export](/workflows/full-screening/).
