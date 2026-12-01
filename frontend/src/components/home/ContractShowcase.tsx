import React, { useState } from 'react';

type TabId = 'refused' | 'accepted' | 'ranked';

export default function ContractShowcase() {
  const [tab, setTab] = useState<TabId>('refused');

  return (
    <div
      className="d2m-panel overflow-hidden"
      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule-strong)' }}
    >
      {/* Header bar with Refused / Accepted / Ranked switch */}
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
            Refused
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
            Accepted
          </button>
          <button
            type="button"
            onClick={() => setTab('ranked')}
            className="border-l px-2.5 py-1 font-medium transition"
            style={
              tab === 'ranked'
                ? { backgroundColor: 'var(--accent)', color: 'var(--accent-ink)', borderColor: 'var(--rule-strong)' }
                : { backgroundColor: 'var(--surface)', color: 'var(--ink-2)', borderColor: 'var(--rule-strong)' }
            }
          >
            Ranked (PLIP)
          </button>
        </div>
      </div>

      {/* Verbatim terminal output */}
      <div
        className="d2m-code-scroll overflow-x-auto p-4 font-mono text-[12px] leading-[1.6]"
        style={{ backgroundColor: 'var(--code-bg)', color: 'var(--code-ink)' }}
      >
        {tab === 'refused' && (
          <pre className="m-0 whitespace-pre-wrap break-words">
            <span style={{ color: 'var(--ink-3)' }}>$ </span>
            <span>
              dock2md reconstruct-ligand -c ache_complex.pdb \{'\n'}
              {'  '}-l ache_donepezil_inverted.sdf -o reconstructed_ligand.sdf
            </span>
            {'\n\n'}
            <span style={{ color: 'var(--refused)', fontWeight: 600 }}>
              ERROR: Dock2MD failed: The pose&apos;s coordinates invert 1 stereo element(s) the reference chemistry
              declares: C6.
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
        )}

        {tab === 'accepted' && (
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
            <span style={{ color: 'var(--ink-3)' }}>Dependencies used (please cite): RDKit 2026.3.6</span>
            {'\n'}
            <span style={{ color: 'var(--ink-3)' }}># Verified realised 3D R/S + explicit-H geometry in 0.34 s</span>
          </pre>
        )}

        {tab === 'ranked' && (
          <pre className="m-0 whitespace-pre">
            <span style={{ color: 'var(--ink-3)' }}>$ </span>
            <span>dock2md interactions \</span>
            {'\n  '}
            <span>--config workflow_existing_docking.yaml</span>
            {'\n\n'}
            <span style={{ color: 'var(--ink-3)' }}>#  compound       score    key   pckt  prof</span>
            {'\n'}
            <span style={{ color: 'var(--ok)', fontWeight: 600 }}>1</span>
            {'  CHEMBL1179697  -13.178  1.00  0.86  1.00\n'}
            <span style={{ color: 'var(--ink-2)', fontWeight: 600 }}>2</span>
            {'  CHEMBL1081032  -11.659  1.00  1.00  1.00\n'}
            <span style={{ color: 'var(--ink-3)', fontWeight: 600 }}>3</span>
            {'  CHEMBL1082979   -9.569  0.00  0.43  0.33\n\n'}
            <span style={{ color: 'var(--ink-3)' }}>
              # 113 PLIP 3.0.0 contacts · 0.34 s{'\n'}
              # weighted_rank_sum · 3/3 eligible{'\n'}
              # Wrote interactions.csv, final_ranking.csv,{'\n'}
              #       run_manifest.json
            </span>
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
            ? 'Exit 1 · no corrupted SDF written · 0.35 s'
            : tab === 'accepted'
            ? 'Exit 0 · pose coordinates + reference chemistry'
            : 'Single YAML · 6-metric PLIP + affinity ranking'}
        </span>
        <a
          href={tab === 'ranked' ? '/playground/existing-docking/' : '/playground/reconstruct/'}
          className="font-medium underline underline-offset-4"
          style={{ color: 'var(--accent)' }}
        >
          {tab === 'ranked' ? 'Try ranking live in browser →' : 'Run this check live in browser →'}
        </a>
      </div>
    </div>
  );
}
