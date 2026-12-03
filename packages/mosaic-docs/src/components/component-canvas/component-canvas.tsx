'use client';

import { inertProps } from '@clerk/shared/inert';
import NextLink from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { paintBrand } from './brand-wave';
import { canvasColumns, canvasLayout } from './canvas-layout';
import { copiesFor, entrance, glide, type Motion, steer, type Velocity, wrap } from './canvas-motion';
import { canvasTiles } from './canvas-tiles';

const drift: Velocity = { vx: -0.014, vy: -0.007 };
const still: Velocity = { vx: 0, vy: 0 };
const dragThreshold = 4;
// A release this long after the last move is a stop, not a throw.
const throwWindowMs = 80;

export function ComponentCanvas({ className }: { className?: string }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const chunkRef = useRef<HTMLDivElement>(null);
  const shieldRef = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<{ columns: number; rows: number } | null>(null);
  const copies = measured ?? { columns: 1, rows: 1 };

  useEffect(() => {
    const viewport = viewportRef.current;
    const layer = layerRef.current;
    const chunk = chunkRef.current;
    const shield = shieldRef.current;
    if (!viewport || !layer || !chunk || !shield) {
      return;
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let size = { width: 0, height: 0 };
    let motion: Motion = { x: 0, y: 0, vx: 0, vy: 0 };
    let pointer: { id: number; x: number; y: number; t: number } | null = null;
    let dragged = false;
    let heading = drift;
    let frame = 0;
    let last = 0;

    const render = () => {
      if (size.width === 0) {
        return;
      }
      const x = wrap(motion.x, size.width) - size.width;
      const y = wrap(motion.y, size.height * 2) - size.height * 2;
      layer.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    };

    const tick = (now: number) => {
      const dt = Math.min(now - last, 50);
      last = now;
      if (!pointer) {
        motion = glide(motion, reducedMotion.matches ? still : heading, dt);
      }
      render();
      frame = requestAnimationFrame(tick);
    };

    const start = () => {
      if (frame === 0) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };

    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };

    const measure = () => {
      size = { width: chunk.offsetWidth, height: chunk.offsetHeight };
      const next = copiesFor({ width: viewport.clientWidth, height: viewport.clientHeight }, size);
      setMeasured(current =>
        current && current.columns === next.columns && current.rows === next.rows ? current : next,
      );
      render();
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) {
        return;
      }
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, t: event.timeStamp };
      dragged = false;
      motion = { ...motion, vx: 0, vy: 0 };
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!pointer || event.pointerId !== pointer.id) {
        return;
      }
      const dx = event.clientX - pointer.x;
      const dy = event.clientY - pointer.y;
      if (!dragged) {
        if (Math.hypot(dx, dy) < dragThreshold) {
          return;
        }
        dragged = true;
        viewport.setPointerCapture(event.pointerId);
        shield.hidden = false;
      }
      const dt = Math.max(event.timeStamp - pointer.t, 1);
      motion = {
        x: motion.x + dx,
        y: motion.y + dy,
        vx: motion.vx * 0.2 + (dx / dt) * 0.8,
        vy: motion.vy * 0.2 + (dy / dt) * 0.8,
      };
      pointer = { id: pointer.id, x: event.clientX, y: event.clientY, t: event.timeStamp };
    };

    const onPointerUp = (event: PointerEvent) => {
      if (!pointer || event.pointerId !== pointer.id) {
        return;
      }
      if (dragged) {
        heading = steer(heading, motion);
      }
      const thrown = event.timeStamp - pointer.t < throwWindowMs && !reducedMotion.matches;
      if (!thrown) {
        motion = { ...motion, vx: 0, vy: 0 };
      }
      pointer = null;
      shield.hidden = true;
    };

    const onClick = (event: MouseEvent) => {
      if (dragged) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    const resize = new ResizeObserver(measure);
    resize.observe(viewport);
    resize.observe(chunk);

    const visibility = new IntersectionObserver(([entry]) => (entry?.isIntersecting ? start() : stop()));
    visibility.observe(viewport);

    viewport.addEventListener('pointerdown', onPointerDown);
    viewport.addEventListener('pointermove', onPointerMove);
    viewport.addEventListener('pointerup', onPointerUp);
    viewport.addEventListener('pointercancel', onPointerUp);
    viewport.addEventListener('click', onClick, { capture: true });

    return () => {
      stop();
      resize.disconnect();
      visibility.disconnect();
      viewport.removeEventListener('pointerdown', onPointerDown);
      viewport.removeEventListener('pointermove', onPointerMove);
      viewport.removeEventListener('pointerup', onPointerUp);
      viewport.removeEventListener('pointercancel', onPointerUp);
      viewport.removeEventListener('click', onClick, { capture: true });
    };
  }, []);

  const chunks = Array.from({ length: copies.rows * copies.columns }, (_, index) => index);

  return (
    <div
      ref={viewportRef}
      aria-hidden
      data-brand-stage
      data-pending={measured ? undefined : ''}
      className={`group/canvas cursor-grab touch-pan-y select-none overflow-hidden ${className ?? ''}`}
    >
      <div
        ref={layerRef}
        className='grid w-max will-change-transform'
        style={{ gridTemplateColumns: `repeat(${copies.columns}, max-content)` }}
      >
        {chunks.map(index => (
          <div
            key={index}
            ref={index === 0 ? chunkRef : undefined}
            className='grid grid-flow-dense auto-rows-[5rem] gap-2 p-1'
            style={{
              gridTemplateColumns: `repeat(${canvasColumns}, 5rem)`,
              translate: Math.floor(index / copies.columns) % 2 === 1 ? '-50% 0' : undefined,
            }}
          >
            {canvasLayout.map((tile, order) => {
              const { delay, duration } = entrance(index * canvasLayout.length + order);
              return (
                <NextLink
                  key={tile.slug}
                  href={`/docs/components/${tile.slug}`}
                  tabIndex={-1}
                  draggable={false}
                  ref={'brand' in tile ? paintBrand : undefined}
                  data-brand-wave={'brand' in tile ? '' : undefined}
                  style={{
                    gridColumn: `span ${tile.columns}`,
                    gridRow: `span ${tile.rows}`,
                    animationDelay: `${delay}ms`,
                    animationDuration: `${duration}ms`,
                  }}
                  className='animate-canvas-tile-in group-data-pending/canvas:[animation-play-state:paused] border-border bg-background group/tile relative flex flex-col overflow-hidden rounded-2xl border shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-[translate,box-shadow,border-color] duration-300 ease-out hover:-translate-y-0.5 hover:shadow-[0_12px_32px_-12px_rgb(0_0_0/0.18)] motion-reduce:animate-none motion-reduce:transition-none'
                >
                  <span className='text-muted-foreground group-hover/tile:text-foreground px-4 pt-3 font-mono text-xs transition-colors'>
                    {canvasTiles[tile.slug].name}
                  </span>
                  <div
                    {...inertProps(true)}
                    className='flex flex-1 items-center justify-center px-4 pb-4 pt-2'
                  >
                    {canvasTiles[tile.slug].demo}
                  </div>
                </NextLink>
              );
            })}
          </div>
        ))}
      </div>
      <div
        ref={shieldRef}
        hidden
        className='absolute inset-0 cursor-grabbing'
      />
    </div>
  );
}
