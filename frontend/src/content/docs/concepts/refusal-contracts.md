---
title: Refusal Contracts & SHA-256 Provenance
description: Practical guide to Dock2MD's three contract surfaces, machine-readable DOCK2MD_OUTCOME markers, and creation-time provenance files.
---

In Dock2MD, an anticipated scientific, structural, or configuration defect is a **typed refusal**, not a crash and never a silent exit `0`. Every refusal tells you *what was expected*, *what was found*, *how to fix it*, and *which contract fired*.

## 1. The Three Contract Surfaces

| Surface | Commands | What It Refuses | Representative Exceptions |
|---|---|---|---|
| **Surface 1 · Load-Time Config** | `validate-config`, `run`, `interactions --config`, `md run`, `md batch` | Unknown YAML keys, active `A:***` / `CHEMBL***` placeholders, mistyped receptor residues, engine/metric mismatches, missing docking box | `WorkflowConfigError`, `InteractionsConfigError`, `ExecutionProfileError` |
| **Surface 2 · Realised Ligand Chemistry** | `reconstruct-ligand`, `build --mode md`, `batch --mode md`, `prepare-complex` | Bondless pose with no `-l`, multi-fragment/bondless reference SDF, atom/graph mismatch, `R/S` or `E/Z` inversion, planar/twisted ambiguity, misplaced explicit H | `ChiralInversionError`, `StereochemicalAmbiguityError`, `CoordinateTransferError`, `AtomMismatchError` |
| **Surface 3 · Pre-MD Receptor & System Integrity** | `md prepare`, `md run`, `prepare-complex`, PLIP runs | Backbone chain gaps, unrecorded covalent contacts (`d < 1.15 × Σr_cov`), severe steric clashes (`d < 0.75 × Σr_vdW`), unsupported receptor residues (e.g. `MSE`), unmodeled metal sites, strippable heteroatoms (when `policy: refuse`), `plip != 3.0.0` | `PreparationError`, `StericClashError`, `UnsupportedResidueError`, `UnsupportedHeteroatomError`, `MetalCoordinationError`, `PLIPContractViolation` |

---

## 2. Reading a Refusal & `DOCK2MD_OUTCOME:`

Every anticipated CLI refusal writes a structured diagnostic block to stderr — with **no Python traceback** — followed by a single machine-readable `DOCK2MD_OUTCOME:` line:

```text title="Example stderr on stereochemical refusal (exit code 1)"
ERROR: Dock2MD failed: The pose's coordinates invert 1 stereo element(s) the reference chemistry declares: C6. The result would declare one stereoisomer while its geometry is another.

Expected:
  pose geometry matching every declared stereocentre and E/Z bond
Found:
  1 inverted declared stereo element(s)
Suggestion:
  Check that the reference chemistry and the pose are the same stereoisomer. For a crystal structure, compare the deposited ligand's configuration with the CCD definition.
DOCK2MD_OUTCOME: typed_error ChiralInversionError
```

### All Five `DOCK2MD_OUTCOME:` Categories

A successful run (exit code `0`) prints **no** `DOCK2MD_OUTCOME:` line. Every non-zero exit prints exactly one:

| Stderr Line | Exit Code | Meaning | Action |
|---|---|---|---|
| `DOCK2MD_OUTCOME: typed_error <ExceptionClass>` | `1` | Anticipated refusal, input fault, or external-tool failure (no traceback) | Inspect `Expected:`/`Found:`/`Suggestion:` or `<ExceptionClass>` and fix the input |
| `DOCK2MD_OUTCOME: unexpected_error <ExceptionClass>` | `1` | Unanticipated internal exception (full Python traceback printed) | Treat as a bug; report with command and traceback |
| `DOCK2MD_OUTCOME: reported_failure exit_code=<n>` | `<n>` | Command reported structured failure itself (e.g. `validate-config`, `doctor`, `batch` building 0) | Read printed `Error:` / `[MISSING]` lines |
| `DOCK2MD_OUTCOME: exit_requested exit_code=<n>` | `<n>` (usually `2`) | CLI usage / `argparse` argument error | Check flags with `dock2md <command> --help` |
| `DOCK2MD_OUTCOME: interrupted` | `130` | Interrupted by `SIGINT` / Ctrl-C (`md run` checkpoints are resumable) | Resume with `--resume` where supported |

:::caution[Invocation rule for scripts and AI agents]
Always invoke `dock2md ...` or `python -m dock2md ...`. Never run `python -c "from dock2md.cli import main; main()"` — discarding `main()`'s integer return value turns exit `1` refusals into shell exit `0`.
:::

### Fault Isolation in Library Runs

In multi-compound runs (`batch`, `interactions`, `screen`, `run`), one failing compound does **not** abort the library. Its `status`, `failure_stage`, `exception_type`, and `message` are recorded per row in `interactions.summary.csv`, and aggregate failure tallies are stored in `run_manifest.json`. Pass `--strict` on `run` or `dock` to exit `1` if any compound failed.

---

## 3. Creation-Time Provenance Artifacts

YAML-driven workflows (`run --config`, `md run`, and `interactions --config` when `output.run_manifest:` is set) automatically write three companion files alongside scientific outputs. Standalone CLI commands (`interactions`, `screen`, `fingerprint`) accept `--run-manifest PATH` to opt in.

| Artifact | Audience | What It Contains |
|---|---|---|
| **`run_manifest.json`** | Machines, CI, audits | `schema_version`, `dock2md_version`, `command`, compound- vs. pose-unit `funnel` counts, stage details, SHA-256 input digests (`input_provenance`), and `provenance.dependency_versions` for **only** tools actually invoked in that run |
| **`PROVENANCE.md`** | Researchers, reviewers | Human-readable view generated directly from `run_manifest.json`: Run, Environment, Command, Configuration, MD triage/parameters (if MD), Files generated, and Methods summary |
| **`CITATION.txt`** | Manuscript prep | Plain list of invoked tools, detected versions, and official homepages/citation links (deliberately no bundled BibTeX so third-party citations never go stale) |

```json title="run_manifest.json (key structure)"
{
  "schema_version": 1,
  "dock2md_version": "0.5.1",
  "command": "interactions",
  "funnel": {
    "discovered_compound_count": 3,
    "discovered_pose_count": 9,
    "reconstructed_pose_count": 9,
    "plip_success_pose_count": 9
  },
  "provenance": {
    "python_version": "3.12.x",
    "dependency_versions": {
      "rdkit": "2025.09.5",
      "plip": "3.0.0",
      "openbabel": "3.1.1"
    },
    "command_line": "dock2md interactions --config workflow_existing_docking.yaml"
  }
}
```

Dock2MD also refuses to overwrite another run's `run_manifest.json` (checked via the manifest's `owner` field) unless `--overwrite-manifest` is explicitly passed.

## Next Steps

- Check whether your target system is inside Dock2MD's supported boundary in [Scope & Honest Limits](/concepts/scope-and-limits/).
- Automate refusal parsing in pipelines or LLM agents with [Using Dock2MD With AI Coding Agents](/tutorials/ai-agents-and-automation/).
