import React, { useEffect, useRef, useState } from 'react';
import { Camera, RotateCcw, SunMoon } from 'lucide-react';
import type { ChiralCenter, CoordinateRow } from '../lib/types';

/* Publication-safe scientific interaction palette (colorblind-considerate, crisp on white & dark) */
export const PLIP_COLORS: Record<string, { label: string; color: string; hex: string }> = {
  hydrogen_bond: { label: 'H-Bond', color: '#1D5FD6', hex: '#1D5FD6' },
  hydrophobic: { label: 'Hydrophobic', color: '#B87414', hex: '#B87414' },
  pi_stacking: { label: 'π-Stacking', color: '#1E824C', hex: '#1E824C' },
  pi_cation: { label: 'π-Cation', color: '#7C3AED', hex: '#7C3AED' },
  salt_bridge: { label: 'Salt Bridge', color: '#C83E2B', hex: '#C83E2B' },
  halogen_bond: { label: 'Halogen', color: '#008080', hex: '#008080' },
  water_bridge: { label: 'Water Bridge', color: '#0284C7', hex: '#0284C7' },
  metal_complex: { label: 'Metal', color: '#4F46E5', hex: '#4F46E5' },
};

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

function makeCpkColorFunc(carbonHex: string, hydrogenHex: string) {
  const elemColors: Record<string, string> = {
    C: carbonHex,
    N: '#2563EB',
    O: '#DC2626',
    S: '#CA8A04',
    P: '#EA580C',
    F: '#15803D',
    CL: '#15803D',
    BR: '#991B1B',
    I: '#6D28D9',
    H: hydrogenHex,
  };
  return (atom: { elem?: string }) => {
    const key = (atom.elem || 'C').toUpperCase();
    return elemColors[key] || carbonHex;
  };
}

/**
 * Draw genuine rounded 3D cylindrical dash segments along start -> end.
 * Unlike 3Dmol's built-in `dashed` flag (which can render faint hairlines),
 * explicit rounded cylinders remain bold, uniform, and crisp in PNG exports.
 */
function addDashedBond(
  viewer: any,
  start: Vec3,
  end: Vec3,
  color: string,
  radius = 0.09,
  dashLen = 0.24,
  gapLen = 0.16
) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dz = end.z - start.z;
  const total = Math.hypot(dx, dy, dz);
  if (total < 0.05) return;
  const ux = dx / total;
  const uy = dy / total;
  const uz = dz / total;
  const step = dashLen + gapLen;

  for (let d = 0; d < total; d += step) {
    const segEnd = Math.min(d + dashLen, total);
    if (segEnd - d < 0.04) break;
    viewer.addCylinder({
      start: { x: start.x + ux * d, y: start.y + uy * d, z: start.z + uz * d },
      end: { x: start.x + ux * segEnd, y: start.y + uy * segEnd, z: start.z + uz * segEnd },
      radius,
      color,
      fromCap: 2,
      toCap: 2,
    });
  }
}

interface Viewer3DProps {
  mode: 'ligand' | 'complex' | 'plip';
  sdfData?: string | null;
  pdbData?: string | null;
  chiralCenters?: ChiralCenter[];
  coordinates?: CoordinateRow[];
  activeInteractionTypes?: string[];
  height?: number;
  title?: string;
  headerExtra?: React.ReactNode;
  resizableHeight?: boolean;
}

export default function Viewer3D({
  mode,
  sdfData,
  pdbData,
  chiralCenters = [],
  coordinates = [],
  activeInteractionTypes,
  height = 460,
  title,
  headerExtra,
  resizableHeight = false,
}: Viewer3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<any>(null);
  const [showHydrogens, setShowHydrogens] = useState(mode === 'ligand');
  const [showLabels, setShowLabels] = useState(true);
  const [showDistances, setShowDistances] = useState(true);
  const [showCartoon, setShowCartoon] = useState(true);
  const [showAllPocket, setShowAllPocket] = useState(false);
  const [showSurface, setShowSurface] = useState(false);
  // Pure white (#FFFFFF) default canvas for immediate publication-ready figures; 1 click to Dark slate
  const [darkCanvas, setDarkCanvas] = useState(false);
  const [status, setStatus] = useState<'empty' | 'ready' | 'error'>('empty');
  const [viewportHeight, setViewportHeight] = useState<number>(height);
  const [resizingH, setResizingH] = useState(false);

  useEffect(() => {
    setViewportHeight(height);
  }, [height]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let rafId = 0;
    const observer = new ResizeObserver(() => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        try {
          if (viewerRef.current) {
            viewerRef.current.resize();
            viewerRef.current.render();
          }
        } catch {
          // ignore transient resize errors
        }
      });
    });
    observer.observe(el);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  const handleHeightDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = viewportHeight;
    setResizingH(true);
    const prevCursor = document.body.style.cursor;
    const prevSelect = document.body.style.userSelect;
    document.body.style.cursor = 'ns-resize';
    document.body.style.userSelect = 'none';

    const onMove = (ev: PointerEvent) => {
      const next = Math.min(780, Math.max(260, Math.round(startH + (ev.clientY - startY))));
      setViewportHeight(next);
    };
    const onUp = () => {
      setResizingH(false);
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevSelect;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const hasData = Boolean((mode === 'ligand' && sdfData) || (mode !== 'ligand' && pdbData));

  useEffect(() => {
    let cancelled = false;
    const el = containerRef.current;
    if (!el || !hasData) {
      setStatus('empty');
      return;
    }

    async function renderScene() {
      try {
        const $3Dmol = await import('3dmol');
        if (cancelled || !el) return;

        el.innerHTML = '';
        const bgHex = darkCanvas ? '#0B0F14' : '#FFFFFF';
        const viewer = $3Dmol.createViewer(el, {
          backgroundColor: bgHex,
          antialias: true,
        });
        viewerRef.current = viewer;

        if (mode === 'ligand' && sdfData) {
          viewer.addModel(sdfData, 'sdf', { keepH: true });
          const baseSel = showHydrogens ? {} : { elem: 'H', invert: true };
          viewer.setStyle({}, {});
          viewer.setStyle(baseSel, {
            stick: { radius: 0.16, colorscheme: 'Jmol' },
            sphere: { scale: 0.24, colorscheme: 'Jmol' },
          });
          if (showHydrogens) {
            viewer.setStyle(
              { elem: 'H' },
              {
                stick: { radius: 0.09, color: darkCanvas ? '#CBD5E1' : '#64748B' },
                sphere: { scale: 0.17, color: darkCanvas ? '#E2E8F0' : '#94A3B8' },
              }
            );
          }
          for (const cc of chiralCenters) {
            const serial = cc.atom_idx + 1;
            viewer.addStyle(
              { serial },
              {
                sphere: { scale: 0.42, color: '#D97706', opacity: 0.52 },
              }
            );
            if (showLabels) {
              viewer.addLabel(
                `C* (${cc.label})`,
                {
                  fontSize: 12,
                  fontColor: '#FFFFFF',
                  backgroundColor: '#8A5A00',
                  backgroundOpacity: 0.9,
                  inFront: true,
                },
                { serial }
              );
            }
          }
          viewer.zoomTo();
        } else if (pdbData) {
          viewer.addModel(pdbData, 'pdb', { keepH: true });
          viewer.setStyle({}, {});

          const enabled = activeInteractionTypes ? new Set(activeInteractionTypes) : null;
          const activeCoords =
            mode === 'plip'
              ? coordinates.filter((row) => {
                  const itype = (row.interaction_type || '').toLowerCase();
                  return !enabled || enabled.has(itype);
                })
              : [];

          // 1. Clean translucent protein ribbon (toggleable for sticks-only figures)
          if (showCartoon) {
            viewer.setStyle(
              { hetflag: false },
              {
                cartoon: {
                  color: darkCanvas ? '#64748B' : '#CBD5E1',
                  opacity: mode === 'plip' && activeCoords.length > 0 ? 0.52 : 0.78,
                  thickness: 0.3,
                },
              }
            );
          }

          // 2. Pocket bystander sticks (all residues within 5 Å in `complex` mode, or when user toggles `Pocket` in PLIP mode)
          const pocketSel = {
            hetflag: false,
            byres: true,
            within: { distance: 5.0, sel: { hetflag: true } },
            ...(showHydrogens ? {} : { elem: 'H', invert: true }),
          };
          if (mode === 'complex' || showAllPocket || activeCoords.length === 0) {
            viewer.addStyle(pocketSel, {
              stick: {
                radius: mode === 'plip' && activeCoords.length > 0 ? 0.1 : 0.14,
                colorscheme: darkCanvas ? 'grayCarbon' : 'default',
                opacity: mode === 'plip' && activeCoords.length > 0 ? 0.48 : 0.92,
              },
            });
          }

          // 3. Bold publication sticks specifically on every PLIP-interacting residue (both backbone & sidechain)
          const interactingResMap = new Map<string, { chain: string; resi: number | string }>();
          for (const row of activeCoords) {
            const chain = (row.protein_chain || '').trim();
            const rawNum = String(row.protein_resnum || '').trim();
            if (!rawNum) continue;
            const resi = /^-?\d+$/.test(rawNum) ? parseInt(rawNum, 10) : rawNum;
            const key = `${chain}:${rawNum}`;
            if (!interactingResMap.has(key)) {
              interactingResMap.set(key, { chain, resi });
            }
          }

          const proteinColorFunc = makeCpkColorFunc(
            darkCanvas ? '#D1D5DB' : '#64748B',
            darkCanvas ? '#94A3B8' : '#CBD5E1'
          );
          const interactingStickStyle = {
            stick: {
              radius: 0.17,
              colorfunc: proteinColorFunc,
            },
          };
          for (const { chain, resi } of interactingResMap.values()) {
            const sel: Record<string, unknown> = {
              hetflag: false,
              resi,
              ...(chain ? { chain } : {}),
              ...(showHydrogens ? {} : { elem: 'H', invert: true }),
            };
            viewer.addStyle(sel, interactingStickStyle);
          }

          // 4. Ligand: bold high-contrast publication sticks + spheres (deep teal on white, cyan on dark)
          const ligColorFunc = makeCpkColorFunc(
            darkCanvas ? '#22D3EE' : '#0E7490',
            darkCanvas ? '#E2E8F0' : '#94A3B8'
          );
          const ligSel = showHydrogens ? { hetflag: true } : { hetflag: true, elem: 'H', invert: true };
          viewer.setStyle({ hetflag: true }, {});
          viewer.setStyle(ligSel, {
            stick: {
              radius: 0.22,
              colorfunc: ligColorFunc,
            },
            sphere: {
              scale: 0.23,
              colorfunc: ligColorFunc,
            },
          });

          if (showSurface) {
            const surfSel = { hetflag: false, byres: true, within: { distance: 5.5, sel: { hetflag: true } } };
            viewer.addSurface(
              $3Dmol.SurfaceType.VDW,
              { opacity: 0.18, color: darkCanvas ? '#334155' : '#94A3B8' },
              surfSel
            );
          }

          // 5. Crisp rounded 3D dashed interaction bonds + midpoint Å distances + residue labels
          if (mode === 'plip' && activeCoords.length > 0) {
            const labeledResidues = new Set<string>();
            const distLabelSpots: Vec3[] = [];

            const addDistanceLabel = (a: Vec3, b: Vec3, colorHex: string) => {
              if (!showDistances) return;
              const dist = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
              if (dist < 0.1) return;
              const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
              // Skip overlapping distance labels closer than 0.65 Å so figures remain clean
              const tooClose = distLabelSpots.some(
                (p) => Math.hypot(p.x - mid.x, p.y - mid.y, p.z - mid.z) < 0.65
              );
              if (tooClose) return;
              distLabelSpots.push(mid);
              viewer.addLabel(`${dist.toFixed(2)} Å`, {
                position: mid,
                fontSize: 10,
                font: 'IBM Plex Mono, monospace',
                fontColor: darkCanvas ? '#F8FAFC' : '#14181F',
                backgroundColor: darkCanvas ? '#0F172A' : '#FFFFFF',
                backgroundOpacity: 0.88,
                borderColor: colorHex,
                borderThickness: 1,
                borderOpacity: 0.85,
                inFront: true,
              });
            };

            for (const row of activeCoords) {
              const itype = (row.interaction_type || '').toLowerCase();
              const lx = parseFloat(row.ligand_x);
              const ly = parseFloat(row.ligand_y);
              const lz = parseFloat(row.ligand_z);
              const px = parseFloat(row.protein_x);
              const py = parseFloat(row.protein_y);
              const pz = parseFloat(row.protein_z);
              if ([lx, ly, lz, px, py, pz].some(Number.isNaN)) continue;

              const ligPt: Vec3 = { x: lx, y: ly, z: lz };
              const protPt: Vec3 = { x: px, y: py, z: pz };
              const styleMeta = PLIP_COLORS[itype] || { label: itype, color: '#1D5FD6', hex: '#1D5FD6' };
              const wx = row.water_x ? parseFloat(row.water_x) : NaN;
              const wy = row.water_y ? parseFloat(row.water_y) : NaN;
              const wz = row.water_z ? parseFloat(row.water_z) : NaN;

              if (itype === 'water_bridge' && ![wx, wy, wz].some(Number.isNaN)) {
                const watPt: Vec3 = { x: wx, y: wy, z: wz };
                addDashedBond(viewer, ligPt, watPt, styleMeta.hex, 0.085, 0.22, 0.15);
                addDashedBond(viewer, watPt, protPt, styleMeta.hex, 0.085, 0.22, 0.15);
                viewer.addSphere({ center: watPt, radius: 0.28, color: '#0284C7' });
                addDistanceLabel(ligPt, watPt, styleMeta.hex);
                addDistanceLabel(watPt, protPt, styleMeta.hex);
              } else {
                const bondRadius = itype === 'hydrogen_bond' || itype === 'salt_bridge' ? 0.1 : 0.085;
                addDashedBond(viewer, ligPt, protPt, styleMeta.hex, bondRadius, 0.24, 0.16);
                // Add subtle ring-centroid anchor beads for π-stacking / π-cation so bonds terminate visibly at ring center
                if (itype === 'pi_stacking' || itype === 'pi_cation') {
                  viewer.addSphere({ center: protPt, radius: 0.14, color: styleMeta.hex, opacity: 0.85 });
                  if (itype === 'pi_stacking') {
                    viewer.addSphere({ center: ligPt, radius: 0.14, color: styleMeta.hex, opacity: 0.85 });
                  }
                }
                addDistanceLabel(ligPt, protPt, styleMeta.hex);
              }

              const resKey = `${row.protein_chain}:${row.protein_resname}${row.protein_resnum}`;
              if (showLabels && !labeledResidues.has(resKey)) {
                labeledResidues.add(resKey);
                viewer.addLabel(resKey, {
                  position: { x: px, y: py + 0.35, z: pz },
                  fontSize: 11,
                  font: 'IBM Plex Sans, sans-serif',
                  fontColor: darkCanvas ? '#F8FAFC' : '#14181F',
                  backgroundColor: darkCanvas ? '#111827' : '#FFFFFF',
                  backgroundOpacity: 0.9,
                  borderColor: darkCanvas ? '#475569' : '#B9B4A5',
                  borderThickness: 1,
                  inFront: true,
                });
              }
            }
          }

          viewer.zoomTo({ hetflag: true }, 0);
          viewer.zoom(mode === 'plip' && activeCoords.length > 0 ? 0.78 : 0.86, 0);
        }

        viewer.render();
        setStatus('ready');
      } catch (err) {
        console.error('3Dmol render failed:', err);
        if (!cancelled) setStatus('error');
      }
    }

    renderScene();
    return () => {
      cancelled = true;
      try {
        viewerRef.current?.clear();
      } catch {
        // ignore
      }
      viewerRef.current = null;
      el.innerHTML = '';
    };
  }, [
    mode,
    sdfData,
    pdbData,
    chiralCenters,
    coordinates,
    activeInteractionTypes,
    showHydrogens,
    showLabels,
    showDistances,
    showCartoon,
    showAllPocket,
    showSurface,
    darkCanvas,
    hasData,
  ]);

  const handleReset = () => {
    if (!viewerRef.current) return;
    if (mode === 'ligand') viewerRef.current.zoomTo();
    else {
      viewerRef.current.zoomTo({ hetflag: true }, 250);
      viewerRef.current.zoom(mode === 'plip' ? 0.78 : 0.86, 250);
    }
    viewerRef.current.render();
  };

  /**
   * Publication-grade PNG export: composites the WebGL 3Dmol snapshot at native
   * canvas resolution with a crisp publication interaction-legend footer when
   * PLIP contacts are visible.
   */
  const handleScreenshot = () => {
    if (!viewerRef.current) return;
    const rawUri = viewerRef.current.pngURI();

    const enabled = activeInteractionTypes ? new Set(activeInteractionTypes) : null;
    const presentTypes =
      mode === 'plip'
        ? Array.from(
            new Set(
              coordinates
                .map((c) => (c.interaction_type || '').toLowerCase())
                .filter((t) => Boolean(t) && (!enabled || enabled.has(t)))
            )
          )
        : [];

    if (presentTypes.length === 0) {
      const a = document.createElement('a');
      a.href = rawUri;
      a.download = `dock2md_${mode}_figure.png`;
      a.click();
      return;
    }

    const img = new Image();
    img.onload = () => {
      const scale = Math.max(1, window.devicePixelRatio || 1);
      const legendH = Math.round(44 * scale);
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height + legendH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        const a = document.createElement('a');
        a.href = rawUri;
        a.download = `dock2md_${mode}_figure.png`;
        a.click();
        return;
      }

      const bg = darkCanvas ? '#0B0F14' : '#FFFFFF';
      const ink = darkCanvas ? '#E6E9EE' : '#14181F';
      const rule = darkCanvas ? '#262E39' : '#DDD9CE';

      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);

      // Hairline divider above legend
      ctx.strokeStyle = rule;
      ctx.lineWidth = Math.max(1, Math.round(scale));
      ctx.beginPath();
      ctx.moveTo(0, img.height + 0.5);
      ctx.lineTo(canvas.width, img.height + 0.5);
      ctx.stroke();

      // Legend items with dashed line swatches
      const fontSize = Math.round(12 * scale);
      ctx.font = `500 ${fontSize}px "IBM Plex Sans", -apple-system, sans-serif`;
      ctx.textBaseline = 'middle';
      const centerY = img.height + legendH / 2;
      let cursorX = Math.round(16 * scale);

      for (const t of presentTypes) {
        const meta = PLIP_COLORS[t] || { label: t, color: '#1D5FD6', hex: '#1D5FD6' };
        ctx.strokeStyle = meta.hex;
        ctx.lineWidth = Math.max(2, Math.round(2.5 * scale));
        ctx.setLineDash([Math.round(5 * scale), Math.round(3 * scale)]);
        ctx.beginPath();
        ctx.moveTo(cursorX, centerY);
        ctx.lineTo(cursorX + Math.round(20 * scale), centerY);
        ctx.stroke();
        ctx.setLineDash([]);

        cursorX += Math.round(26 * scale);
        ctx.fillStyle = ink;
        ctx.fillText(meta.label, cursorX, centerY);
        cursorX += ctx.measureText(meta.label).width + Math.round(18 * scale);
      }

      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `dock2md_plip_3d_figure.png`;
      a.click();
    };
    img.src = rawUri;
  };

  const toggleBtnStyle = (active: boolean): React.CSSProperties =>
    active
      ? {
          backgroundColor: 'var(--accent-wash)',
          borderColor: 'var(--accent)',
          color: 'var(--accent)',
        }
      : {
          backgroundColor: 'var(--surface)',
          borderColor: 'var(--rule-strong)',
          color: 'var(--ink-2)',
        };

  return (
    <div className="d2m-panel overflow-hidden">
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2"
        style={{ backgroundColor: 'var(--raised)', borderColor: 'var(--rule)' }}
      >
        <span className="text-[13px] font-semibold" style={{ color: 'var(--ink)' }}>
          {title || '3Dmol.js Structure Viewport'}
        </span>
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className="rounded-[2px] border px-2 py-1 text-[11.5px] font-medium transition"
            style={toggleBtnStyle(showLabels)}
            title="Show/hide residue labels"
          >
            Labels
          </button>
          {mode === 'plip' && (
            <button
              type="button"
              onClick={() => setShowDistances((v) => !v)}
              className="rounded-[2px] border px-2 py-1 text-[11.5px] font-medium transition"
              style={toggleBtnStyle(showDistances)}
              title="Show/hide interaction distances (Å)"
            >
              Dist (Å)
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowHydrogens((v) => !v)}
            className="rounded-[2px] border px-2 py-1 text-[11.5px] font-medium transition"
            style={toggleBtnStyle(showHydrogens)}
            title="Show/hide explicit hydrogens"
          >
            H
          </button>
          {mode !== 'ligand' && (
            <button
              type="button"
              onClick={() => setShowCartoon((v) => !v)}
              className="rounded-[2px] border px-2 py-1 text-[11.5px] font-medium transition"
              style={toggleBtnStyle(showCartoon)}
              title="Show/hide protein ribbon cartoon"
            >
              Ribbon
            </button>
          )}
          {mode === 'plip' && (
            <button
              type="button"
              onClick={() => setShowAllPocket((v) => !v)}
              className="rounded-[2px] border px-2 py-1 text-[11.5px] font-medium transition"
              style={toggleBtnStyle(showAllPocket)}
              title="Show non-interacting bystander residues within 5 Å"
            >
              5 Å Pocket
            </button>
          )}
          {mode !== 'ligand' && (
            <button
              type="button"
              onClick={() => setShowSurface((v) => !v)}
              className="rounded-[2px] border px-2 py-1 text-[11.5px] font-medium transition"
              style={toggleBtnStyle(showSurface)}
              title="Toggle translucent pocket surface"
            >
              Surface
            </button>
          )}
          <button
            type="button"
            onClick={() => setDarkCanvas((v) => !v)}
            title={darkCanvas ? 'Switch to white publication background' : 'Switch to dark slate background'}
            className="d2m-btn-secondary inline-flex items-center gap-1 px-1.5 py-1 text-[11.5px]"
          >
            <SunMoon className="h-3.5 w-3.5" />
            <span>{darkCanvas ? 'Dark' : 'White'}</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            title="Reset camera"
            className="d2m-btn-secondary inline-flex items-center p-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          {status === 'ready' && (
            <button
              type="button"
              onClick={handleScreenshot}
              title="Download publication-ready PNG with interaction legend"
              className="d2m-btn-primary inline-flex items-center gap-1 px-2 py-1 text-[11.5px]"
            >
              <Camera className="h-3.5 w-3.5" /> Figure PNG
            </button>
          )}
          {headerExtra}
        </div>
      </div>

      <div className="relative w-full" style={{ height: `${viewportHeight}px`, backgroundColor: darkCanvas ? '#0B0F14' : '#FFFFFF' }}>
        <div ref={containerRef} className="h-full w-full" />
        {!hasData && (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center"
            style={{ backgroundColor: 'var(--surface)', color: 'var(--ink-2)' }}
          >
            <p className="m-0 text-sm font-medium" style={{ color: 'var(--ink)' }}>
              Run a preset or upload files to render the 3D structure
            </p>
            <p className="d2m-mono mt-1.5 mb-0 text-xs" style={{ color: 'var(--ink-3)' }}>
              Drag to rotate · Scroll to zoom · Right-drag to pan
            </p>
          </div>
        )}
        {status === 'error' && (
          <div
            className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm"
            style={{ backgroundColor: 'var(--surface)', color: 'var(--refused)' }}
          >
            WebGL 3Dmol.js viewer could not initialize in this browser context.
          </div>
        )}
      </div>

      {resizableHeight && (
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="Drag to resize 3D preview height"
          title="Drag vertically to resize 3D preview height · Double-click to reset"
          onPointerDown={handleHeightDragStart}
          onDoubleClick={() => setViewportHeight(height)}
          className="flex h-3 cursor-ns-resize items-center justify-center border-t select-none"
          style={{
            borderColor: resizingH ? 'var(--accent)' : 'var(--rule)',
            backgroundColor: resizingH ? 'var(--accent-wash)' : 'var(--raised)',
          }}
        >
          <span
            className="block h-[3px] w-10 rounded-full"
            style={{ backgroundColor: resizingH ? 'var(--accent)' : 'var(--rule-strong)' }}
          />
        </div>
      )}
    </div>
  );
}
