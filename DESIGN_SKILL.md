---
name: scientific-web-design
description: Design rules, tokens, and layout patterns for computational-science tool sites built on Astro 5 + Starlight + Tailwind CSS v4 + React islands + 3Dmol.js. Use when restyling landing pages, docs, or interactive workbenches so they read as publication-grade scientific software, not SaaS/AI-template output.
---

# Scientific & Technical Web Design

Principle: **the page is a lab notebook that happens to run.** Evidence (numbers, output, structures) is the visual hero; chrome recedes. Color, weight, and size must each *mean* something.

## 1. Anti-Slop Rules (Hard Bans)
- No gradient text, no gradient hero backgrounds, no glow/blur/glassmorphism (`backdrop-blur`, translucent cards with shadow).
- No teal/emerald-on-slate card soup. One accent, used only for: primary action, links, focus ring, selected row.
- No tinted pill (`bg-x-500/10 + border + text-x-900`) as the default container. Use hairline rules and plain text; reserve tinted fills for *scientific outcomes* (pass/refused/warn).
- No icon beside every heading/button. Icons only where they carry unique meaning (copy, download, camera, status dot). Zero icons in section headings. No emoji. No Sparkles.
- No grid of N identical cards. Max one 3-up row per page; prefer a ruled list or asymmetric 2:1 spread.
- No `rounded-xl` default. Radii: `2px` (inputs, buttons, chips), `4px` (panels), `0` (tables, rules). Nothing above `6px` except status dots.
- No shadows except one popover shadow. Elevation = surface tone step + 1px hairline.
- No text below `12px` (UI) / `11px` (mono axis labels only). No all-caps beyond `11px` eyebrow labels with `+0.08em` tracking.
- Copy: titles ≤6 words, verbs not slogans, no "Real X, Real Y, Real Z" triplets. Numbers before adjectives.

## 2. Typography
Fonts (`display=swap` via self-hosted `@fontsource` or Google Fonts `<link>` in Starlight `head`):
- Display / H1–H3: **Newsreader** (variable optical size) — editorial serif, weight 500, tracking `-0.015em`.
- Body / UI: **IBM Plex Sans** 400 / 500 / 600.
- Data / code / numerics: **IBM Plex Mono** 400 / 500, always `font-variant-numeric: tabular-nums slashed-zero`.
- Scale (rem on 16px): caption `0.75` · ui `0.8125` · small `0.875` · body `1.0625 / 1.65` · h3 `1.25 / 1.35` · h2 `1.75 / 1.2` · h1 `2.5 / 1.1` · hero `clamp(2.5rem, 1.5rem + 3.6vw, 4rem) / 1.04`.
- Measure: prose `max-width: 65ch`; tables and workbench full width. Vertical rhythm on 4px grid; h2 gets `border-top: 1px solid var(--rule)` + `1rem` padding-top instead of decoration.
- Numbers: right-align numeric columns, fixed decimals per column, units in the header (`kcal/mol`, `Å`, `s`), never in cells.

## 3. Color Tokens (Ink on Lab Paper + Deep Lab Slate)
```css
:root, :root[data-theme='dark'] {
  --paper: #0E1218;
  --surface: #141A22;
  --raised: #1A212B;
  --rule: #262E39;
  --rule-strong: #3A4553;
  --ink: #E6E9EE;
  --ink-2: #A3ADBB;
  --ink-3: #7A8696;
  --accent: #8FA2FF;
  --accent-ink: #0E1218;
  --accent-wash: #1B2140;
  --ok: #5CC38D;
  --refused: #FF7B72;
  --warn: #E3B341;
}
:root[data-theme='light'] {
  --paper: #FBFAF7;
  --surface: #FFFFFF;
  --raised: #F3F1EA;
  --rule: #DDD9CE;
  --rule-strong: #B9B4A5;
  --ink: #14181F;
  --ink-2: #4A5260;
  --ink-3: #6B7380;
  --accent: #2A3BCB;
  --accent-ink: #FFFFFF;
  --accent-wash: #E8EAFB;
  --ok: #1E7B4F;
  --refused: #B3261E;
  --warn: #8A5A00;
}
/* Interaction colours live ONLY in 3D viewer, legend, and interaction chips. */
:root {
  --ix-hbond: #2F6FDE;
  --ix-hydrophobic: #8A8F98;
  --ix-pistack: #2E8B57;
  --ix-pication: #8250DF;
  --ix-salt: #C58B00;
  --ix-halogen: #00A3A3;
  --ix-water: #6CB6E8;
  --ix-metal: #C84B31;
}
```
- Hairline architecture: `1px solid var(--rule)` between regions; `--rule-strong` for table header bottom and dividers; `2px solid var(--accent)` for active tab/row markers.
- Outcomes (`--ok`, `--refused`, `--warn`) appear **only** on real scientific outcomes (gate pass, typed refusal, eligibility, CLI warnings) as dot + text weight 600, never as noisy filled banners.

## 4. Landing Page Architecture (`index.mdx`)
Drop Starlight's stock `hero:` frontmatter and `CardGrid`/`Card icon=` symmetry. Compose the page in `not-content` custom Astro components:
1. **Asymmetric 7/5 Editorial Hero**: eyebrow (`Dock2MD v0.5.1 · MIT · Zenodo`), Newsreader serif H1 (≤10 words), one crisp 65ch lede, ONE solid accent primary button + one underlined text link. Right column = **Verifiable Contract Terminal** (real verbatim CLI output toggling Accepted vs Refused `ChiralInversionError`).
2. **5-Segment Horizontal Ruled Pipeline Strip**: Acquire · Dock · Reconstruct · Analyse · Simulate, 1px rules, mono command under each, live-browser-supported stages underlined in accent. Zero cards, zero icons.
3. **Publication Booktabs Benchmark Table**: top `2px solid var(--ink)` rule, `1px` header rule, bottom `2px` rule; right-aligned tabular-nums; bold result column only; formal caption (`Table 1. ...`) underneath.
4. **Three Contract Surfaces**: 2:1 asymmetric ruled list with large serif numerals `1`, `2`, `3` — never a 2×2 CardGrid.
5. **Workbench Launch Rows**: 3 single ruled rows (`name`, one-line purpose, `input → output` in mono, arrow link) — never identical tiles.

## 5. Interactive Workbench (`ExistingDockingPlayground`, `BuildPlayground`, `ReconstructPlayground`)
- **Calm 28px Status Line**: replace full-width tinted `BackendStatusBar` banner with a quiet 28px hairline status strip (`● Backend ready · Dock2MD 0.5.1 · PLIP 3.0.0 · 150 poses · 25 MB`).
- **Ordered Stage Rail + Results Workspace**: left rail with ruled numbered sections (`1 Inputs`, `2 Configure`, `3 Run` sticky action bar) + GUI-first `GUI Config | View / Edit YAML` segmented control; right workspace with 3Dmol.js viewport + dynamic results tables.
- **Readable Scientific Tables**: 12.5px, 32px rows, sticky hairline header (no grey pill box), `.num` right-aligned fixed decimals, dot+word status (`● Pass` / `● Filtered`), selected row `2px inset-left` accent bar + `--accent-wash`.
- **Interactive YAML Editor**: GitHub-style clean white `#ffffff` code surface in light mode with colorful changeable tokens (emerald/red booleans, cobalt numbers/poses, purple residues, amber options) and dark GitHub tokens in dark mode, zero Sparkles decoration.
- **3Dmol.js Viewer Chrome**: single 32px hairline toolbar, text toggles (`Explicit H`, `Labels`, `Surface`), icon-only camera/reset, `--paper` / `#0B0F14` canvas matching site palette, crisp opaque legend.

## 6. Documentation Reading Experience
- `46rem` prose column + sticky right TOC; `h2` gets `border-top: 1px solid var(--rule)` + `1rem` top padding.
- Callouts: left `3px` rule in outcome color, clean surface, 11px tracked label (`NOTE`, `REFUSAL`, `LIMIT`).
- Parameter tables: `Key | Type | Default | Meaning` with mono 600 keys and `tabular-nums`.
- Terminal blocks show exact commands AND real expected output / `DOCK2MD_OUTCOME:` lines.
