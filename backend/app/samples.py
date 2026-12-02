"""Curated real Dock2MD sample presets bundled with the backend."""

from __future__ import annotations

from pathlib import Path
from typing import Any

SAMPLE_DIR = Path(__file__).resolve().parent.parent / "sample_data"


RECONSTRUCT_SAMPLES: dict[str, dict[str, Any]] = {
    "ache_donepezil_clean": {
        "id": "ache_donepezil_clean",
        "title": "AChE (4EY7) + Donepezil — Clean R-Enantiomer",
        "badge": "Expected: Pass",
        "expected_outcome": "success",
        "description": (
            "Real AChE–Donepezil complex with matching (R)-Donepezil reference SDF. "
            "Restores bond orders, aromaticity, and MMFF-optimized explicit hydrogens (57 atoms, 28 heavy)."
        ),
        "pose_file": "ache_complex.pdb",
        "pose_kind": "complex",
        "reference_file": "ache_donepezil_ref.sdf",
    },
    "ache_donepezil_inverted": {
        "id": "ache_donepezil_inverted",
        "title": "AChE (4EY7) + Inverted Enantiomer Ref (Chiral Conflict)",
        "badge": "Expected: ChiralInversionError",
        "expected_outcome": "refused",
        "description": (
            "Same (R)-Donepezil 3D pose paired against the opposite (S)-enantiomer reference. "
            "Demonstrates Dock2MD's realised-geometry stereochemical gate refusing silent inversion on C6."
        ),
        "pose_file": "ache_complex.pdb",
        "pose_kind": "complex",
        "reference_file": "ache_donepezil_inverted.sdf",
    },
    "t4l_basic_clean": {
        "id": "t4l_basic_clean",
        "title": "T4 Lysozyme — Bundled Example Complex",
        "badge": "Expected: Pass",
        "expected_outcome": "success",
        "description": (
            "Lightweight complex from Dock2MD's examples/protein-ligand-basic directory "
            "demonstrating fast chemistry transfer onto a docked PDB complex."
        ),
        "pose_file": "t4l_complex.pdb",
        "pose_kind": "complex",
        "reference_file": "t4l_reference.sdf",
    },
}


BUILD_SAMPLES: dict[str, dict[str, Any]] = {
    "ache_build_clean": {
        "id": "ache_build_clean",
        "title": "AChE (4EY7) + Vina PDBQT + Donepezil Ref SDF",
        "badge": "Expected: Pass (MD Mode)",
        "expected_outcome": "success",
        "description": (
            "Combines the AChE receptor PDB with Vina pose 1 (.pdbqt, bond-order-lossy) "
            "and restores full chemistry + explicit hydrogens from the reference SDF."
        ),
        "receptor_file": "ache_receptor.pdb",
        "docking_file": "ache_donepezil_docking.pdbqt",
        "reference_file": "ache_donepezil_ref.sdf",
        "engine": "vina",
        "mode": "md",
        "pose": "1",
    },
    "ache_build_inverted": {
        "id": "ache_build_inverted",
        "title": "AChE (4EY7) + Vina PDBQT + Inverted Enantiomer Ref",
        "badge": "Expected: Refusal (Stereo Gate)",
        "expected_outcome": "refused",
        "description": (
            "Passes the opposite (S)-enantiomer reference to `dock2md build --mode md`. "
            "Dock2MD refuses before writing an invalid complex."
        ),
        "receptor_file": "ache_receptor.pdb",
        "docking_file": "ache_donepezil_docking.pdbqt",
        "reference_file": "ache_donepezil_inverted.sdf",
        "engine": "vina",
        "mode": "md",
        "pose": "1",
    },
    "ache_build_missing_ref": {
        "id": "ache_build_missing_ref",
        "title": "AChE (4EY7) + Vina PDBQT Without Reference (MD Mode)",
        "badge": "Expected: Refusal (No Reference)",
        "expected_outcome": "refused",
        "description": (
            "Invokes `dock2md build --mode md` on a bondless Vina PDBQT without `-l`. "
            "Demonstrates authority separation refusing chemistry guessing for MD."
        ),
        "receptor_file": "ache_receptor.pdb",
        "docking_file": "ache_donepezil_docking.pdbqt",
        "reference_file": None,
        "engine": "vina",
        "mode": "md",
        "pose": "1",
    },
}


BATCH_BUILD_SAMPLES: dict[str, dict[str, Any]] = {
    "ache_bulk_demo": {
        "id": "ache_bulk_demo",
        "title": "AChE (4EY7) Bulk Demo — 1 Clean Pass + 1 Stereo Refusal",
        "badge": "Bulk Batch · 2 Compounds",
        "expected_outcome": "partial",
        "description": (
            "Runs `dock2md batch --mode md` on two AChE–Donepezil Vina PDBQT poses: "
            "`donepezil_clean` passes with the matching (R)-enantiomer reference, while "
            "`donepezil_inverted` is refused by the realised-geometry stereochemical gate "
            "without halting the rest of the batch."
        ),
        "receptor_file": "ache_receptor.pdb",
        "docking_entries": [
            ("donepezil_clean.pdbqt", "ache_donepezil_docking.pdbqt"),
            ("donepezil_inverted.pdbqt", "ache_donepezil_docking.pdbqt"),
        ],
        "ligand_entries": [
            ("donepezil_clean.sdf", "ache_donepezil_ref.sdf"),
            ("donepezil_inverted.sdf", "ache_donepezil_inverted.sdf"),
        ],
        "engine": "vina",
        "mode": "md",
        "pose": "1",
    },
}


DEFAULT_PROFILE_CSV = """chain,residue,interaction_type,distance,angle,comment
A,PHE295,hydrogen_bond,<=3.8,,Backbone NH anchor in AChE oxyanion/acyl pocket
A,TRP86,pi_stacking,<=5.5,,Indole pi-stacking in catalytic anionic site
A,TYR341,hydrophobic,,,Peripheral anionic site aromatic gorge contact
"""


EXISTING_DOCKING_SAMPLES: dict[str, dict[str, Any]] = {
    "ache_4ey7_docking": {
        "id": "ache_4ey7_docking",
        "title": "AChE (4EY7) + Donepezil Vina Poses 1–3",
        "badge": "Docking Poses · Live PLIP",
        "mode": "docking",
        "description": (
            "Bundled AChE (4EY7) receptor, AutoDock Vina poses 1–3 (.pdbqt), and (R)-Donepezil "
            "reference SDF. Reconstructs complexes, runs PLIP 3.0.0, exports 3D contacts, and ranks candidates."
        ),
        "receptor_file": "ache_receptor.pdb",
        "docking_file": "ache_donepezil_docking.pdbqt",
        "reference_file": "ache_donepezil_ref.sdf",
        "bundled_files": {
            "receptor": "ache_receptor.pdb",
            "docking": "donepezil.pdbqt",
            "ligands": "donepezil.sdf",
        },
        "engine": "vina",
        "pose": "1-3",
        "yaml_template": """docking:
  enabled: true
  receptor: receptor.pdb
  path: docking/
  ligand_dir: ligands/

engine: vina
pose: 1-3

complex_generation:
  include_hetatm: false
  validate: true

ranking:
  enabled: true
  strategy: weighted_rank_sum
  primary_metric: docking_score
  metrics:
    docking_score:
      weight: 0.60
    hydrogen_bonds:
      weight: 0.40

output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
  keep_complexes: output/complexes
  run_manifest: output/run_manifest.json
""",
    },
    "ache_complex_pdb": {
        "id": "ache_complex_pdb",
        "title": "AChE (4EY7)–Donepezil Pre-built Complex PDB",
        "badge": "Pre-built Complex · Direct PLIP",
        "mode": "complexes",
        "description": (
            "Pre-built AChE–Donepezil complex PDB. Skips complex reconstruction and runs PLIP 3.0.0 "
            "directly to produce interactions.csv, summary, and 3D contact coordinates, with optional "
            "interaction-only ranking (docking-score metrics remain refused because pre-built PDBs "
            "carry no docking score)."
        ),
        "complex_file": "ache_complex.pdb",
        "bundled_files": {
            "complexes": "ache_complex.pdb",
        },
        "yaml_template": """complexes:
  enabled: true
  path: complexes_in/

output:
  interactions_csv: output/interactions.csv
  run_manifest: output/run_manifest.json
""",
    },
    "ache_interactions_csv": {
        "id": "ache_interactions_csv",
        "title": "3-Compound AChE Interactions Dataset",
        "badge": "Interactions CSV · Instant Rank",
        "mode": "interactions_csv",
        "description": (
            "Finished Dock2MD interactions.csv + interactions.summary.csv + coordinates sidecar "
            "with AChE receptor PDB. Skips reconstruction and PLIP to test active-site rules and "
            "multi-metric ranking in under a second."
        ),
        "interactions_csv": "sample_interactions.csv",
        "summary_csv": "sample_interactions.summary.csv",
        "coordinates_csv": "sample_interactions.coordinates.csv",
        "receptor_file": "ache_receptor.pdb",
        "profile_csv_text": DEFAULT_PROFILE_CSV,
        "bundled_files": {
            "interactions_csv": "sample_interactions.csv",
            "summary_csv": "sample_interactions.summary.csv",
            "coordinates_csv": "sample_interactions.coordinates.csv",
            "receptor": "ache_receptor.pdb",
        },
        "yaml_template": """receptor: receptor.pdb

interactions_csv:
  enabled: true
  path: prior_run/interactions.csv

binding_requirements:
  enabled: true
  mode: filter
  essential_residues:
    - residue: A:PHE295
      interaction: hydrogen_bond

ranking:
  enabled: true
  strategy: weighted_rank_sum
  primary_metric: docking_score
  metrics:
    docking_score:
      weight: 0.50
    hydrogen_bonds:
      weight: 0.30
    important_residue_coverage:
      enabled: true
      weight: 0.20
      residues:
        - A:PHE295
        - A:TRP86
        - A:TYR341

output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
  run_manifest: output/run_manifest.json
""",
    },
    # Legacy aliases preserved for backward compatibility with existing clients & tests
    "ache_donepezil_live_plip": {
        "id": "ache_donepezil_live_plip",
        "title": "AChE (4EY7) + Donepezil Vina Poses 1–3 (Live PLIP 3.0.0)",
        "badge": "Live PLIP + 3D Contacts",
        "mode": "docking",
        "description": (
            "Runs the full `workflow_existing_docking.yaml` pipeline live: reconstructs poses 1–3 "
            "against AChE, runs real PLIP 3.0.0 + Open Babel 3.1.1, exports 3D interaction coordinates, "
            "and ranks candidates."
        ),
        "receptor_file": "ache_receptor.pdb",
        "docking_file": "ache_donepezil_docking.pdbqt",
        "reference_file": "ache_donepezil_ref.sdf",
        "engine": "vina",
        "pose": "1-3",
        "yaml_template": """docking:
  enabled: true
  receptor: receptor.pdb
  path: docking/
  ligand_dir: ligands/

engine: vina
pose: 1-3

complex_generation:
  include_hetatm: false
  validate: true

binding_requirements:
  enabled: false
  mode: filter
  essential_residues:
    - residue: A:TRP86
      interaction: pi_stacking

ranking:
  enabled: true
  strategy: weighted_rank_sum
  primary_metric: docking_score
  metrics:
    docking_score:
      weight: 0.60
    hydrogen_bonds:
      weight: 0.40

output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
  keep_complexes: output/complexes
  run_manifest: output/run_manifest.json
""",
    },
    "ache_csv_rerank": {
        "id": "ache_csv_rerank",
        "title": "3-Compound AChE Dataset (Instant interactions_csv Re-Ranking)",
        "badge": "Instant Re-Ranking (<1s)",
        "mode": "interactions_csv",
        "description": (
            "Uses Dock2MD's `interactions_csv:` mode to skip PLIP and test ranking strategies, "
            "metric weights, and essential-residue filters (`A:PHE295`, `A:TRP86`, `A:TYR341`) "
            "in milliseconds."
        ),
        "interactions_csv": "sample_interactions.csv",
        "summary_csv": "sample_interactions.summary.csv",
        "coordinates_csv": "sample_interactions.coordinates.csv",
        "receptor_file": "ache_receptor.pdb",
        "yaml_template": """receptor: receptor.pdb

interactions_csv:
  enabled: true
  path: prior_run/interactions.csv

binding_requirements:
  enabled: true
  mode: filter
  essential_residues:
    - residue: A:PHE295
      interaction: hydrogen_bond

ranking:
  enabled: true
  strategy: weighted_rank_sum
  primary_metric: docking_score
  metrics:
    docking_score:
      weight: 0.50
    hydrogen_bonds:
      weight: 0.30
    important_residue_coverage:
      enabled: true
      weight: 0.20
      residues:
        - A:PHE295
        - A:TRP86
        - A:TYR341

output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
  run_manifest: output/run_manifest.json
""",
    },
    "ache_csv_full_ranking": {
        "id": "ache_csv_full_ranking",
        "title": "AChE Full Multi-Metric Ranking (Geometry + Profile CSV + Penalize)",
        "badge": "All Ranking Metrics (<1s)",
        "mode": "interactions_csv",
        "description": (
            "Demonstrates Dock2MD's full ranking engine: ligand efficiency (`docking_score_per_heavy_atom`), "
            "geometry-graded `important_residue_coverage`, pocket `binding_site_coverage`, curated `profile_csv` "
            "`interaction_similarity` (DD-205), and `binding_requirements.mode: penalize` (`essential_residue_satisfaction`)."
        ),
        "interactions_csv": "sample_interactions.csv",
        "summary_csv": "sample_interactions.summary.csv",
        "coordinates_csv": "sample_interactions.coordinates.csv",
        "receptor_file": "ache_receptor.pdb",
        "profile_csv_text": DEFAULT_PROFILE_CSV,
        "yaml_template": """receptor: receptor.pdb

interactions_csv:
  enabled: true
  path: prior_run/interactions.csv

binding_requirements:
  enabled: true
  mode: penalize
  essential_residues:
    - residue: A:PHE295
      interaction: hydrogen_bond
    - residue: A:TRP86
      interaction: pi_stacking

ranking:
  enabled: true
  strategy: weighted_rank_sum
  primary_metric: docking_score
  metrics:
    docking_score:
      weight: 0.25
    docking_score_per_heavy_atom:
      weight: 0.10
    important_residue_coverage:
      enabled: true
      weight: 0.20
      residues:
        - residue: A:PHE295
          interaction: hydrogen_bond
          weight: 2.0
        - residue: A:TRP86
          interaction: pi_stacking
          weight: 1.0
      geometry:
        enabled: true
    binding_site_coverage:
      enabled: true
      weight: 0.15
      residues:
        - A:TYR72
        - A:TRP86
        - A:TYR124
        - A:TRP286
        - A:PHE295
        - A:TYR337
        - A:TYR341
    interaction_similarity:
      enabled: true
      weight: 0.15
      reference_compound:
        profile_csv: reference/interaction_profile.csv
      geometry:
        enabled: false
    essential_residue_satisfaction:
      weight: 0.15

output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
  run_manifest: output/run_manifest.json
""",
    },
}


CONFIG_VALIDATION_SAMPLES: dict[str, dict[str, Any]] = {
    "valid_existing_docking": {
        "id": "valid_existing_docking",
        "title": "Valid Existing-Docking YAML (AChE Receptor)",
        "expected_outcome": "success",
        "kind": "interactions",
        "yaml": EXISTING_DOCKING_SAMPLES["ache_csv_rerank"]["yaml_template"],
    },
    "invalid_mistyped_residue": {
        "id": "invalid_mistyped_residue",
        "title": "Mistyped Residue A:ALA295 (Actual: PHE295)",
        "expected_outcome": "refused",
        "kind": "interactions",
        "yaml": """receptor: receptor.pdb

interactions_csv:
  enabled: true
  path: prior_run/interactions.csv

binding_requirements:
  enabled: true
  mode: filter
  essential_residues:
    - residue: A:ALA295
      interaction: hydrogen_bond

ranking:
  enabled: true
  strategy: weighted_rank_sum
  primary_metric: docking_score
  metrics:
    docking_score:
      weight: 0.60
    hydrogen_bonds:
      weight: 0.40

output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
""",
    },
    "invalid_placeholder": {
        "id": "invalid_placeholder",
        "title": "Unedited A:*** Placeholder (Load-Time Refusal)",
        "expected_outcome": "refused",
        "kind": "interactions",
        "yaml": """interactions_csv:
  enabled: true
  path: prior_run/interactions.csv

ranking:
  enabled: true
  strategy: weighted_rank_sum
  primary_metric: docking_score
  metrics:
    docking_score:
      weight: 0.50
    important_residue_coverage:
      enabled: true
      weight: 0.50
      residues:
        - A:***

output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
""",
    },
    "invalid_unknown_key": {
        "id": "invalid_unknown_key",
        "title": "Typo / Unknown YAML Key (Fail-Loud Schema Check)",
        "expected_outcome": "refused",
        "kind": "interactions",
        "yaml": """interactions_csv:
  enabled: true
  path: prior_run/interactions.csv

ranking:
  enabled: true
  stratgey: weighted_rank_sum
  primary_metric: docking_score
  metrics:
    docking_score:
      weight: 1.0

output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
""",
    },
}


def sample_path(filename: str) -> Path:
    path = (SAMPLE_DIR / filename).resolve()
    if path.parent != SAMPLE_DIR.resolve() or not path.exists():
        raise FileNotFoundError(f"Sample file not found: {filename}")
    return path


def list_all_samples() -> dict[str, Any]:
    def _public(entries: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
        out = []
        for item in entries.values():
            out.append(
                {
                    k: v
                    for k, v in item.items()
                    if not k.endswith("_file")
                    and not k.endswith("_entries")
                    and k not in ("interactions_csv", "summary_csv", "coordinates_csv")
                }
            )
        return out

    return {
        "reconstruct": _public(RECONSTRUCT_SAMPLES),
        "build": _public(BUILD_SAMPLES),
        "batch_build": _public(BATCH_BUILD_SAMPLES),
        "existing_docking": _public(EXISTING_DOCKING_SAMPLES),
        "validate_config": list(CONFIG_VALIDATION_SAMPLES.values()),
    }
