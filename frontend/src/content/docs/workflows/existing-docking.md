---
title: Existing-Docking Analysis & PLIP Ranking
description: Analyse pre-existing docking outputs with pinned PLIP 3.0.0, AND/OR active-site requirements, geometry grading, and reproducible ranking via workflow_existing_docking.yaml.
---

`dock2md interactions --config workflow_existing_docking.yaml` is Dock2MD's entry point for teams that **already have docking poses on disk**. It never launches a docking engine — instead it validates your configuration, reconstructs each pose with reference chemistry, streams pinned **PLIP 3.0.0** contacts, and ranks candidates transparently.

## Key Capabilities

- **3 mutually exclusive input modes:**
  - `docking:` — Receptor + docking directory + optional `ligand_dir`
  - `complexes:` — Pre-built protein–ligand complex PDBs
  - `interactions_csv:` — Finished Dock2MD `interactions.csv` + `.summary.csv` (re-rank in milliseconds without re-running PLIP)
- **Population-aware pre-selection (`selection:`):** Filter by `score_threshold`, `top_percent`, or `top_n` at either `compound` or `pose` granularity before running PLIP.
- **Declarative Active-Site Constraints:**
  - `binding_requirements:` flat essential-residue list (`mode: filter` or `mode: penalize`)
  - `complex_requirements:` nested Boolean `all_of` / `any_of` logic (e.g., *H-bond to ASP123 AND (salt bridge to GLU166 OR contact HIS57)*)
- **Four Canonical Ranking Strategies (`ranking.py`):**
  - `single`, `lexicographic`, `rank_sum`, `weighted_rank_sum`
  - Universal metrics (`docking_score`, `docking_score_per_heavy_atom`, `hydrogen_bonds`, `important_residue_coverage`, `binding_site_coverage`, `interaction_similarity`), optional distance **geometry grading**, curated **`profile_csv`** reference profiles (no crystal pose required), and GNINA-specific scores (`cnn_score`, `cnn_affinity`, `minimized_affinity`).
- **Complete Provenance Outputs:** `interactions.csv`, `interactions.summary.csv`, `interactions.coordinates.csv` (exact 3D contact coordinates), `final_ranking.csv`, `run_manifest.json`, `PROVENANCE.md`, and `CITATION.txt`.

## Downstream Fingerprints & Cheap Re-Ranking

```bash
# Re-rank an existing interactions.csv with new weights without touching PLIP
dock2md rank -i output/interactions.csv --config new_weights.yaml -o output/reranked.csv

# Build dense interaction fingerprints & reference retention tables
dock2md fingerprint \
  -i output/interactions.csv \
  -s output/interactions.summary.csv \
  --matrix output/fingerprints.csv
```

→ **[Edit `workflow_existing_docking.yaml` and run live PLIP 3.0.0 in 3D](/playground/existing-docking/)**
