---
title: Refusal Contracts & SHA-256 Provenance
description: Practical guide to Dock2MD's three contract surfaces, machine-readable DOCK2MD_OUTCOME markers, resume integrity, and creation-time provenance files.
---

In Dock2MD, an anticipated configuration, chemistry, or structural defect is a **typed refusal**—never a silent exit `0` and never a raw crash. Every refusal states what was expected, what was found, and how to resolve it, while creation-time provenance files record the exact inputs and tools invoked.

## 1. Three Contract Surfaces

```text title="Where Dock2MD stops before bad state propagates"
  YAML / CLI flags ──▶ [Surface 1 · Config]      unknown keys, placeholders, bad profiles
         │
         ▼
  Pose + Reference ──▶ [Surface 2 · Chemistry]   stereo inversion, bad H, covalent contact
         │
         ▼
  Receptor + MD    ──▶ [Surface 3 · Integrity]   chain gaps, steric clash, metals, PLIP pin
```

| Surface | Commands | Core Checks | Key Exceptions |
|---|---|---|---|
| **1 · Load-Time Config** | `validate-config`, `run`, `dock`, `interactions --config`, `md run`, `md batch`, `chembl` | Unknown YAML keys, unedited placeholders, engine/metric mismatches, out-of-range MD settings, bad execution profiles | `WorkflowConfigError`, `AnalysisWorkflowConfigError`, `MDWorkflowConfigError`, `BatchConfigError`, `ChemblConfigError` |
| **2 · Pose & Reference Chemistry** | `reconstruct-ligand`, `build --mode md`, `batch --mode md`, `prepare-complex`, `dock`/`run` | Bondless/multi-fragment reference, graph mismatch, `R/S` or `E/Z` inversion, planar/twisted ambiguity, misplaced H, unrecorded covalent contact (`< 1.15 × Σr_cov`), `--undefined-stereo refuse` | `ChiralInversionError`, `StereochemicalAmbiguityError`, `CoordinateTransferError`, `LigandAdmissibilityError`, `LigandPreparationError` |
| **3 · Pre-MD Receptor & System Integrity** | `md prepare`, `md run`, `prepare-complex`, PLIP workflows | Backbone chain gaps (`> 0.2 nm`), severe steric clashes (`< 0.75 × Σr_vdW`), unmodeled or unsupported metals, unsupported receptor residues, strippable heteroatoms (`policy: refuse`), `plip != 3.0.0` | `PreparationError`, `StericClashError`, `MetalCoordinationError`, `UnsupportedMetalError`, `UnsupportedResidueError`, `UnsupportedHeteroatomError`, `PLIPContractViolation` |

<details>
<summary>Complete verified exception taxonomy across all three surfaces</summary>

| Surface | Full Exception Set |
|---|---|
| **Surface 1 · Config** | `WorkflowConfigError`, `AnalysisWorkflowConfigError`, `InteractionsConfigError`, `MDWorkflowConfigError`, `BatchConfigError`, `ChemblConfigError`, `ExecutionProfileError`, `TemplatePlaceholderError`, `BuildConfigError` |
| **Surface 2 · Chemistry** | `ChiralInversionError`, `StereochemicalAmbiguityError`, `CoordinateTransferError`, `MissingHeavyAtomError`, `AtomMismatchError`, `LigandDetectionError`, `LigandAdmissibilityError`, `LigandPreparationError` |
| **Surface 3 · Integrity** | `PreparationError` (including backbone chain gaps `> 0.2 nm`), `StericClashError`, `MetalCoordinationError`, `UnsupportedMetalError`, `UnsupportedResidueError`, `UnsupportedHeteroatomError`, `ExecutionPolicyError`, `PLIPContractViolation` |

</details>

## 2. Reading a Refusal & `DOCK2MD_OUTCOME:`

Every anticipated failure prints a clean diagnostic block to `stderr` (no traceback) ending with one machine-readable `DOCK2MD_OUTCOME:` marker:

```text title="Example stderr on stereochemical refusal (exit code 1)"
ERROR: Dock2MD failed: The pose's coordinates invert 1 stereo element(s) the reference chemistry declares: C6.
Expected:   pose geometry matching every declared stereocentre and E/Z bond
Found:      1 inverted declared stereo element(s)
Suggestion: Check that the reference chemistry and the pose are the same stereoisomer.
DOCK2MD_OUTCOME: typed_error ChiralInversionError
```

Successful runs (exit `0`) emit **no** `DOCK2MD_OUTCOME:` line. Every non-zero exit emits exactly one:

| `stderr` Marker | Exit Code | Meaning |
|---|---|---|
| `DOCK2MD_OUTCOME: typed_error <Class>` | `1` | Anticipated refusal, input fault, or external-tool failure (no traceback) |
| `DOCK2MD_OUTCOME: unexpected_error <Class>` | `1` | Unanticipated internal bug (full Python traceback printed) |
| `DOCK2MD_OUTCOME: reported_failure exit_code=<n>` | `<n>` | Command reported structured failures directly (e.g. `validate-config`, `doctor`, `batch` building 0) |
| `DOCK2MD_OUTCOME: exit_requested exit_code=<n>` | `<n>` (usually `2`) | CLI argument or parser error |
| `DOCK2MD_OUTCOME: interrupted` | `130` | Clean `SIGINT` / Ctrl-C interruption (`run` / `dock`) |

In multi-compound runs (`batch`, `interactions`, `screen`, `run`), failing compounds are isolated per row in `interactions.summary.csv` and tallied in `run_manifest.json`; pass `--strict` on `run` or `dock` to exit `1` if any compound fails.

:::caution[Invocation rule for scripts and AI agents]
Always invoke `dock2md ...` or `python -m dock2md ...`. Never call `python -c "from dock2md.cli import main; main()"`—discarding `main()`'s integer return code turns exit `1` refusals into shell exit `0`.
:::

## 3. Creation-Time Provenance & Resume Contracts

Workflow commands emit checksummed provenance automatically rather than reconstructing it post hoc.

| Command | Artifact(s) Written | What Is Recorded |
|---|---|---|
| `run`, `dock`, `md run` *(opt-in `--run-manifest` on `interactions`, `screen`, `fingerprint`)* | `run_manifest.json`, `PROVENANCE.md`, `CITATION.txt` | Funnel counts, resolved config, `input_provenance.user_inputs` raw SHA-256 digests, and `provenance.dependency_versions` for **only** tools actually invoked; `PROVENANCE.md` and `CITATION.txt` are rendered directly from the manifest (plain tool/version/homepage links, no bundled BibTeX) |
| `md prepare` | `prep/prepared.json` (`schema: "dd324-v2"`) | `dock2md_version`, `python_version`, `gmx_version`, structured `ligand_parameterization` versions (keeping `ACPYPE` and `AmberTools` distinct), `source_inputs`/`inputs`/`files` SHA-256 digests, and `command_line`; `md prepare` intentionally writes no `run_manifest.json` |

<details>
<summary>Interruption, overwrite & checkpoint-resume guarantees</summary>

- **Truncated-tail checkpoint refusal:** Resume checks every checkpoint CSV and JSONL file before opening for append and refuses with `WriterError` if the last byte is not `\n` or the final row is malformed—never silently repairing user output files in place.
- **Cross-mode resume refusal:** `dock` (status `docked`) and `run` (status `ok` / `zero_interactions`) refuse to resume each other's checkpoints (`WriterError`), preventing mixed docked-only and analysed rows under one manifest.
- **Clean `--overwrite` reset & manifest ownership:** A fresh `--overwrite` run removes the replaced run's `run_manifest.json`, `PROVENANCE.md`, `CITATION.txt`, `final_ranking.csv`, and `ranking_state.jsonl` before writing new state so a subsequent interruption remains cleanly resumable. A foreign manifest (different `owner`) is never overwritten unless `--overwrite-manifest` is explicitly passed.
- **`SIGINT` behavior (`run`/`dock` vs. `md run`):** On Ctrl-C, `run` and `dock` exit `130` (`DOCK2MD_OUTCOME: interrupted`) leaving a resumable checkpoint; `md run` forwards the signal to `mdrun`, records the interrupted stage, and raises `SimulationInterrupted` (`DOCK2MD_OUTCOME: typed_error SimulationInterrupted`, exit `1`) so `md run --resume` continues from the GROMACS checkpoint (`-cpi`).

</details>

## Next Steps

- Check whether your target and OS sit inside Dock2MD's verified envelope in [Scope & Honest Limits](/concepts/scope-and-limits/).
- Automate refusal handling in pipelines and coding agents in [Using Dock2MD With AI Coding Agents](/tutorials/ai-agents-and-automation/).
