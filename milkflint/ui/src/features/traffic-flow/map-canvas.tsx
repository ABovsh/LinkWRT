import { type ReactElement, useCallback, useMemo, useRef, useState } from 'react';
import { arcColor, buildArcs, homeOf, type TrafficArc, type TrafficMapProps } from './arcs';
import { type FlatCurve, flatCurve, onCurve } from './flat-map';
import { type FlatFrame, useFlatView } from './flat-view';
import { type MapHover, MapFrame } from './map-frame';
import { withAlpha } from './palette';

interface MapArc extends TrafficArc {
  curve: FlatCurve;
}

interface Dot {
  x: number;
  y: number;
  arc: MapArc;
}

const TOUCH = window.matchMedia('(pointer: coarse)').matches;
/** How much of its line a light covers. */
const TAIL = 0.16;

function nearest(dots: readonly Dot[], x: number, y: number, within: number): Dot | undefined {
  let best: Dot | undefined;
  let closest = within;
  for (const dot of dots) {
    const far = Math.hypot(dot.x - x, dot.y - y);
    if (far < closest) {
      closest = far;
      best = dot;
    }
  }
  return best;
}

/** The world as a flat map, with the same moving traffic as the globe. */
export function MapCanvas({
  homeCc,
  flows,
  probes,
  selectedCc,
  filtered,
  paused,
  onSelectCc,
  onClearFilters,
  compact,
}: TrafficMapProps): ReactElement {
  const [hover, setHover] = useState<MapHover>();
  const hoverKeyRef = useRef<string>(undefined);
  const dotsRef = useRef<readonly Dot[]>([]);

  const home = homeOf(homeCc);
  const [homeLat, homeLon] = home;
  const arcs = useMemo(
    () => buildArcs(flows, probes).map((arc): MapArc => ({ ...arc, curve: flatCurve([homeLat, homeLon], arc.lat, arc.lon) })),
    [flows, probes, homeLat, homeLon],
  );
  const draw = useCallback(
    ({ ctx, w, h, left, top, scale, homeX, homeY, t, reduceMotion, pal, pointer }: FlatFrame): void => {
      const dots: Dot[] = [];
      for (const arc of arcs) {
        const colors = arcColor(arc.kind, pal);
        const c = arc.curve;
        const probe = arc.kind === 'probe';
        const x = left + c.x1 * scale;
        const y = top + c.y1 * scale;
        ctx.strokeStyle = colors.stroke;
        ctx.lineWidth = Math.min(1.7, 0.8 + arc.weight * 0.12);
        ctx.beginPath();
        ctx.moveTo(left + c.x0 * scale, top + c.y0 * scale);
        ctx.quadraticCurveTo(left + c.mx * scale, top + c.my * scale, x, y);
        ctx.stroke();

        // A light runs along it: a wide soft line under a thin bright one. A probe comes to the router.
        if (!reduceMotion) {
          const at = (t * arc.speed + arc.phase) % 1;
          const from = probe ? 1 - at : Math.max(0, at - TAIL);
          const to = probe ? Math.min(1, 1 - at + TAIL) : at;
          ctx.beginPath();
          for (let i = 0; i <= 10; i++) {
            const p = onCurve(c, from + ((to - from) * i) / 10);
            if (i === 0) ctx.moveTo(left + p.x * scale, top + p.y * scale);
            else ctx.lineTo(left + p.x * scale, top + p.y * scale);
          }
          ctx.strokeStyle = colors.glow;
          ctx.lineWidth = 5;
          ctx.stroke();
          ctx.strokeStyle = colors.dot;
          ctx.lineWidth = 1.9;
          ctx.stroke();
        }

        dots.push({ x, y, arc });
        const pulse = reduceMotion ? 0 : (t * (probe ? 1.8 : 0.9) + arc.phase * 3) % 1;
        ctx.strokeStyle = colors.glow;
        ctx.globalAlpha = (1 - pulse) * 0.7;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, y, 3.5 + pulse * (probe ? 11 : 7), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = colors.dot;
        ctx.beginPath();
        ctx.arc(x, y, probe ? 2.8 : 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      dotsRef.current = dots;

      // The router
      const pulse = reduceMotion ? 0 : (t * 0.5) % 1;
      ctx.strokeStyle = withAlpha(pal.success, 75);
      ctx.globalAlpha = 1 - pulse;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(homeX, homeY, 5 + pulse * 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = pal.success;
      ctx.beginPath();
      ctx.arc(homeX, homeY, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal.fg;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      const under = pointer === undefined ? undefined : nearest(dots, pointer.x, pointer.y, 16);
      if (under?.arc.id !== hoverKeyRef.current) {
        hoverKeyRef.current = under?.arc.id;
        setHover(under === undefined ? undefined : { x: under.x, y: under.y, w, h, arc: under.arc });
      }
    },
    [arcs],
  );
  const { canvasRef, handlers } = useFlatView({
    home,
    paused,
    draw,
    onClick: ({ x, y }) => {
      const hit = nearest(dotsRef.current, x, y, 18);
      if (hit !== undefined) onSelectCc(selectedCc === hit.arc.cc ? undefined : hit.arc.cc);
      else if (filtered) onClearFilters();
    },
  });

  return (
    <MapFrame
      hint={`${TOUCH ? 'Pinch' : 'Scroll'} to zoom · Drag to move · ${TOUCH ? 'Tap' : 'Click'} a dot for that country`}
      filtered={filtered}
      onClearFilters={onClearFilters}
      hover={hover}
      compact={compact}
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-grab touch-pan-y active:cursor-grabbing"
        aria-label="Flat world map showing live traffic flows"
        {...handlers}
      />
    </MapFrame>
  );
}
