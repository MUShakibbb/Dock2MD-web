"""End-to-end backend smoke tests against the real `dock2md` CLI (zero mocking)."""

from __future__ import annotations

import asyncio
import io
import os
import sys
import time
import zipfile
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.dock2md_runner import (
    ALLOWED_DOCKING_EXTENSIONS,
    MAX_BATCH_BUILD_COMPLEXES,
    MAX_BATCH_BUILD_FILES,
    _sanitize_existing_docking_yaml,
    execute_batch_build_in_dir,
    execute_existing_docking_in_dir,
    expand_uploaded_files,
    probe_runtime_versions,
    run_build_complex,
    run_existing_docking,
    run_reconstruct_ligand,
    run_validate_config,
)
from app.job_store import JobRecord, JobStore
from app.samples import (
    BUILD_SAMPLES,
    CONFIG_VALIDATION_SAMPLES,
    DEFAULT_PROFILE_CSV,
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


def _make_zip_bytes(entries: dict[str, bytes]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name, data in entries.items():
            zf.writestr(name, data)
    return buf.getvalue()


def test_zip_multi_compound_upload_and_pose_cap():
    live = EXISTING_DOCKING_SAMPLES["ache_donepezil_live_plip"]
    dock_raw = sample_path(live["docking_file"]).read_bytes()
    ref_raw = sample_path(live["reference_file"]).read_bytes()

    dock_zip = _make_zip_bytes(
        {
            "batch/cmpd_a.pdbqt": dock_raw,
            "batch/cmpd_b.pdbqt": dock_raw,
            "__MACOSX/batch/._cmpd_a.pdbqt": b"garbage",
        }
    )
    lig_zip = _make_zip_bytes(
        {
            "ligands/cmpd_a.sdf": ref_raw,
            "ligands/cmpd_b.sdf": ref_raw,
        }
    )

    res = run_existing_docking(
        yaml_text=live["yaml_template"],
        mode="docking",
        receptor_bytes=sample_path(live["receptor_file"]).read_bytes(),
        receptor_filename=live["receptor_file"],
        docking_files=[("batch_docking.zip", dock_zip)],
        ligand_files=[("batch_ligands.zip", lig_zip)],
    )
    assert res["ok"] is True, res.get("error") or res.get("stderr")
    assert len(res["ranking"]) == 2
    assert len(res["complex_keys"]) == 6
    assert len(res["complexes"]) == 3  # inline cap for lightweight JSON
    assert len(res["interactions"]) > 20

    # Fail-loud >150 pose ceiling check
    over_yaml = live["yaml_template"].replace("pose: 1-3", "pose: 1-100")
    res_over = run_existing_docking(
        yaml_text=over_yaml,
        mode="docking",
        receptor_bytes=sample_path(live["receptor_file"]).read_bytes(),
        receptor_filename=live["receptor_file"],
        docking_files=[("batch_docking.zip", dock_zip)],
        ligand_files=[("batch_ligands.zip", lig_zip)],
    )
    assert res_over["ok"] is False
    assert "150-pose web limit" in (res_over["error"] or "")

    # selection.top_n keeps effective pose count under 150
    sel_yaml = over_yaml + "\nselection:\n  enabled: true\n  top_n:\n    enabled: true\n    value: 1\n  unit: compound\n"
    data, _ = _sanitize_existing_docking_yaml(
        sel_yaml,
        mode="docking",
        receptor_rel="receptor.pdb",
        docking_dir_rel="docking",
        docking_file_count=2,
        ligand_dir_rel="ligands",
        complexes_dir_rel=None,
        interactions_csv_rel=None,
        scores_input_rel=None,
        reference_pose_rel=None,
        reference_ligand_rel=None,
        profile_csv_rel=None,
    )
    assert data["pose"] == "1-100"


def test_full_ranking_all_metrics_strategies_and_requirements():
    full = EXISTING_DOCKING_SAMPLES["ache_csv_full_ranking"]
    rec_bytes = sample_path(full["receptor_file"]).read_bytes()
    icsv = sample_path(full["interactions_csv"]).read_bytes()
    scsv = sample_path(full["summary_csv"]).read_bytes()
    ccsv = sample_path(full["coordinates_csv"]).read_bytes()

    # 1. Full multi-metric weighted_rank_sum + geometry + binding_site + profile_csv + penalize
    res_full = run_existing_docking(
        yaml_text=full["yaml_template"],
        mode="interactions_csv",
        receptor_bytes=rec_bytes,
        receptor_filename=full["receptor_file"],
        interactions_csv_bytes=icsv,
        summary_csv_bytes=scsv,
        coordinates_csv_bytes=ccsv,
        profile_csv_bytes=DEFAULT_PROFILE_CSV.encode("utf-8"),
    )
    assert res_full["ok"] is True, res_full.get("error") or res_full.get("stderr")
    assert len(res_full["ranking"]) == 3
    cols = set(res_full["ranking"][0].keys())
    assert "docking_score" in cols
    assert "docking_score_per_heavy_atom" in cols

    # 2. complex_requirements (all_of + any_of) + lexicographic strategy
    lex_yaml = """receptor: receptor.pdb
interactions_csv:
  enabled: true
  path: prior_run/interactions.csv
complex_requirements:
  enabled: true
  mandatory:
    all_of:
      - residue: A:TYR341
      - any_of:
          - residue: A:PHE295
            interaction: hydrogen_bond
          - residue: A:SER203
            interaction: hydrogen_bond
ranking:
  enabled: true
  strategy: lexicographic
  primary_metric: docking_score
  metrics:
    docking_score: {}
    hydrogen_bonds: {}
output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
"""
    res_lex = run_existing_docking(
        yaml_text=lex_yaml,
        mode="interactions_csv",
        receptor_bytes=rec_bytes,
        receptor_filename=full["receptor_file"],
        interactions_csv_bytes=icsv,
        summary_csv_bytes=scsv,
    )
    assert res_lex["ok"] is True, res_lex.get("error") or res_lex.get("stderr")
    assert len(res_lex["ranking"]) >= 1

    # 3. single strategy (docking_score_per_heavy_atom, no weights)
    single_yaml = """receptor: receptor.pdb
interactions_csv:
  enabled: true
  path: prior_run/interactions.csv
ranking:
  enabled: true
  strategy: single
  primary_metric: docking_score_per_heavy_atom
  metrics:
    docking_score_per_heavy_atom: {}
output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
"""
    res_single = run_existing_docking(
        yaml_text=single_yaml,
        mode="interactions_csv",
        receptor_bytes=rec_bytes,
        receptor_filename=full["receptor_file"],
        interactions_csv_bytes=icsv,
        summary_csv_bytes=scsv,
    )
    assert res_single["ok"] is True, res_single.get("error") or res_single.get("stderr")
    assert len(res_single["ranking"]) == 3
    assert res_single["ranking"][0]["compound_id"] == "CHEMBL1082979"

    # 4. selection.top_n in docking: mode + interaction_similarity with reference_compound.pose + geometry
    live = EXISTING_DOCKING_SAMPLES["ache_donepezil_live_plip"]
    ref_pose_yaml = """docking:
  enabled: true
  receptor: receptor.pdb
  path: docking/
  ligand_dir: ligands/
engine: vina
pose: 1-2
selection:
  enabled: true
  top_n:
    enabled: true
    value: 1
  unit: compound
ranking:
  enabled: true
  strategy: rank_sum
  primary_metric: docking_score
  metrics:
    docking_score: {}
    interaction_similarity:
      enabled: true
      reference_compound:
        pose: reference/known_binder.pdb
      geometry:
        enabled: true
output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
  keep_complexes: output/complexes
"""
    dock_raw = sample_path(live["docking_file"]).read_bytes()
    ref_raw = sample_path(live["reference_file"]).read_bytes()
    res_refpose = run_existing_docking(
        yaml_text=ref_pose_yaml,
        mode="docking",
        receptor_bytes=sample_path(live["receptor_file"]).read_bytes(),
        receptor_filename=live["receptor_file"],
        docking_files=[("cmpd_1.pdbqt", dock_raw), ("cmpd_2.pdbqt", dock_raw)],
        ligand_files=[("cmpd_1.sdf", ref_raw), ("cmpd_2.sdf", ref_raw)],
        reference_pose_bytes=sample_path("ache_complex.pdb").read_bytes(),
        reference_pose_filename="ache_complex.pdb",
        reference_ligand_bytes=ref_raw,
        reference_ligand_filename=live["reference_file"],
    )
    assert res_refpose["ok"] is True, res_refpose.get("error") or res_refpose.get("stderr")
    assert len(res_refpose["ranking"]) == 1


def test_complexes_mode_live_plip():
    comp_yaml = """complexes:
  enabled: true
  path: complexes_in/
output:
  interactions_csv: output/interactions.csv
  run_manifest: output/run_manifest.json
"""
    res = run_existing_docking(
        yaml_text=comp_yaml,
        mode="complexes",
        complex_files=[("ache_complex.pdb", sample_path("ache_complex.pdb").read_bytes())],
    )
    assert res["ok"] is True, res.get("error") or res.get("stderr")
    assert len(res["interactions"]) >= 5
    assert res["complex_keys"] == ["ache_complex"]


def test_job_store_async_lifecycle_complex_fetch_and_zip():
    live = EXISTING_DOCKING_SAMPLES["ache_donepezil_live_plip"]

    async def _run():
        store = JobStore(asyncio.Semaphore(1))
        rec = store.create_job(total_files=1)

        def _worker(job: JobRecord):
            assert job.work_dir is not None
            res = execute_existing_docking_in_dir(
                job.work_dir,
                yaml_text=live["yaml_template"],
                mode="docking",
                receptor_bytes=sample_path(live["receptor_file"]).read_bytes(),
                receptor_filename=live["receptor_file"],
                docking_files=[("donepezil.pdbqt", sample_path(live["docking_file"]).read_bytes())],
                ligand_files=[("donepezil.sdf", sample_path(live["reference_file"]).read_bytes())],
                on_progress=lambda poses_done, line: store.update_progress(
                    job.job_id, poses_completed=poses_done, last_log=line
                ),
            )
            res["job_id"] = job.job_id
            res["has_zip"] = bool(res.get("ok"))
            return res

        store.launch(rec, _worker)
        for _ in range(180):
            st = store.get(rec.job_id)
            assert st is not None
            if st.status in ("done", "error"):
                break
            await asyncio.sleep(0.25)

        final = store.get(rec.job_id)
        assert final is not None
        assert final.status == "done", final.to_status_dict()
        payload = final.to_status_dict()
        res = payload["result"]
        assert res["ok"] is True
        assert res["has_zip"] is True
        assert len(res["complex_keys"]) == 3

        stem = res["complex_keys"][0]
        pdb_text = store.get_complex_pdb(rec.job_id, stem)
        assert pdb_text is not None and "ATOM" in pdb_text

        zbytes = store.build_results_zip(rec.job_id)
        assert zbytes is not None
        with zipfile.ZipFile(io.BytesIO(zbytes)) as zf:
            names = set(zf.namelist())
            assert "workflow_existing_docking.yaml" in names
            assert "interactions.csv" in names
            assert "final_ranking.csv" in names

        # Clean up ephemeral work_dir after assertions
        if final.work_dir and final.work_dir.exists():
            import shutil
            shutil.rmtree(final.work_dir, ignore_errors=True)

    asyncio.run(_run())


def test_async_job_http_endpoints_when_fastapi_available():
    fastapi_testclient = pytest.importorskip("fastapi.testclient")
    pytest.importorskip("httpx")
    from app.main import app

    with fastapi_testclient.TestClient(app) as client:
        h = client.get("/health")
        assert h.status_code == 200
        hdata = h.json()
        assert hdata["max_live_poses"] == 150
        assert hdata["max_batch_upload_mb"] == 25
        assert hdata["max_batch_build_files"] == MAX_BATCH_BUILD_FILES
        assert hdata["max_batch_build_complexes"] == MAX_BATCH_BUILD_COMPLEXES

        resp = client.post(
            "/api/existing-docking/jobs",
            data={"sample_id": "ache_csv_full_ranking", "mode": "interactions_csv"},
        )
        assert resp.status_code == 200, resp.text
        job_id = resp.json()["job_id"]

        status_payload = None
        for _ in range(60):
            poll = client.get(f"/api/jobs/{job_id}")
            assert poll.status_code == 200
            status_payload = poll.json()
            if status_payload["status"] in ("done", "error"):
                break
            time.sleep(0.25)

        assert status_payload is not None
        assert status_payload["status"] == "done", status_payload
        assert status_payload["result"]["ok"] is True
        z_resp = client.get(f"/api/jobs/{job_id}/download.zip")
        assert z_resp.status_code == 200


def test_bundled_complexes_sample_and_honest_ranking_refusal():
    assert "ache_4ey7_docking" in EXISTING_DOCKING_SAMPLES
    assert "ache_complex_pdb" in EXISTING_DOCKING_SAMPLES
    assert "ache_interactions_csv" in EXISTING_DOCKING_SAMPLES

    comp_spec = EXISTING_DOCKING_SAMPLES["ache_complex_pdb"]
    assert comp_spec["mode"] == "complexes"
    res_ok = run_existing_docking(
        yaml_text=comp_spec["yaml_template"],
        mode="complexes",
        complex_files=[(comp_spec["complex_file"], sample_path(comp_spec["complex_file"]).read_bytes())],
    )
    assert res_ok["ok"] is True, res_ok.get("error") or res_ok.get("stderr")
    assert len(res_ok["interactions"]) >= 5
    assert res_ok["complex_keys"] == ["ache_complex"]
    assert "scores_input" not in (res_ok.get("sanitized_yaml") or "")

    # 1. Interaction-only ranking (hydrogen_bonds) in complexes: mode succeeds
    interaction_ranking_complexes_yaml = """complexes:
  enabled: true
  path: complexes_in/
ranking:
  enabled: true
  strategy: single
  primary_metric: hydrogen_bonds
  metrics:
    hydrogen_bonds: {}
output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
"""
    res_ranked = run_existing_docking(
        yaml_text=interaction_ranking_complexes_yaml,
        mode="complexes",
        complex_files=[(comp_spec["complex_file"], sample_path(comp_spec["complex_file"]).read_bytes())],
    )
    assert res_ranked["ok"] is True, res_ranked.get("error") or res_ranked.get("stderr")
    assert len(res_ranked["ranking"]) == 1
    assert res_ranked["ranking"][0]["compound_id"] == "ache_complex"
    assert "ache_complex" in res_ranked["complexes"]

    # 2. Score-based ranking (docking_score) in complexes: mode must still be refused honestly
    ranking_in_complexes_yaml = """complexes:
  enabled: true
  path: complexes_in/
ranking:
  enabled: true
  strategy: single
  primary_metric: docking_score
  metrics:
    docking_score: {}
output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
"""
    res_refused = run_existing_docking(
        yaml_text=ranking_in_complexes_yaml,
        mode="complexes",
        complex_files=[(comp_spec["complex_file"], sample_path(comp_spec["complex_file"]).read_bytes())],
    )
    assert res_refused["ok"] is False
    assert "docking_score" in (res_refused["error"] or "").lower() or "ranking" in (res_refused["error"] or "").lower()
    assert "complexes" in (res_refused["error"] or "").lower()


def test_validate_config_with_custom_uploaded_receptor():
    t4l_rec = sample_path("t4l_receptor.pdb").read_bytes()

    # T4L has A:PHE4 (and A:GLU5), NOT AChE's A:PHE295
    t4l_valid_yaml = """receptor: receptor.pdb
interactions_csv:
  enabled: true
  path: prior_run/interactions.csv
binding_requirements:
  enabled: true
  mode: filter
  essential_residues:
    - residue: A:PHE4
      interaction: hydrophobic
ranking:
  enabled: true
  strategy: single
  primary_metric: docking_score
  metrics:
    docking_score: {}
output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
"""
    r_ok = run_validate_config(
        yaml_text=t4l_valid_yaml,
        kind="interactions",
        receptor_bytes=t4l_rec,
        receptor_filename="t4l_receptor.pdb",
    )
    assert r_ok["ok"] is True, r_ok.get("error") or r_ok.get("stderr")

    # AChE residue A:PHE295 must fail against the uploaded T4L receptor (proving no AChE stub override!)
    ache_res_yaml = t4l_valid_yaml.replace("residue: A:PHE4", "residue: A:PHE295")
    r_fail = run_validate_config(
        yaml_text=ache_res_yaml,
        kind="interactions",
        receptor_bytes=t4l_rec,
        receptor_filename="t4l_receptor.pdb",
    )
    assert r_fail["ok"] is False
    assert "295" in (r_fail["error"] or "")


def test_zip_relative_paths_traversal_collision_and_mae_acceptance():
    assert ".mae" in ALLOWED_DOCKING_EXTENSIONS
    assert ".maegz" in ALLOWED_DOCKING_EXTENSIONS

    # 1. Preserves sanitized relative paths and accepts .mae
    good_zip = _make_zip_bytes(
        {
            "run1/sub_a/ligand_a.mae": b"mae-data-a",
            "run1/sub_b/ligand_a.mae": b"mae-data-b",
        }
    )
    expanded = expand_uploaded_files(
        [("glide_batch.zip", good_zip)],
        allowed_exts=ALLOWED_DOCKING_EXTENSIONS,
    )
    assert [p for p, _ in expanded] == ["run1/sub_a/ligand_a.mae", "run1/sub_b/ligand_a.mae"]

    # 2. Loudly refuses duplicate path collisions
    dup_zip_a = _make_zip_bytes({"batch/cmpd.pdbqt": b"a"})
    dup_zip_b = _make_zip_bytes({"batch/cmpd.pdbqt": b"b"})
    with pytest.raises(ValueError, match="Duplicate file collision"):
        expand_uploaded_files(
            [("a.zip", dup_zip_a), ("b.zip", dup_zip_b)],
            allowed_exts=ALLOWED_DOCKING_EXTENSIONS,
        )

    # 3. Loudly refuses path traversal (..) and absolute paths
    traversal_zip = _make_zip_bytes({"../../etc/evil.pdbqt": b"bad"})
    with pytest.raises(ValueError, match="Path traversal"):
        expand_uploaded_files(
            [("evil.zip", traversal_zip)],
            allowed_exts=ALLOWED_DOCKING_EXTENSIONS,
        )

    abs_zip = _make_zip_bytes({"/etc/evil.pdbqt": b"bad"})
    with pytest.raises(ValueError, match="Absolute path"):
        expand_uploaded_files(
            [("abs.zip", abs_zip)],
            allowed_exts=ALLOWED_DOCKING_EXTENSIONS,
        )


def test_scores_input_omitted_outside_docking_mode():
    icsv_yaml = EXISTING_DOCKING_SAMPLES["ache_interactions_csv"]["yaml_template"]
    data, sanitized = _sanitize_existing_docking_yaml(
        icsv_yaml,
        mode="interactions_csv",
        receptor_rel="receptor.pdb",
        docking_dir_rel=None,
        docking_file_count=0,
        ligand_dir_rel=None,
        complexes_dir_rel=None,
        interactions_csv_rel="prior_run/interactions.csv",
        scores_input_rel="scores_input.csv",
        reference_pose_rel=None,
        reference_ligand_rel=None,
        profile_csv_rel=None,
    )
    assert "scores_input" not in data
    assert "scores_input" not in sanitized


def test_http_complexes_sample_and_validate_with_upload():
    fastapi_testclient = pytest.importorskip("fastapi.testclient")
    pytest.importorskip("httpx")
    from app.main import app

    with fastapi_testclient.TestClient(app) as client:
        # 1. Bundled complexes sample via HTTP
        resp = client.post(
            "/api/existing-docking",
            data={"sample_id": "ache_complex_pdb", "mode": "complexes"},
        )
        assert resp.status_code == 200, resp.text
        payload = resp.json()
        assert payload["ok"] is True, payload.get("error")
        assert payload["mode"] == "complexes"
        assert len(payload["interactions"]) >= 5

        # 2. /api/validate-config with custom uploaded receptor
        t4l_rec = sample_path("t4l_receptor.pdb").read_bytes()
        yaml_body = """receptor: receptor.pdb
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
  strategy: single
  primary_metric: docking_score
  metrics:
    docking_score: {}
output:
  interactions_csv: output/interactions.csv
  final_ranking_csv: output/final_ranking.csv
"""
        v_resp = client.post(
            "/api/validate-config",
            data={"yaml_text": yaml_body, "kind": "interactions", "mode": "interactions_csv"},
            files={"receptor": ("t4l_receptor.pdb", t4l_rec, "chemical/x-pdb")},
        )
        assert v_resp.status_code == 200, v_resp.text
        assert v_resp.json()["ok"] is False
        assert "295" in (v_resp.json().get("error") or "")


def test_batch_build_limits_and_missing_pose_not_counted_as_failure(tmp_path):
    rec_raw = sample_path("ache_receptor.pdb").read_bytes()
    dock_raw = sample_path("ache_donepezil_docking.pdbqt").read_bytes()
    ref_raw = sample_path("ache_donepezil_ref.sdf").read_bytes()

    # 1. >60 docking files refusal (says "more than 60", not "61")
    too_many_files = [(f"cmpd_{i:03d}.pdbqt", dock_raw) for i in range(MAX_BATCH_BUILD_FILES + 5)]
    res_files = execute_batch_build_in_dir(
        tmp_path / "over_files",
        receptor_bytes=rec_raw,
        receptor_filename="ache_receptor.pdb",
        docking_items=too_many_files,
        ligand_items=None,
        engine="vina",
        mode="visualization",
        pose="1",
    )
    assert res_files["ok"] is False
    assert f"more than {MAX_BATCH_BUILD_FILES}" in (res_files["error"] or "").lower()
    assert "61" not in (res_files["error"] or "")
    assert res_files["built_complexes"] == []
    assert res_files["failed_items"] == []
    assert res_files["skipped_items"] == []
    assert res_files["built_count"] == 0
    assert res_files["failed_count"] == 0
    assert res_files["skipped_count"] == 0
    assert res_files["has_manifest"] is False

    # 2. >100 estimated complexes refusal (25 files x 5 poses = 125 > 100)
    many_poses_files = [(f"cmpd_{i:02d}.pdbqt", dock_raw) for i in range(25)]
    res_complexes = execute_batch_build_in_dir(
        tmp_path / "over_complexes",
        receptor_bytes=rec_raw,
        receptor_filename="ache_receptor.pdb",
        docking_items=many_poses_files,
        ligand_items=None,
        engine="vina",
        mode="visualization",
        pose="1-5",
    )
    assert res_complexes["ok"] is False
    assert str(MAX_BATCH_BUILD_COMPLEXES) in (res_complexes["error"] or "")

    # 3. Duplicate basenames across subdirectories in a ZIP are refused loudly
    dup_base_zip = _make_zip_bytes(
        {
            "sub_a/same.pdbqt": dock_raw,
            "sub_b/same.pdbqt": dock_raw,
        }
    )
    res_dup = execute_batch_build_in_dir(
        tmp_path / "dup_base",
        receptor_bytes=rec_raw,
        receptor_filename="ache_receptor.pdb",
        docking_items=[("dups.zip", dup_base_zip)],
        ligand_items=None,
        engine="vina",
        mode="visualization",
        pose="1",
    )
    assert res_dup["ok"] is False
    assert "duplicate" in (res_dup["error"] or "").lower()

    # 4. Asking for a pose beyond what exists in a file (e.g. pose 1,12) does NOT inflate failed_count
    work_missing_pose = tmp_path / "missing_pose"
    work_missing_pose.mkdir()
    res_mp = execute_batch_build_in_dir(
        work_missing_pose,
        receptor_bytes=rec_raw,
        receptor_filename="ache_receptor.pdb",
        docking_items=[("donepezil_clean.pdbqt", dock_raw)],
        ligand_items=[("donepezil_clean.sdf", ref_raw)],
        engine="vina",
        mode="md",
        pose="1,12",
    )
    assert res_mp["ok"] is True, res_mp.get("error") or res_mp.get("stderr")
    assert res_mp["built_count"] == 1
    assert res_mp["failed_count"] == 0
    assert res_mp["failed_items"] == []

    # 5. Non-ZIP folder uploads skip macOS AppleDouble dotfiles (._*) and __MACOSX/ entries
    folder_expanded = expand_uploaded_files(
        [
            ("poses/cmpd.pdbqt", dock_raw),
            ("poses/._cmpd.pdbqt", b"appledouble-junk"),
            ("__MACOSX/poses/cmpd.pdbqt", b"macosx-junk"),
            ("poses/.DS_Store", b"ds-store"),
        ],
        allowed_exts=ALLOWED_DOCKING_EXTENSIONS,
    )
    assert [p for p, _ in folder_expanded] == ["cmpd.pdbqt"]


def test_batch_build_job_store_demo_and_zip():
    from app.samples import BATCH_BUILD_SAMPLES

    spec = BATCH_BUILD_SAMPLES["ache_bulk_demo"]
    rec_raw = sample_path(spec["receptor_file"]).read_bytes()
    dock_items = [(dest, sample_path(src).read_bytes()) for dest, src in spec["docking_entries"]]
    lig_items = [(dest, sample_path(src).read_bytes()) for dest, src in spec["ligand_entries"]]

    async def _run():
        store = JobStore(asyncio.Semaphore(1))
        rec = store.create_job(total_files=len(dock_items))

        def _worker(job: JobRecord):
            assert job.work_dir is not None
            res = execute_batch_build_in_dir(
                job.work_dir,
                receptor_bytes=rec_raw,
                receptor_filename=spec["receptor_file"],
                docking_items=dock_items,
                ligand_items=lig_items,
                engine=spec["engine"],
                mode=spec["mode"],
                pose=spec["pose"],
                on_progress=lambda poses_done, line: store.update_progress(
                    job.job_id, poses_completed=poses_done, last_log=line
                ),
            )
            res["job_id"] = job.job_id
            res["has_zip"] = bool(res.get("ok") or res.get("built_count", 0) > 0)
            return res

        store.launch(rec, _worker)
        for _ in range(120):
            st = store.get(rec.job_id)
            assert st is not None
            if st.status in ("done", "error"):
                break
            await asyncio.sleep(0.25)

        final = store.get(rec.job_id)
        assert final is not None and final.status == "done", final
        res = final.result
        assert res is not None and res["ok"] is True, res
        assert res["built_count"] == 1
        assert res["failed_count"] == 1
        assert any("invert" in item["reason"].lower() for item in res["failed_items"])
        assert res["preview_filename"] == res["built_complexes"][0]["filename"]
        assert res["preview_pdb"] and "ATOM" in res["preview_pdb"]
        assert final.poses_completed >= 2

        stem = res["built_complexes"][0]["stem"]
        pdb_text = store.get_complex_pdb(rec.job_id, stem)
        assert pdb_text is not None and "ATOM" in pdb_text

        zbytes = store.build_results_zip(rec.job_id)
        assert zbytes is not None
        with zipfile.ZipFile(io.BytesIO(zbytes)) as zf:
            names = set(zf.namelist())
            assert "batch_manifest.csv" in names
            assert f"complexes/{res['preview_filename']}" in names

        if final.work_dir and final.work_dir.exists():
            import shutil
            shutil.rmtree(final.work_dir, ignore_errors=True)

    asyncio.run(_run())


def test_http_batch_build_demo_and_zip_upload():
    fastapi_testclient = pytest.importorskip("fastapi.testclient")
    pytest.importorskip("httpx")
    from app.main import app

    def _poll_job(client, job_id: str) -> dict:
        payload = None
        for _ in range(120):
            r = client.get(f"/api/jobs/{job_id}")
            assert r.status_code == 200
            payload = r.json()
            if payload["status"] in ("done", "error"):
                return payload
            time.sleep(0.25)
        raise AssertionError(f"Job {job_id} did not finish in time: {payload}")

    with fastapi_testclient.TestClient(app) as client:
        # 1. Bundled ache_bulk_demo: 1 clean pass + 1 stereo refusal
        resp = client.post("/api/batch-build/jobs", data={"sample_id": "ache_bulk_demo"})
        assert resp.status_code == 200, resp.text
        job_id = resp.json()["job_id"]

        done = _poll_job(client, job_id)
        assert done["status"] == "done", done
        res = done["result"]
        assert res["ok"] is True, res.get("error") or res.get("stderr")
        assert res["built_count"] == 1
        assert res["failed_count"] == 1
        assert len(res["built_complexes"]) == 1
        assert res["preview_filename"] == res["built_complexes"][0]["filename"]
        assert res["preview_pdb"] and "ATOM" in res["preview_pdb"]
        assert any("invert" in item["reason"].lower() for item in res["failed_items"])

        # On-demand complex PDB fetch
        stem = res["built_complexes"][0]["stem"]
        c_resp = client.get(f"/api/jobs/{job_id}/complex/{stem}")
        assert c_resp.status_code == 200, c_resp.text
        assert "ATOM" in c_resp.json()["pdb"]

        # Download ZIP includes batch_manifest.csv and complexes/*.pdb
        z_resp = client.get(f"/api/jobs/{job_id}/download.zip")
        assert z_resp.status_code == 200, z_resp.text
        with zipfile.ZipFile(io.BytesIO(z_resp.content)) as zf:
            names = set(zf.namelist())
            assert "batch_manifest.csv" in names
            assert f"complexes/{res['preview_filename']}" in names

        # 2. ZIP upload of docking poses + ligands
        rec_raw = sample_path("ache_receptor.pdb").read_bytes()
        dock_raw = sample_path("ache_donepezil_docking.pdbqt").read_bytes()
        ref_raw = sample_path("ache_donepezil_ref.sdf").read_bytes()

        dock_zip = _make_zip_bytes(
            {
                "poses/lig_a.pdbqt": dock_raw,
                "poses/lig_b.pdbqt": dock_raw,
            }
        )
        lig_zip = _make_zip_bytes(
            {
                "refs/lig_a.sdf": ref_raw,
                "refs/lig_b.sdf": ref_raw,
            }
        )
        resp_zip = client.post(
            "/api/batch-build/jobs",
            data={"engine": "vina", "mode": "md", "pose": "1"},
            files=[
                ("receptor_file", ("ache_receptor.pdb", rec_raw, "chemical/x-pdb")),
                ("docking_files", ("poses.zip", dock_zip, "application/zip")),
                ("ligand_files", ("refs.zip", lig_zip, "application/zip")),
            ],
        )
        assert resp_zip.status_code == 200, resp_zip.text
        zip_job_id = resp_zip.json()["job_id"]
        done_zip = _poll_job(client, zip_job_id)
        assert done_zip["status"] == "done", done_zip
        res_zip = done_zip["result"]
        assert res_zip["ok"] is True, res_zip.get("error") or res_zip.get("stderr")
        assert res_zip["built_count"] == 2
        assert res_zip["failed_count"] == 0
        assert len(res_zip["built_complexes"]) == 2

        # 3. omit_sample_reference=true suppresses bundled ligand injection in --mode md
        resp_omit = client.post(
            "/api/batch-build/jobs",
            data={"sample_id": "ache_bulk_demo", "mode": "md", "omit_sample_reference": "true"},
        )
        assert resp_omit.status_code == 200, resp_omit.text
        done_omit = _poll_job(client, resp_omit.json()["job_id"])
        assert done_omit["status"] == "done", done_omit
        res_omit = done_omit["result"]
        assert res_omit["built_count"] == 0
        assert res_omit["ligand_file_count"] == 0
