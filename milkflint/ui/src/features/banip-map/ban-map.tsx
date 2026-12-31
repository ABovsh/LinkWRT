// The live map of banIP, drawn on the flat map of Live Traffic: countries glow with their blocks, and
// each blocked connection flies from its country and breaks on the shield around home.
import { type ReactElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatNumber } from '@/lib/format';
import { homeOf } from '../traffic-flow/arcs';
import { mapX, mapY } from '../traffic-flow/flat-map';
import { type FlatFrame, useFlatView } from '../traffic-flow/flat-view';
import { withAlpha } from '../traffic-flow/palette';
import { countryCenter } from '../traffic-flow/world-data';
import { type Counts, countryName, FLIGHT, heat, type Sky } from './sky';

const TAU = Math.PI * 2;

interface Glow {
  cc: string;
  x: number;
  y: number;
  heat: number;
}

export function BanMap({
  homeCc,
  sky,
  countries,
  paused,
  selected,
  onSelect,
  compact = false,
}: {
  homeCc: string;
  sky: Sky;
  countries: Counts;
  paused: boolean;
  selected?: string | undefined;
  onSelect?: (cc: string | undefined) => void;
  /** the widget on Home: smaller, and not to click */
  compact?: boolean;
}): ReactElement {
  const [hover, setHover] = useState<{ cc: string; x: number; y: number }>();
  const hoverRef = useRef<string>(undefined);
  const placesRef = useRef<readonly Glow[]>([]);
  const home = homeOf(homeCc);
  const glows = useMemo(
    () =>
      [...heat(countries)].flatMap(([cc, strength]): Glow[] => {
        const center = countryCenter(cc);
        return center === undefined ? [] : [{ cc, x: mapX(center[1]), y: mapY(center[0]), heat: strength }];
      }),
    [countries],
  );

  const draw = useCallback(
    ({ ctx, left, top, scale, zoom, homeX, homeY, t, reduceMotion, pal, pointer }: FlatFrame): void => {
      const comets = sky.at(t);
      const lit = new Map<string, number>();
      for (const c of comets) {
        const light = reduceMotion ? 0.5 : Math.exp(-(t - (c.born ?? t)) / 1.5);
        lit.set(c.cc, Math.min(1, (lit.get(c.cc) ?? 0) + light * 0.5));
      }

      const places: Glow[] = [];
      let under: Glow | undefined;
      let closest = 26;
      for (const g of glows) {
        const x = left + g.x * scale;
        const y = top + g.y * scale;
        const now = lit.get(g.cc) ?? 0;
        const radius = (compact ? 20 : 40) * Math.sqrt(zoom) * (0.45 + g.heat * 0.4 + now * 0.35);
        const strength = (g.heat * 40 + now * 40) * (selected !== undefined && selected !== g.cc ? 0.25 : 1);
        const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
        light.addColorStop(0, withAlpha(pal.probe, strength));
        light.addColorStop(1, withAlpha(pal.probe, 0));
        ctx.fillStyle = light;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, TAU);
        ctx.fill();
        places.push({ ...g, x, y });
        const far = pointer === undefined ? Infinity : Math.hypot(pointer.x - x, pointer.y - y);
        if (far < closest) {
          closest = far;
          under = { ...g, x, y };
        }
      }
      placesRef.current = places;
      const key = under === undefined ? undefined : `${under.cc}/${String(Math.round(under.x))}/${String(Math.round(under.y))}`;
      if (key !== hoverRef.current) {
        hoverRef.current = key;
        setHover(under === undefined ? undefined : { cc: under.cc, x: under.x, y: under.y });
      }

      const shield = compact ? 14 : 24;
      ctx.lineCap = 'round';
      for (const c of comets) {
        const age = reduceMotion ? FLIGHT : t - (c.born ?? t);
        const color = c.out ? pal.warning : pal.probe;
        const x = left + c.x * scale;
        const y = top + c.y * scale;
        const far = Math.max(1, Math.hypot(homeX - x, homeY - y));
        // a place right above or below home bends to the side, or its line would lie on itself
        const side = Math.abs(homeX - x) < far * 0.35 ? (homeX < x ? -0.22 : 0.22) * far : 0;
        const bendX = (x + homeX) / 2 + side;
        const bendY = (y + homeY) / 2 - far * 0.42;
        const angle = Math.atan2(bendY - homeY, bendX - homeX);
        const wallX = homeX + Math.cos(angle) * shield;
        const wallY = homeY + Math.sin(angle) * shield;
        const point = (p: number): readonly [number, number] => {
          const u = 1 - p;
          return [u * u * x + 2 * u * p * bendX + p * p * wallX, u * u * y + 2 * u * p * bendY + p * p * wallY];
        };
        const seen = selected !== undefined && selected !== c.cc ? 0.15 : 1;
        ctx.globalAlpha = Math.max(0, 1 - Math.max(0, age - FLIGHT) / 2) * seen;
        ctx.strokeStyle = withAlpha(color, 28);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(bendX, bendY, wallX, wallY);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, compact ? 1.8 : 2.8, 0, TAU);
        ctx.fill();
        if (!reduceMotion) {
          // one from a device at home never gets past the shield: it only flies from home to it
          const flight = c.out ? 0.35 : FLIGHT;
          if (age < flight) {
            const head = Math.pow(age / flight, 1.5);
            const tail = Math.max(0, head - 0.18);
            ctx.beginPath();
            for (let i = 0; i <= 12; i++) {
              const p = tail + ((head - tail) * i) / 12;
              const [px, py] = c.out ? [homeX + (wallX - homeX) * p, homeY + (wallY - homeY) * p] : point(p);
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.strokeStyle = withAlpha(color, 35);
            ctx.lineWidth = compact ? 4 : 6;
            ctx.stroke();
            ctx.strokeStyle = color;
            ctx.lineWidth = compact ? 1.5 : 2.2;
            ctx.stroke();
          } else if (age < flight + 0.7) {
            // it breaks on the shield
            const p = (age - flight) / 0.7;
            ctx.globalAlpha = (1 - p) * seen;
            ctx.strokeStyle = pal.quic;
            ctx.lineWidth = compact ? 2 : 3;
            ctx.beginPath();
            ctx.arc(homeX, homeY, shield, angle - 0.65, angle + 0.65);
            ctx.stroke();
            for (let i = 0; i < 7; i++) {
              const a = angle + (i - 3) * 0.34;
              const d = p * (compact ? 12 : 24) * (c.out ? -0.6 : 1);
              ctx.fillStyle = i % 2 === 0 ? color : pal.warning;
              ctx.beginPath();
              ctx.arc(wallX + Math.cos(a) * d, wallY + Math.sin(a) * d, 1.7 * (1 - p) + 0.3, 0, TAU);
              ctx.fill();
            }
          }
        }
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = withAlpha(pal.quic, 9);
      ctx.strokeStyle = withAlpha(pal.quic, 45);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(homeX, homeY, shield, 0, TAU);
      ctx.fill();
      ctx.stroke();
      if (!reduceMotion) {
        const pulse = (t / 2) % 1;
        ctx.globalAlpha = 1 - pulse;
        ctx.strokeStyle = pal.success;
        ctx.beginPath();
        ctx.arc(homeX, homeY, 4 + pulse * (shield - 5), 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = pal.success;
      ctx.beginPath();
      ctx.arc(homeX, homeY, compact ? 3 : 4.4, 0, TAU);
      ctx.fill();
    },
    [sky, glows, selected, compact],
  );

  const { canvasRef, handlers, wake } = useFlatView({
    home,
    paused,
    draw,
    onClick: ({ x, y }) => {
      let best: string | undefined;
      let closest = 34;
      for (const p of placesRef.current) {
        const far = Math.hypot(p.x - x, p.y - y);
        if (far < closest) {
          closest = far;
          best = p.cc;
        }
      }
      onSelect?.(best === selected ? undefined : best);
    },
  });
  // with less motion the picture stands still, so a new one has to be drawn by hand
  useEffect(wake, [wake, countries]);

  return (
    <div className="relative h-full w-full overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        className="h-full w-full cursor-grab outline-none active:cursor-grabbing"
        aria-label="Map of the world with the connections that banIP blocked"
        {...handlers}
      />
      {hover !== undefined && !compact && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-lg border bg-popover/95 px-3 py-2 text-xs shadow-xl"
          style={{ left: hover.x, top: hover.y + 18 }}
        >
          <p className="font-semibold text-foreground">{countryName(hover.cc)}</p>
          <p className="text-muted-foreground tabular">{formatNumber(countries.get(hover.cc) ?? 0)} blocked</p>
        </div>
      )}
    </div>
  );
}
