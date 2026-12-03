export interface Point {
  x: number;
  y: number;
}

const brandTokens = [
  '--cl-color-brand',
  '--cl-color-brand-foreground',
  '--cl-color-brand-subtle',
  '--cl-color-brand-border',
  '--cl-color-brand-alpha-100',
  '--cl-color-brand-alpha-200',
  '--cl-color-brand-alpha-300',
] as const;

const waveMs = 650;
const flipMs = 520;

export function brandWave(stage: HTMLElement, origin: Point, apply: () => void): () => void {
  const root = getComputedStyle(document.documentElement);
  const pinned = brandTokens.map(token => [token, root.getPropertyValue(token)] as const);
  const bounds = stage.getBoundingClientRect();
  const visible = [...stage.querySelectorAll<HTMLElement>('[data-brand-wave]')].filter(tile => {
    const rect = tile.getBoundingClientRect();
    return rect.right > bounds.left && rect.bottom > bounds.top && rect.left < bounds.right && rect.top < bounds.bottom;
  });
  const centers = visible.map(tile => {
    const rect = tile.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  });
  const delays = waveDelays(centers, origin, waveMs);

  for (const tile of visible) {
    for (const [token, value] of pinned) {
      tile.style.setProperty(token, value);
    }
  }
  apply();

  const unpin = (tile: HTMLElement) => {
    for (const [token] of pinned) {
      tile.style.removeProperty(token);
    }
  };
  const flips: Animation[] = [];
  const timers = visible.flatMap((tile, index) => {
    const center = centers[index] ?? origin;
    const length = Math.hypot(center.x - origin.x, center.y - origin.y) || 1;
    const axis = `${-(center.y - origin.y) / length}, ${(center.x - origin.x) / length}, 0`;
    const delay = delays[index] ?? 0;
    const depth = `perspective(${Math.max(tile.offsetWidth, tile.offsetHeight) * 4}px)`;
    return [
      window.setTimeout(() => {
        flips.push(
          tile.animate(
            [{ transform: `${depth} rotate3d(${axis}, 0deg)` }, { transform: `${depth} rotate3d(${axis}, 90deg)` }],
            { duration: flipMs / 2, easing: 'cubic-bezier(0.5, 0, 0.75, 0)' },
          ),
        );
      }, delay),
      window.setTimeout(
        () => {
          unpin(tile);
          flips.push(
            tile.animate(
              [{ transform: `${depth} rotate3d(${axis}, -90deg)` }, { transform: `${depth} rotate3d(${axis}, 0deg)` }],
              { duration: flipMs, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
            ),
          );
        },
        delay + flipMs / 2,
      ),
    ];
  });

  return () => {
    timers.forEach(timer => window.clearTimeout(timer));
    flips.forEach(flip => flip.cancel());
    visible.forEach(unpin);
  };
}

export function waveDelays(points: readonly Point[], origin: Point, duration: number): number[] {
  const distances = points.map(point => Math.hypot(point.x - origin.x, point.y - origin.y));
  const order = distances.map((_, index) => index).sort((a, b) => (distances[a] ?? 0) - (distances[b] ?? 0));
  const step = points.length > 1 ? duration / (points.length - 1) : 0;
  const delays = points.map(() => 0);
  order.forEach((index, rank) => {
    delays[index] = rank * step;
  });
  return delays;
}
