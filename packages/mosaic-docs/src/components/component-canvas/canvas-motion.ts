export interface Motion {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface Velocity {
  vx: number;
  vy: number;
}

export interface Size {
  width: number;
  height: number;
}

// The time constant of iOS scroll deceleration, so a throw coasts the way a flick on a phone does.
const settleMs = 325;

export function glide(motion: Motion, drift: Velocity, dt: number): Motion {
  const decay = Math.exp(-dt / settleMs);
  const coast = settleMs * (1 - decay);
  return {
    x: motion.x + drift.vx * dt + (motion.vx - drift.vx) * coast,
    y: motion.y + drift.vy * dt + (motion.vy - drift.vy) * coast,
    vx: drift.vx + (motion.vx - drift.vx) * decay,
    vy: drift.vy + (motion.vy - drift.vy) * decay,
  };
}

export function wrap(value: number, size: number): number {
  return ((value % size) + size) % size || 0;
}

export function copiesFor(viewport: Size, chunk: Size): { columns: number; rows: number } {
  if (chunk.width <= 0 || chunk.height <= 0) {
    return { columns: 1, rows: 1 };
  }
  return {
    columns: Math.ceil(viewport.width / chunk.width + 1.5),
    rows: Math.ceil(viewport.height / chunk.height) + 2,
  };
}

export function steer(drift: Velocity, toward: Velocity): Velocity {
  const length = Math.hypot(toward.vx, toward.vy);
  if (length === 0) {
    return drift;
  }
  const speed = Math.hypot(drift.vx, drift.vy) / length;
  return { vx: toward.vx * speed, vy: toward.vy * speed };
}

export function entrance(seed: number): { delay: number; duration: number } {
  const spread = (multiplier: number) => ((((seed + 1) * multiplier) % 1) + 1) % 1;
  return { delay: Math.round(spread(0.618034) * 700), duration: Math.round(800 + spread(0.754878) * 1000) };
}
