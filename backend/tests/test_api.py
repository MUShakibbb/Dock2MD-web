"""End-to-end backend smoke tests against the real `dock2md` CLI (zero mocking)."""

from __future__ import annotations

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.dock2md_runner import (
    probe_runtime_versions,
    run_build_complex,
    run_existing_docking,
    run_reconstruct_ligand,
    run_validate_config,
)
from app.samples import (
    BUILD_SAMPLES,
    CONFIG_VALIDATION_SAMPLES,
    EXISTING_DOCKING_SAMPLES,
    RECONSTRUCT_SAMPLES,
    sample_path,
)


def test_probe_runtime_versions():
    versions = probe_runtime_versions()
    assert versions.get("dock2md")
    assert versions.get("rdkit")
    assert versions.get("plip") == "3.0.0"


def test_reconstruct_clean_and_inverted_stereo():
    clean = RECONSTRUCT_SAMPLES["ache_donepezil_clean"]
    res_ok = run_reconstruct_ligand(
        pose_bytes=sample_path(clean["pose_file"]).read_bytes(),
        pose_filename=clean["pose_file"],
        pose_kind=clean["pose_kind"],
        reference_bytes=sample_path(clean["reference_file"]).read_bytes(),
        reference_filename=clean["reference_file"],
        reference_smiles=None,
    )
    assert res_ok["ok"] is True
    assert res_ok["reconstructed_sdf"] is not None
    assert res_ok["output_sha256"] is not None
    assert res_ok["ligand_stats"]["heavy_atoms"] == 28
    assert res_ok["ligand_stats"]["total_atoms"] == 57

    inv = RECONSTRUCT_SAMPLES["ache_donepezil_inverted"]
    res_fail = run_reconstruct_ligand(
        pose_bytes=sample_path(inv["pose_file"]).read_bytes(),
        pose_filename=inv["pose_file"],
        pose_kind=inv["pose_kind"],
        reference_bytes=sample_path(inv["reference_file"]).read_bytes(),
        reference_filename=inv["reference_file"],
        reference_smiles=None,
    )
    assert res_fail["ok"] is False
    assert "invert" in (res_fail["error"] or "").lower()


def test_build_clean_and_refusals():
    clean = BUILD_SAMPLES["ache_build_clean"]
    res_ok = run_build_complex(
        receptor_bytes=sample_path(clean["receptor_file"]).read_bytes(),
        receptor_filename=clean["receptor_file"],
        docking_bytes=sample_path(clean["docking_file"]).read_bytes(),
        docking_filename=clean["docking_file"],
        reference_bytes=sample_path(clean["reference_file"]).read_bytes(),
        reference_filename=clean["reference_file"],
        reference_smiles=None,
        mode="md",
        engine="vina",
        pose="1",
    )
    assert res_ok["ok"] is True
    assert res_ok["complex_pdb"] is not None
    assert res_ok["atom_counts"]["protein_atoms"] > 4000
    assert res_ok["atom_counts"]["ligand_atoms"] == 57

    inv = BUILD_SAMPLES["ache_build_inverted"]
    res_inv = run_build_complex(
        receptor_bytes=sample_path(inv["receptor_file"]).read_bytes(),
        receptor_filename=inv["receptor_file"],
        docking_bytes=sample_path(inv["docking_file"]).read_bytes(),
        docking_filename=inv["docking_file"],
        reference_bytes=sample_path(inv["reference_file"]).read_bytes(),
        reference_filename=inv["reference_file"],
        reference_smiles=None,
        mode="md",
        engine="vina",
        pose="1",
    )
    assert res_inv["ok"] is False

    missing = BUILD_SAMPLES["ache_build_missing_ref"]
    res_miss = run_build_complex(
        receptor_bytes=sample_path(missing["receptor_file"]).read_bytes(),
        receptor_filename=missing["receptor_file"],
        docking_bytes=sample_path(missing["docking_file"]).read_bytes(),
        docking_filename=missing["docking_file"],
        reference_bytes=None,
        reference_filename=None,
        reference_smiles=None,
        mode="md",
        engine="vina",
        pose="1",
    )
    assert res_miss["ok"] is False


def test_existing_docking_live_plip_and_csv_rerank():
    live = EXISTING_DOCKING_SAMPLES["ache_donepezil_live_plip"]
    res_live = run_existing_docking(
        yaml_text=live["yaml_template"],
        mode="docking",
        receptor_bytes=sample_path(live["receptor_file"]).read_bytes(),
        receptor_filename=live["receptor_file"],
        docking_files=[("donepezil.pdbqt", sample_path(live["docking_file"]).read_bytes())],
        ligand_files=[("donepezil.sdf", sample_path(live["reference_file"]).read_bytes())],
    )
    assert res_live["ok"] is True
    assert len(res_live["interactions"]) > 10
    assert len(res_live["coordinates"]) > 10
    assert len(res_live["ranking"]) == 1
    assert len(res_live["complexes"]) == 3

    csv_spec = EXISTING_DOCKING_SAMPLES["ache_csv_rerank"]
    res_csv = run_existing_docking(
        yaml_text=csv_spec["yaml_template"],
        mode="interactions_csv",
        receptor_bytes=sample_path(csv_spec["receptor_file"]).read_bytes(),
        receptor_filename=csv_spec["receptor_file"],
        interactions_csv_bytes=sample_path(csv_spec["interactions_csv"]).read_bytes(),
        summary_csv_bytes=sample_path(csv_spec["summary_csv"]).read_bytes(),
        coordinates_csv_bytes=sample_path(csv_spec["coordinates_csv"]).read_bytes(),
    )
    assert res_csv["ok"] is True
    assert len(res_csv["ranking"]) >= 1


def test_validate_config_pass_and_refuse():
    valid = CONFIG_VALIDATION_SAMPLES["valid_existing_docking"]
    r_ok = run_validate_config(yaml_text=valid["yaml"], kind=valid["kind"])
    assert r_ok["ok"] is True

    bad = CONFIG_VALIDATION_SAMPLES["invalid_placeholder"]
    r_bad = run_validate_config(yaml_text=bad["yaml"], kind=bad["kind"])
    assert r_bad["ok"] is False

    typo = CONFIG_VALIDATION_SAMPLES["invalid_unknown_key"]
    r_typo = run_validate_config(yaml_text=typo["yaml"], kind=typo["kind"])
    assert r_typo["ok"] is False

    bad_res = CONFIG_VALIDATION_SAMPLES["invalid_mistyped_residue"]
    r_res = run_validate_config(yaml_text=bad_res["yaml"], kind=bad_res["kind"])
    assert r_res["ok"] is False
    assert "chain A residue 295 is PHE" in (r_res["error"] or "")


def test_reconstruct_via_smiles_and_invalid_smiles():
    clean = RECONSTRUCT_SAMPLES["ache_donepezil_clean"]
    # First obtain canonical isomeric SMILES from the clean reference SDF
    res_ref = run_reconstruct_ligand(
        pose_bytes=sample_path(clean["pose_file"]).read_bytes(),
        pose_filename=clean["pose_file"],
        pose_kind=clean["pose_kind"],
        reference_bytes=sample_path(clean["reference_file"]).read_bytes(),
        reference_filename=clean["reference_file"],
        reference_smiles=None,
    )
    smi = res_ref["ligand_stats"]["canonical_smiles"]
    assert smi

    res_smi = run_reconstruct_ligand(
        pose_bytes=sample_path(clean["pose_file"]).read_bytes(),
        pose_filename=clean["pose_file"],
        pose_kind=clean["pose_kind"],
        reference_bytes=None,
        reference_filename=None,
        reference_smiles=smi,
    )
    assert res_smi["ok"] is True
    assert res_smi["ligand_stats"]["heavy_atoms"] == 28

    res_bad_smi = run_reconstruct_ligand(
        pose_bytes=sample_path(clean["pose_file"]).read_bytes(),
        pose_filename=clean["pose_file"],
        pose_kind=clean["pose_kind"],
        reference_bytes=None,
        reference_filename=None,
        reference_smiles="NOT_A_VALID_SMILES(((123",
    )
    assert res_bad_smi["ok"] is False
    assert res_bad_smi["outcome"] == "invalid_input"
