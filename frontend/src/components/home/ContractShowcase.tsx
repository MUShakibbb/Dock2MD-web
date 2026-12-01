import React, { useState } from 'react';

export default function ContractShowcase() {
  const [tab, setTab] = useState<'refused' | 'accepted'>('refused');

  return (
    <div
      className="d2m-panel overflow-hidden"
      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule-strong)' }}
    >
      {/* Header bar with Accepted / Refused segmented switch */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2"
        style={{ backgroundColor: 'var(--raised)', borderColor: 'var(--rule)' }}
      >
        <span className="d2m-mono text-xs font-medium" style={{ color: 'var(--ink-2)' }}>
          Real CLI output · AChE (4EY7)
        </span>
        <div
          className="inline-flex overflow-hidden rounded-[2px] border text-xs"
          style={{ borderColor: 'var(--rule-strong)' }}
        >
          <button
            type="button"
            onClick={() => setTab('refused')}
            className="px-2.5 py-1 font-medium transition"
            style={
              tab === 'refused'
                ? { backgroundColor: 'var(--refused)', color: '#ffffff' }
                : { backgroundColor: 'var(--surface)', color: 'var(--ink-2)' }
            }
          >
            Refused (exit 1)
          </button>
          <button
            type="button"
            onClick={() => setTab('accepted')}
            className="border-l px-2.5 py-1 font-medium transition"
            style={
              tab === 'accepted'
                ? { backgroundColor: 'var(--ok)', color: '#ffffff', borderColor: 'var(--rule-strong)' }
                : { backgroundColor: 'var(--surface)', color: 'var(--ink-2)', borderColor: 'var(--rule-strong)' }
            }
          >
            Accepted (exit 0)
          </button>
        </div>
      </div>

      {/* Verbatim terminal output */}
      <div
        className="d2m-code-scroll overflow-x-auto p-4 font-mono text-[12px] leading-[1.6]"
        style={{ backgroundColor: 'var(--code-bg)', color: 'var(--code-ink)' }}
      >
        {tab === 'refused' ? (
          <pre className="m-0 whitespace-pre-wrap break-words">
            <span style={{ color: 'var(--ink-3)' }}>$ </span>
            <span>
              dock2md reconstruct-ligand -c ache_complex.pdb \{'\n'}
              {'  '}-l ache_donepezil_inverted.sdf -o reconstructed_ligand.sdf
            </span>
            {'\n\n'}
            <span style={{ color: 'var(--refused)', fontWeight: 600 }}>
              ERROR: Dock2MD failed: The pose&apos;s coordinates invert 1 stereo element(s) the reference chemistry declares: C6.
            </span>
            {'\n'}
            <span style={{ color: 'var(--ink-2)' }}>
              The result would declare one stereoisomer while its geometry is another.
            </span>
            {'\n\n'}
            <span style={{ color: 'var(--ink-3)' }}>Expected:</span>
            {'\n  '}pose geometry matching every declared stereocentre and E/Z bond
            {'\n'}
            <span style={{ color: 'var(--ink-3)' }}>Found:</span>
            {'\n  '}1 inverted declared stereo element(s)
            {'\n'}
            <span style={{ color: 'var(--ink-3)' }}>Suggestion:</span>
            {'\n  '}Check that the reference chemistry and the pose are the same stereoisomer.
            {'\n'}
            <span style={{ color: 'var(--refused)' }}>DOCK2MD_OUTCOME: typed_error ChiralInversionError</span>
          </pre>
        ) : (
          <pre className="m-0 whitespace-pre-wrap break-words">
            <span style={{ color: 'var(--ink-3)' }}>$ </span>
            <span>
              dock2md reconstruct-ligand -c ache_complex.pdb \{'\n'}
              {'  '}-l ache_donepezil_ref.sdf -o reconstructed_ligand.sdf
            </span>
            {'\n\n'}
            <span style={{ color: 'var(--ok)', fontWeight: 600 }}>
              Reconstructed ligand written to: reconstructed_ligand.sdf
            </span>
            {'\n  '}atoms: 57 (28 heavy)
            {'\n  '}net formal charge: +0
            {'\n'}
            <span style={{ color: 'var(--ink-3)' }}>
              Dependencies used (please cite): RDKit 2026.3.6
            </span>
            {'\n'}
            <span style={{ color: 'var(--ink-3)' }}># Verified realised 3D R/S + explicit-H geometry in 0.34 s</span>
          </pre>
        )}
      </div>

      {/* Footer action strip */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-t px-3.5 py-2 text-xs"
        style={{ backgroundColor: 'var(--raised)', borderColor: 'var(--rule)', color: 'var(--ink-2)' }}
      >
        <span className="d2m-mono text-[11px]">
          {tab === 'refused'
            ? 'No corrupted SDF written · 0.35 s'
            : 'Coordinate authority = pose · Chemistry authority = -l'}
        </span>
        <a
          href="/playground/reconstruct/"
          className="font-medium underline underline-offset-4"
          style={{ color: 'var(--accent)' }}
        >
          Run this test live in browser →
        </a>
      </div>
    </div>
  );
}
