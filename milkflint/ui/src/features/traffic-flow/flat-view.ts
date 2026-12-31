// The flat map of the world as a live picture: the land, home, zoom and drag. What moves on it is drawn
// by the one who uses it: Live Traffic its connections, banIP what it blocked.
import { type PointerEvent, type RefObject, useCallback, useEffect, useRef } from 'react';
import { useOnScreen } from '@/hooks/use-on-screen';
import { CLOSEST, FLAT_LAND, keepInside, mapScale, mapX, mapY, type MapView, WHOLE_WORLD, zoomAt } from './flat-map';
import { FRAME_MS, paintLayer } from './layer';
import { readTrafficPalette, type TrafficPalette, withAlpha } from './palette';

export interface Spot {
  x: number;
  y: number;
}

/** One frame. A place on the map (0 to 1) is at left + x * scale, top + y * scale. */
export interface FlatFrame {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  left: number;
  top: number;
  scale: number;
  zoom: number;
  homeX: number;
  homeY: number;
  /** seconds of movement so far: it stands still in a pause */
  t: number;
  /** a person asked for less motion */
  reduceMotion: boolean;
  pal: TrafficPalette;
  /** the mouse, while it is on the map and moves nothing */
  pointer: Spot | undefined;
}

interface FlatView {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  /** Draw again, also in a pause. */
  wake: () => void;
  handlers: {
    onPointerDown: (e: PointerEvent<HTMLCanvasElement>) => void;
    onPointerMove: (e: PointerEvent<HTMLCanvasElement>) => void;
    onPointerUp: (e: PointerEvent<HTMLCanvasElement>) => void;
    onPointerLeave: (e: PointerEvent<HTMLCanvasElement>) => void;
    onPointerCancel: (e: PointerEvent<HTMLCanvasElement>) => void;
  };
}

const place = (e: PointerEvent<HTMLCanvasElement>): Spot => {
  const rect = e.currentTarget.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
};

export function useFlatView({
  home: [homeLat, homeLon],
  paused,
  draw,
  onClick,
}: {
  home: readonly [number, number];
  paused: boolean;
  draw: (frame: FlatFrame) => void;
  onClick: (at: Spot) => void;
}): FlatView {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<MapView>(WHOLE_WORLD);
  /** The zoom that the picture glides to, and the place that stays where it is. */
  const glideRef = useRef<{ zoom: number; x: number; y: number }>(undefined);
  const dragRef = useRef<{ x: number; y: number; moved: boolean }>(undefined);
  const pointerRef = useRef<Spot>(undefined);
  /** The fingers on the map. */
  const touchRef = useRef(new Map<number, Spot>());
  const pausedRef = useRef(paused);
  const drawRef = useRef(draw);
  const visibleRef = useRef(true);
  const wakeRef = useRef<() => void>(undefined);
  const wake = useCallback(() => wakeRef.current?.(), []);

  useEffect(() => {
    pausedRef.current = paused;
    drawRef.current = draw;
    wakeRef.current?.();
  }, [paused, draw]);

  useOnScreen(
    canvasRef,
    useCallback((visible: boolean) => {
      visibleRef.current = visible;
      if (visible) wakeRef.current?.();
    }, []),
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas === null || ctx === null || ctx === undefined) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const land = document.createElement('canvas');
    let painted = '';
    let raf = 0;
    let last = performance.now();
    let t = 0;
    let paletteFrame = 0;
    let pal = readTrafficPalette();

    const render = (now: number): void => {
      if (dragRef.current === undefined && now - last < FRAME_MS && now > last) {
        raf = window.requestAnimationFrame(render);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const moving = !pausedRef.current && !reduceMotion;
      if (moving) t += dt;
      if (paletteFrame++ % 30 === 0) pal = readTrafficPalette();

      const dpr = Math.min(2, window.devicePixelRatio > 0 ? window.devicePixelRatio : 1);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(200, Math.round(rect.width));
      const h = Math.max(200, Math.round(rect.height));
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      const glide = glideRef.current;
      if (glide !== undefined) {
        const zoom = viewRef.current.zoom;
        const near = reduceMotion || Math.abs(glide.zoom - zoom) < 0.004;
        const next = near ? glide.zoom : zoom + (glide.zoom - zoom) * (1 - Math.pow(0.00002, dt));
        viewRef.current = zoomAt(viewRef.current, next, glide.x, glide.y, w, h);
        if (near) glideRef.current = undefined;
      }
      const view = keepInside(viewRef.current, w, h);
      viewRef.current = view;
      // the whole world has nowhere to go, so a finger scrolls the page. Closer, it moves the map.
      canvas.style.touchAction = view.zoom > 1 ? 'none' : '';
      const scale = mapScale(w, h, view.zoom);
      const left = w / 2 - view.x * scale;
      const top = h / 2 - view.y * scale;
      const homeX = left + mapX(homeLon) * scale;
      const homeY = top + mapY(homeLat) * scale;

      // The land is painted again only after a move, a zoom, or another theme.
      const look = [w, h, dpr, left.toFixed(1), top.toFixed(1), scale.toFixed(1), pal.bg, pal.quic, pal.muted, pal.fg].join();
      if (look !== painted) {
        painted = look;
        paintLayer(land, w, h, dpr, (ctx) => {
          // A soft light around home
          const light = ctx.createRadialGradient(homeX, homeY, 0, homeX, homeY, Math.max(w, h) * 0.55);
          light.addColorStop(0, withAlpha(pal.quic, 13));
          light.addColorStop(1, withAlpha(pal.quic, 0));
          ctx.fillStyle = light;
          ctx.fillRect(0, 0, w, h);

          // The grid goes on past the map, to the edge of the picture
          ctx.strokeStyle = withAlpha(pal.fg, 5);
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          const cell = scale / 12;
          for (let x = left - Math.ceil(left / cell) * cell; x < w; x += cell) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
          }
          const equator = top + mapY(0) * scale;
          for (let y = equator - Math.ceil(equator / cell) * cell; y < h; y += cell) {
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
          }
          ctx.stroke();

          ctx.beginPath();
          ctx.rect(left, 0, scale, h);
          ctx.clip();
          ctx.beginPath();
          for (const ring of FLAT_LAND) {
            for (let i = 0; i < ring.length; i += 2) {
              const x = left + (ring[i] ?? 0) * scale;
              const y = top + (ring[i + 1] ?? 0) * scale;
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.closePath();
          }
          ctx.fillStyle = withAlpha(pal.muted, 17);
          ctx.fill();
          ctx.strokeStyle = withAlpha(pal.fg, 26);
          ctx.lineWidth = 0.7;
          ctx.stroke();
        });
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(land, 0, 0, w, h);

      ctx.lineCap = 'round';
      const pointer = dragRef.current?.moved === true ? undefined : pointerRef.current;
      drawRef.current({ ctx, w, h, left, top, scale, zoom: view.zoom, homeX, homeY, t, reduceMotion, pal, pointer });

      raf = visibleRef.current && (moving || glideRef.current !== undefined) ? window.requestAnimationFrame(render) : 0;
    };

    const start = (): void => {
      if (raf !== 0 || !visibleRef.current) return;
      last = performance.now() - FRAME_MS;
      raf = window.requestAnimationFrame(render);
    };
    wakeRef.current = start;
    const ro = new ResizeObserver(start);
    ro.observe(canvas);

    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const from = glideRef.current?.zoom ?? viewRef.current.zoom;
      glideRef.current = {
        zoom: Math.max(1, Math.min(CLOSEST, from * Math.exp(-e.deltaY * 0.0018))),
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
      start();
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    raf = window.requestAnimationFrame(render);
    return () => {
      ro.disconnect();
      canvas.removeEventListener('wheel', onWheel);
      window.cancelAnimationFrame(raf);
      raf = 0;
      wakeRef.current = undefined;
    };
  }, [homeLat, homeLon]);

  /** The finger that stays goes on moving the map from where it is. */
  const letGo = (e: PointerEvent<HTMLCanvasElement>): void => {
    touchRef.current.delete(e.pointerId);
    const [rest] = touchRef.current.values();
    dragRef.current = rest === undefined ? undefined : { ...rest, moved: true };
  };
  // a finger that is lifted leaves too, right after it went up
  const leave = (e: PointerEvent<HTMLCanvasElement>): void => {
    letGo(e);
    pointerRef.current = undefined;
    wakeRef.current?.();
  };

  return {
    canvasRef,
    wake,
    handlers: {
      onPointerDown: (e) => {
        touchRef.current.set(e.pointerId, place(e));
        // the second finger zooms: what it does is no click
        dragRef.current = { ...place(e), moved: touchRef.current.size > 1 };
        e.currentTarget.setPointerCapture(e.pointerId);
      },
      onPointerMove: (e) => {
        const now = place(e);
        pointerRef.current = now;
        const touch = touchRef.current;
        const [a, b] = [...touch.values()];
        if (touch.has(e.pointerId)) touch.set(e.pointerId, now);
        if (a !== undefined && b !== undefined) {
          const [c = a, d = b] = [...touch.values()];
          const { width, height } = e.currentTarget.getBoundingClientRect();
          const view = viewRef.current;
          const scale = mapScale(width, height, view.zoom);
          const wider = Math.hypot(c.x - d.x, c.y - d.y) / Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
          const x = (c.x + d.x) / 2;
          const y = (c.y + d.y) / 2;
          const held = { ...view, x: view.x - (x - (a.x + b.x) / 2) / scale, y: view.y - (y - (a.y + b.y) / 2) / scale };
          viewRef.current = zoomAt(held, view.zoom * wider, x, y, width, height);
          glideRef.current = undefined;
          wakeRef.current?.();
          return;
        }
        const drag = dragRef.current;
        if (drag !== undefined) {
          const dx = now.x - drag.x;
          const dy = now.y - drag.y;
          if (drag.moved || Math.hypot(dx, dy) > 3) {
            const { width, height } = e.currentTarget.getBoundingClientRect();
            const view = viewRef.current;
            const scale = mapScale(width, height, view.zoom);
            viewRef.current = keepInside({ ...view, x: view.x - dx / scale, y: view.y - dy / scale }, width, height);
            glideRef.current = undefined;
            dragRef.current = { ...now, moved: true };
          }
        }
        wakeRef.current?.();
      },
      onPointerUp: (e) => {
        const click = dragRef.current?.moved === false;
        letGo(e);
        if (click) onClick(place(e));
      },
      onPointerLeave: leave,
      onPointerCancel: leave,
    },
  };
}
