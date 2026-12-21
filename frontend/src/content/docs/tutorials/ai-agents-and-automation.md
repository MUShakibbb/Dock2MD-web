---
title: Using Dock2MD Safely With AI Coding Agents
description: Engineering cookbook for LLM coding agents and CI pipelines invoking dock2md via exit codes, validate-config, --execution-dry-run, DOCK2MD_OUTCOME parsing, and SHA-256 manifests.
---

**Goal:** `agent / CI runner → validate-config → dock2md CLI → exit code + DOCK2MD_OUTCOME + SHA-256 manifests`

Raw chemistry tools (`obabel`, `gmx pdb2gmx`, custom RDKit glue) routinely exit `0` on broken receptors or flipped stereoisomers. Dock2MD exposes deterministic CLI exit codes, outcome markers, and JSON provenance so autonomous agents and CI jobs catch refusals mechanically.

**Machine-readable endpoints:** [`/llms.txt`](/llms.txt) (concise map) · [`/llms-full.txt`](/llms-full.txt) (full CLI, decision trees, force-field matrix & contract reference) · [`AI_AGENT_GUIDE.md`](https://github.com/MUShakibbb/Dock2MD/blob/main/AI_AGENT_GUIDE.md) (in-repository GitHub mirror)

---

## Rule 1: Preserve Exit Codes (`dock2md` or `python -m dock2md`)

```bash title="Correct vs. broken invocation"
# CORRECT — returns real integer exit code (0, 1, 2, or 130)
dock2md reconstruct-ligand -d pose.pdbqt -l ref.sdf -o out.sdf
python -m dock2md build -r receptor.pdb -d pose.pdbqt -l ref.sdf --mode md -o out/

# BROKEN — discards main()'s return value, turning exit 1 refusals into exit 0
python -c "from dock2md.cli import main; main()"
```

*(On Windows `win32`, `v0.5.1` reconfigures `stdout`/`stderr` with `errors="replace"` and passes explicit UTF-8 encoding to subprocesses so Unicode symbols such as `Å` or em-dashes never crash legacy `cp1252`/`cp437` consoles.)*

## Rule 2: Preflight Configs & Preview Remote Dispatch First

Validate every YAML in `<1 s`, and preview SSH/Slurm scripts offline before spending compute or queue slots:

```bash title="Preflight config and dry-run remote execution plan"
dock2md validate-config --kind auto workflow.yaml
dock2md run --config workflow.yaml --execution hpc.yaml --execution-dry-run
dock2md md run md_standard.yaml --execution hpc.yaml --execution-dry-run
```

`--execution-dry-run` prints the resolved workspace, transfer filters, exact command, and generated SSH/Slurm script without connecting to any host.

## Rule 3: Parse All 5 `DOCK2MD_OUTCOME:` Categories

Every non-zero exit prints one `DOCK2MD_OUTCOME:` marker to `stderr` (`0` prints none):

```python title="Minimal agent/CI subprocess wrapper"
import re, subprocess, sys

OUTCOME_RE = re.compile(r"^DOCK2MD_OUTCOME:\s*(\S+)(?:\s+(.*))?$")

def run_dock2md(args: list[str]) -> dict:
    proc = subprocess.run([sys.executable, "-m", "dock2md", *args], capture_output=True, text=True)
    outcome, detail = ("ok", "") if proc.returncode == 0 else ("unknown", "")
    for line in proc.stderr.splitlines():
        if m := OUTCOME_RE.match(line.strip()):
            outcome, detail = m.group(1), (m.group(2) or "").strip()
            break
    return {"ok": proc.returncode == 0, "returncode": proc.returncode, "outcome": outcome, "detail": detail}
```

| `outcome` | Exit | Agent Action |
|---|---|---|
| `ok` | `0` | Proceed; verify counts from JSON/CSV artifacts |
| `typed_error` | `1` | Stop and fix input using `Expected:` / `Found:` / `Suggestion:` and `detail`. **Never** bypass with `--no-validate` or `obabel` |
| `reported_failure` | `1` | Structured command failure (`validate-config`, `doctor`, `batch` building 0); inspect `Error:` / `[MISSING]` |
| `exit_requested` | `2` | Fix CLI flag syntax against `dock2md <cmd> --help` |
| `unexpected_error` | `1` | Unhandled bug (traceback printed); abort and surface `stderr` |
| `interrupted` | `130` | Interrupted via `SIGINT`; resume with `--resume` where supported |

## Rule 4: Harden Automated Runs & Audit Machine Artifacts

- **Refuse ambiguous 2D/SMILES stereo:** pass `--undefined-stereo refuse` on `dock2md run` / `dock2md dock` (or `ligand_preparation.undefined_stereo: refuse` in workflow / `chembl.yaml`) to reject unspecified stereocentres or `E/Z` bonds before 3D embedding.
- **Fail fast on batch errors:** pass `--strict` on `dock2md run` / `dock2md dock` so any single failed compound returns exit `1`.
- **Verify counts from disk, never scrollback:** read `run_manifest.json` (`funnel.*`, `provenance.dependency_versions`) and `interactions.summary.csv` (`status`, `failure_stage`, `exception_type`).
- **Audit MD prep before simulation:** inspect `prep/prepared.json` (schema `dd324-v2`) written by `dock2md md prepare` to machine-check `source_inputs` SHA-256 digests, generated `.top`/`.gro` hashes, `dock2md_version`, `gmx_version`, and `command_line`.

:::note[Measured Three-Arm Agent Crossover]
In Dock2MD's `v0.5.0` 36-block, 6-trap three-arm crossover (Claude Sonnet 5.5 and Gemini 4 Carbon; see `docs/PAPER_REPRODUCIBILITY.md`), **`Arm B`** (generic prompt + `dock2md` CLI) matched **`Arm A+`** (explicit-rules prompt + raw tools) on trap refusals (`72/72`) and structured provenance (`8/8`) without pre-enumerated rules or bespoke helper scripts, while **`Arm A`** (generic prompt + raw tools) accumulated silent edits or stalled interactively. Results measure within-harness repeatability rather than cross-vendor generalization; see [Benchmarks & Citation](/reference/benchmarks/).
:::

## Next Steps

- Review all three contract surfaces in [Refusal Contracts & Provenance](/concepts/refusal-contracts/).
- Look up every subcommand in [CLI Commands Reference](/reference/cli-commands/).
