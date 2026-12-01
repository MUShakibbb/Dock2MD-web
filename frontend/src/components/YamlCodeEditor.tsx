import React, { useMemo, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface Props {
  value: string;
  onChange: (next: string) => void;
  filename?: string;
  heightPx?: number;
  language?: 'yaml' | 'csv';
}

const ENUM_VALUES = new Set([
  'weighted_rank_sum',
  'rank_sum',
  'lexicographic',
  'single',
  'vina',
  'smina',
  'gnina',
  'autodock4',
  'rdock',
  'glide',
  'gold',
  'generic',
  'cnnscore',
  'cnnaffinity',
  'minimizedaffinity',
  'filter',
  'penalize',
  'compound',
  'pose',
  'auto',
  'pubchem',
  'hydrogen_bond',
  'hydrophobic',
  'pi_stacking',
  'pi_cation',
  'salt_bridge',
  'halogen_bond',
  'water_bridge',
  'metal_complex',
  'docking_score',
  'docking_score_per_heavy_atom',
  'cnn_score',
  'cnn_affinity',
  'minimized_affinity',
]);

const RESIDUE_RE = /^[A-Za-z0-9]:[A-Za-z]{3}-?\d+[A-Za-z]?$/;
const NUMBER_OR_POSE_RE = /^-?\d+(?:\.\d+)?$|^\d+\s*-\s*\d+(?:\s*,\s*\d+(?:\s*-\s*\d+)?)*$|^\d+(?:\s*,\s*\d+)+$/;

function renderValueToken(raw: string, keyPrefix: string): React.ReactNode {
  const lead = raw.match(/^\s*/)?.[0] ?? '';
  const trail = raw.match(/\s*$/)?.[0] ?? '';
  const trimmed = raw.trim();
  if (!trimmed) return raw;

  if (trimmed.includes('***')) {
    return (
      <>
        {lead}
        <span style={{ color: 'var(--code-bool-f)', backgroundColor: 'var(--code-bool-f-bg)', borderRadius: '2px' }}>
          {trimmed}
        </span>
        {trail}
      </>
    );
  }
  if (trimmed === 'true') {
    return (
      <>
        {lead}
        <span style={{ color: 'var(--code-bool-t)', backgroundColor: 'var(--code-bool-t-bg)', borderRadius: '2px' }}>
          {trimmed}
        </span>
        {trail}
      </>
    );
  }
  if (trimmed === 'false') {
    return (
      <>
        {lead}
        <span style={{ color: 'var(--code-bool-f)', backgroundColor: 'var(--code-bool-f-bg)', borderRadius: '2px' }}>
          {trimmed}
        </span>
        {trail}
      </>
    );
  }
  if (trimmed === 'null' || trimmed === '~') {
    return (
      <>
        {lead}
        <span style={{ color: 'var(--code-muted)', fontStyle: 'italic' }}>{trimmed}</span>
        {trail}
      </>
    );
  }
  if (trimmed === '{}' || trimmed === '[]') {
    return (
      <>
        {lead}
        <span style={{ color: 'var(--code-muted)' }}>{trimmed}</span>
        {trail}
      </>
    );
  }
  if (RESIDUE_RE.test(trimmed)) {
    return (
      <>
        {lead}
        <span style={{ color: 'var(--code-res)', backgroundColor: 'var(--code-res-bg)', borderRadius: '2px' }}>
          {trimmed}
        </span>
        {trail}
      </>
    );
  }
  if (NUMBER_OR_POSE_RE.test(trimmed)) {
    return (
      <>
        {lead}
        <span style={{ color: 'var(--code-num)', backgroundColor: 'var(--code-num-bg)', borderRadius: '2px' }}>
          {trimmed}
        </span>
        {trail}
      </>
    );
  }
  if (ENUM_VALUES.has(trimmed.toLowerCase())) {
    return (
      <>
        {lead}
        <span style={{ color: 'var(--code-opt)', backgroundColor: 'var(--code-opt-bg)', borderRadius: '2px' }}>
          {trimmed}
        </span>
        {trail}
      </>
    );
  }
  return (
    <React.Fragment key={keyPrefix}>
      {lead}
      <span style={{ color: 'var(--code-str)' }}>{trimmed}</span>
      {trail}
    </React.Fragment>
  );
}

function splitInlineComment(rest: string): [string, string] {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < rest.length; i++) {
    const ch = rest[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === '#' && !inSingle && !inDouble && (i === 0 || /\s/.test(rest[i - 1]))) {
      return [rest.slice(0, i), rest.slice(i)];
    }
  }
  return [rest, ''];
}

function highlightYamlLine(line: string, lineIdx: number): React.ReactNode {
  if (!line) return '\n';
  if (/^\s*#/.test(line)) {
    return <span style={{ color: 'var(--code-muted)', fontStyle: 'italic' }}>{line}</span>;
  }

  const kv = line.match(/^(\s*)(-\s+)?([A-Za-z0-9_.-]+)(\s*:)(.*)$/);
  if (kv) {
    const [, indent, dash = '', key, colon, rest] = kv;
    const [valPart, commentPart] = splitInlineComment(rest);
    return (
      <>
        {indent}
        {dash && <span style={{ color: 'var(--code-bool-f)' }}>{dash}</span>}
        <span style={{ color: 'var(--code-key)' }}>{key}</span>
        <span style={{ color: 'var(--code-muted)' }}>{colon}</span>
        {valPart ? renderValueToken(valPart, `v-${lineIdx}`) : null}
        {commentPart ? <span style={{ color: 'var(--code-muted)', fontStyle: 'italic' }}>{commentPart}</span> : null}
      </>
    );
  }

  const listItem = line.match(/^(\s*)(-\s+)(.*)$/);
  if (listItem) {
    const [, indent, dash, rest] = listItem;
    const [valPart, commentPart] = splitInlineComment(rest);
    return (
      <>
        {indent}
        <span style={{ color: 'var(--code-bool-f)' }}>{dash}</span>
        {renderValueToken(valPart, `l-${lineIdx}`)}
        {commentPart ? <span style={{ color: 'var(--code-muted)', fontStyle: 'italic' }}>{commentPart}</span> : null}
      </>
    );
  }

  return <span style={{ color: 'var(--code-ink)' }}>{line}</span>;
}

function highlightCsvLine(line: string, lineIdx: number): React.ReactNode {
  if (!line) return '\n';
  if (lineIdx === 0) {
    return <span style={{ color: 'var(--code-key)' }}>{line}</span>;
  }
  if (/^\s*#/.test(line)) {
    return <span style={{ color: 'var(--code-muted)', fontStyle: 'italic' }}>{line}</span>;
  }
  const parts = line.split(',');
  const colColors = [
    'var(--code-key)',
    'var(--code-res)',
    'var(--code-opt)',
    'var(--code-num)',
    'var(--code-num)',
    'var(--code-muted)',
  ];
  const colBgs = ['', 'var(--code-res-bg)', 'var(--code-opt-bg)', 'var(--code-num-bg)', 'var(--code-num-bg)', ''];
  return (
    <>
      {parts.map((part, idx) => (
        <React.Fragment key={idx}>
          {idx > 0 && <span style={{ color: 'var(--code-muted)' }}>,</span>}
          <span
            style={{
              color: colColors[idx] || 'var(--code-ink)',
              backgroundColor: part.trim() && colBgs[idx] ? colBgs[idx] : undefined,
              borderRadius: '2px',
            }}
          >
            {part}
          </span>
        </React.Fragment>
      ))}
    </>
  );
}

interface QuickChip {
  lineIdx: number;
  label: string;
  current: string;
  nextValue: string;
  tone: 'green' | 'red' | 'blue' | 'amber';
}

const POSE_CYCLE = ['1', '1-3', '1-5', '1-10', '1-25', '1-50', '1-100'];
const ENGINE_CYCLE = ['vina', 'smina', 'gnina', 'autodock4', 'rdock', 'glide', 'gold'];

function extractQuickChips(yamlText: string): QuickChip[] {
  const lines = yamlText.split('\n');
  const chips: QuickChip[] = [];
  const stack: { indent: number; key: string }[] = [];

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.trim() || /^\s*#/.test(raw)) continue;
    const m = raw.match(/^(\s*)([A-Za-z0-9_.-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const indent = m[1].length;
    const key = m[2];
    const [valOnly] = splitInlineComment(m[3]);
    const val = valOnly.trim();

    while (stack.length && stack[stack.length - 1].indent >= indent) {
      stack.pop();
    }
    const parent = stack.length ? stack[stack.length - 1].key : '';
    if (!val) {
      stack.push({ indent, key });
      continue;
    }

    if (key === 'pose' && indent === 0) {
      const idx = POSE_CYCLE.indexOf(val);
      chips.push({
        lineIdx: i,
        label: 'pose',
        current: val,
        nextValue: POSE_CYCLE[(idx + 1) % POSE_CYCLE.length],
        tone: 'blue',
      });
    } else if (key === 'engine' && indent === 0) {
      const idx = ENGINE_CYCLE.indexOf(val);
      chips.push({
        lineIdx: i,
        label: 'engine',
        current: val,
        nextValue: ENGINE_CYCLE[(idx + 1) % ENGINE_CYCLE.length],
        tone: 'amber',
      });
    } else if (key === 'mode' && parent === 'binding_requirements' && (val === 'filter' || val === 'penalize')) {
      chips.push({
        lineIdx: i,
        label: 'req.mode',
        current: val,
        nextValue: val === 'filter' ? 'penalize' : 'filter',
        tone: 'amber',
      });
    } else if (
      (key === 'enabled' &&
        ['ranking', 'selection', 'binding_requirements', 'complex_requirements', 'geometry'].includes(parent)) ||
      key === 'include_hetatm'
    ) {
      if (val === 'true' || val === 'false') {
        const prefix =
          parent === 'geometry' && stack.length >= 2 ? `${stack[stack.length - 2].key}.geom` : parent || key;
        const lbl = key === 'include_hetatm' ? 'hetatm' : prefix.replace('_coverage', '').replace('_requirements', '_req');
        chips.push({
          lineIdx: i,
          label: lbl,
          current: val,
          nextValue: val === 'true' ? 'false' : 'true',
          tone: val === 'true' ? 'green' : 'red',
        });
      }
    }
  }
  return chips.slice(0, 7);
}

export default function YamlCodeEditor({
  value,
  onChange,
  filename = 'workflow_existing_docking.yaml',
  heightPx = 410,
  language = 'yaml',
}: Props) {
  const preRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [copied, setCopied] = useState(false);
  const [flashLine, setFlashLine] = useState<number | null>(null);

  const lines = useMemo(() => value.split('\n'), [value]);
  const quickChips = useMemo(() => (language === 'yaml' ? extractQuickChips(value) : []), [value, language]);

  const handleScroll = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  };

  const handleCopy = () => {
    void navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const applyChip = (chip: QuickChip) => {
    const arr = value.split('\n');
    const target = arr[chip.lineIdx];
    if (target === undefined) return;
    const m = target.match(/^(\s*[A-Za-z0-9_.-]+\s*:\s*)([^#\n]*)(#.*)?$/);
    if (!m) return;
    const [, prefix, , comment = ''] = m;
    const sep = comment ? '  ' : '';
    arr[chip.lineIdx] = `${prefix}${chip.nextValue}${sep}${comment}`;
    onChange(arr.join('\n'));
    setFlashLine(chip.lineIdx);
    setTimeout(() => setFlashLine((prev) => (prev === chip.lineIdx ? null : prev)), 900);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const ta = e.currentTarget;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const next = `${value.slice(0, start)}  ${value.slice(end)}`;
      onChange(next);
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + 2;
      });
    }
  };

  const chipStyle = (tone: QuickChip['tone']): React.CSSProperties => {
    if (tone === 'green') return { color: 'var(--code-bool-t)', backgroundColor: 'var(--code-bool-t-bg)', borderColor: 'var(--code-border)' };
    if (tone === 'red') return { color: 'var(--code-bool-f)', backgroundColor: 'var(--code-bool-f-bg)', borderColor: 'var(--code-border)' };
    if (tone === 'blue') return { color: 'var(--code-num)', backgroundColor: 'var(--code-num-bg)', borderColor: 'var(--code-border)' };
    return { color: 'var(--code-opt)', backgroundColor: 'var(--code-opt-bg)', borderColor: 'var(--code-border)' };
  };

  return (
    <div
      className="overflow-hidden rounded-[4px] border"
      style={{ backgroundColor: 'var(--code-bg)', borderColor: 'var(--code-border)', color: 'var(--code-ink)' }}
    >
      {/* File header bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-xs"
        style={{ backgroundColor: 'var(--code-gutter)', borderColor: 'var(--code-border)', color: 'var(--code-ink)' }}
      >
        <div className="d2m-mono flex items-center gap-2">
          <span className="font-semibold">{filename}</span>
          <span style={{ color: 'var(--code-muted)' }}>· {lines.length} lines</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="d2m-btn-secondary inline-flex items-center gap-1 px-2 py-0.5 text-xs"
        >
          {copied ? <Check className="h-3 w-3" style={{ color: 'var(--ok)' }} /> : <Copy className="h-3 w-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      {/* Interactive quick-toggle strip */}
      {quickChips.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-1.5 border-b px-3 py-1.5 text-xs"
          style={{ backgroundColor: 'var(--code-bg)', borderColor: 'var(--code-border)' }}
        >
          <span className="text-[11px] font-medium" style={{ color: 'var(--code-muted)' }}>
            Toggle:
          </span>
          {quickChips.map((chip) => (
            <button
              key={`${chip.lineIdx}-${chip.label}`}
              type="button"
              onClick={() => applyChip(chip)}
              title={`Click to switch ${chip.label} from "${chip.current}" to "${chip.nextValue}"`}
              className="d2m-mono rounded-[2px] border px-2 py-0.5 text-[11px] font-medium transition hover:opacity-85"
              style={chipStyle(chip.tone)}
            >
              <span style={{ opacity: 0.78 }}>{chip.label}:</span> {chip.current}
            </button>
          ))}
        </div>
      )}

      {/* Synchronized gutter + syntax overlay + editable textarea */}
      <div className="relative flex" style={{ height: `${heightPx}px`, backgroundColor: 'var(--code-bg)' }}>
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="d2m-gh-editor-layer shrink-0 select-none overflow-hidden border-r py-3 pr-2.5 pl-2 text-right"
          style={{
            width: '40px',
            backgroundColor: 'var(--code-gutter)',
            borderColor: 'var(--code-border)',
            color: 'var(--code-muted)',
          }}
        >
          {lines.map((_, idx) => (
            <div
              key={idx}
              style={{
                margin: 0,
                height: '20px',
                lineHeight: '20px',
                backgroundColor: flashLine === idx ? 'var(--code-flash)' : undefined,
                color: flashLine === idx ? 'var(--code-ink)' : 'var(--code-muted)',
              }}
            >
              {idx + 1}
            </div>
          ))}
        </div>

        <div className="relative flex-1 overflow-hidden" style={{ backgroundColor: 'var(--code-bg)' }}>
          <pre
            ref={preRef}
            aria-hidden="true"
            className="d2m-gh-editor-layer pointer-events-none absolute inset-0 m-0 overflow-hidden px-3.5 py-3"
            style={{ backgroundColor: 'var(--code-bg)', color: 'var(--code-ink)' }}
          >
            {lines.map((line, idx) => (
              <div
                key={idx}
                style={{
                  margin: 0,
                  height: '20px',
                  lineHeight: '20px',
                  backgroundColor: flashLine === idx ? 'var(--code-flash)' : undefined,
                }}
              >
                {language === 'csv' ? highlightCsvLine(line, idx) : highlightYamlLine(line, idx)}
              </div>
            ))}
          </pre>

          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onScroll={handleScroll}
            onKeyDown={handleKeyDown}
            wrap="off"
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            className="d2m-gh-editor-layer d2m-gh-textarea d2m-code-scroll absolute inset-0 m-0 h-full w-full overflow-auto px-3.5 py-3"
          />
        </div>
      </div>

      {/* Color legend footer */}
      {language === 'yaml' && (
        <div
          className="d2m-mono flex flex-wrap items-center gap-x-3 gap-y-1 border-t px-3 py-1.5 text-[11px]"
          style={{ backgroundColor: 'var(--code-gutter)', borderColor: 'var(--code-border)', color: 'var(--code-muted)' }}
        >
          <span>
            <span style={{ color: 'var(--code-key)' }}>key:</span> field
          </span>
          <span>
            <span style={{ color: 'var(--code-bool-t)', backgroundColor: 'var(--code-bool-t-bg)' }}>true</span>/
            <span style={{ color: 'var(--code-bool-f)', backgroundColor: 'var(--code-bool-f-bg)' }}>false</span> toggle
          </span>
          <span>
            <span style={{ color: 'var(--code-num)', backgroundColor: 'var(--code-num-bg)' }}>1-3 / 0.50</span> numeric
          </span>
          <span>
            <span style={{ color: 'var(--code-res)', backgroundColor: 'var(--code-res-bg)' }}>A:PHE295</span> residue
          </span>
          <span>
            <span style={{ color: 'var(--code-opt)', backgroundColor: 'var(--code-opt-bg)' }}>vina / filter</span> option
          </span>
        </div>
      )}
    </div>
  );
}
