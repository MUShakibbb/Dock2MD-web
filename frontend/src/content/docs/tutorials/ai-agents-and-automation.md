---
title: Using Dock2MD Safely With AI Coding Agents
description: Engineering cookbook for LLM coding agents and CI pipelines invoking dock2md via exit codes, validate-config preflight, DOCK2MD_OUTCOME parsing, and run_manifest.json.
---

When an autonomous coding agent (Claude Code, Gemini, Codex) or CI runner orchestrates raw chemistry tools (`obabel`, `gmx pdb2gmx`, custom RDKit glue), broken receptors and flipped stereoisomers routinely exit with code `0`. Dock2MD exposes deterministic CLI contracts so agents can detect refusals mechanically without fragile free-text heuristics.

## Machine-Readable Agent Endpoints

Point your agent's context loader at:
- **Concise map:** [`/llms.txt`](/llms.txt)
- **Full single-file CLI & contract reference:** [`/llms-full.txt`](/llms-full.txt)

---

## Rule 1: Preserve Exit Codes (`dock2md` or `python -m dock2md`)

```bash title="Correct vs. broken invocation"
# CORRECT — returns real integer exit code (0, 1, 2, or 130)
dock2md reconstruct-ligand -d pose.pdbqt -l ref.sdf -o out.sdf
python -m dock2md build -r receptor.pdb -d pose.pdbqt -l ref.sdf --mode md -o out/

# BROKEN — discards main()'s integer return value, turning exit 1 refusals into exit 0!
python -c "from dock2md.cli import main; main()"
```

## Rule 2: Gate Every YAML With `validate-config` First

Before launching docking, PLIP, or MD compute, run load-time validation:

```bash title="Preflight any workflow, interactions, MD, or MD-batch YAML (<1 s)"
dock2md validate-config --kind auto workflow.yaml
```

On failure (exit `1`), read the `Error:` lines, fix the YAML, and re-run `validate-config` until it prints `OK: ...` with exit `0`.

## Rule 3: Parse All 5 `DOCK2MD_OUTCOME:` Categories in Python

Never regex-guess over arbitrary tool prose. Every non-zero `dock2md` exit prints one `DOCK2MD_OUTCOME:` marker to stderr (`0` prints none):

```python title="Minimal agent/CI subprocess wrapper"
import re, subprocess, sys

OUTCOME_RE = re.compile(r"^DOCK2MD_OUTCOME:\s*(\S+)(?:\s+(.*))?$")

def run_dock2md(args: list[str]) -> dict:
    proc = subprocess.run(
        [sys.executable, "-m", "dock2md", *args],
        capture_output=True, text=True,
    )
    outcome, detail = ("ok", "") if proc.returncode == 0 else ("unknown", "")
    for line in proc.stderr.splitlines():
        if m := OUTCOME_RE.match(line.strip()):
            outcome, detail = m.group(1), (m.group(2) or "").strip()
            break
    return {
        "ok": proc.returncode == 0,
        "returncode": proc.returncode,
        "outcome": outcome,      # typed_error | unexpected_error | reported_failure | exit_requested | interrupted
        "detail": detail,        # e.g. "ChiralInversionError" or "exit_code=2"
        "stdout": proc.stdout,
        "stderr": proc.stderr,
    }
```

### How an Agent Should Branch on `outcome`

| `outcome` | Exit Code | Agent Action |
|---|---|---|
| `ok` | `0` | Proceed; verify counts from `run_manifest.json` / output CSVs |
| `typed_error` | `1` | **Stop and report or fix input** using `Expected:` / `Found:` / `Suggestion:` and `detail` (`ChiralInversionError`, `StericClashError`, etc.). **Never** route around a refusal with `--no-validate` or `obabel` fallback |
| `reported_failure` | `1` | Command reported structured failure (`validate-config`, `doctor`, `batch` building 0); inspect `Error:` / `[MISSING]` lines |
| `exit_requested` | `2` | Fix CLI flag syntax against `dock2md <cmd> --help` |
| `unexpected_error` | `1` | Genuine unhandled bug (traceback printed); abort and surface stderr to human |
| `interrupted` | `130` | Interrupted via `SIGINT`; resume with `--resume` where supported |

## Rule 4: Verify Counts From `run_manifest.json` & Use `--strict`

Do not trust terminal scrollback for completion counts:
- Read `run_manifest.json` (`funnel.*_compound_count`, `funnel.*_pose_count`, `provenance.dependency_versions`) and `interactions.summary.csv` (`status`, `failure_stage`, `exception_type`) for ground truth.
- On `dock2md run` and `dock2md dock`, pass `--strict` in CI/agent jobs so any single failed compound exits `1` instead of logging a warning and returning `0`.

:::note[Measured Cross-Model Agent Result]
In Dock2MD's `v0.5.0` 36-block, 6-trap crossover (Claude Sonnet 5.5 and Gemini 4 Carbon), giving agents the `dock2md` CLI with a generic prompt matched an oracle explicit-rules prompt on trap refusals (`72/72`) and structured provenance (`8/8`). Full details live in [Benchmarks & Citation](/reference/benchmarks/).
:::

## Next Steps

- Review all three contract surfaces in [Refusal Contracts & Provenance](/concepts/refusal-contracts/).
- Look up every CLI subcommand in [CLI Commands Reference](/reference/cli-commands/).
