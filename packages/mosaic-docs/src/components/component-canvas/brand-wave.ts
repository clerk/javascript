export interface Point {
  x: number;
  y: number;
}

const waveMs = 650;
const flipMs = 520;

export function brandWave(stage: HTMLElement, origin: Point, brand: string | null): () => void {
  const bounds = stage.getBoundingClientRect();
  const tiles = [...stage.querySelectorAll<HTMLElement>('[data-brand-wave]')].map(element => ({
    element,
    rect: element.getBoundingClientRect(),
  }));
  const visible = tiles.filter(
    ({ rect }) =>
      rect.right > bounds.left && rect.bottom > bounds.top && rect.left < bounds.right && rect.top < bounds.bottom,
  );
  if (brand) {
    stage.dataset.brand = brand;
  } else {
    delete stage.dataset.brand;
  }
  tiles.filter(tile => !visible.includes(tile)).forEach(({ element }) => paint(element, brand));
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    visible.forEach(({ element }) => paint(element, brand));
    return () => {};
  }

  const delays = waveDelays(
    visible.map(({ rect }) => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })),
    origin,
    waveMs,
  );
  const flips = visible.map(({ element, rect }, index) => {
    const dx = rect.left + rect.width / 2 - origin.x;
    const dy = rect.top + rect.height / 2 - origin.y;
    const length = Math.hypot(dx, dy) || 1;
    const turn = (deg: number) =>
      `perspective(${Math.max(rect.width, rect.height) * 4}px) rotate3d(${-dy / length}, ${dx / length}, 0, ${deg}deg)`;
    const out = element.animate([{ transform: turn(0) }, { transform: turn(90) }], {
      duration: flipMs / 2,
      delay: delays[index],
      easing: 'cubic-bezier(0.5, 0, 0.75, 0)',
      fill: 'forwards',
    });
    let back: Animation | undefined;
    out.finished.then(
      () => {
        paint(element, brand);
        back = element.animate([{ transform: turn(-90) }, { transform: turn(0) }], {
          duration: flipMs,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        });
        out.cancel();
      },
      () => {},
    );
    return () => {
      out.cancel();
      back?.cancel();
      paint(element, brand);
    };
  });

  return () => flips.forEach(finish => finish());
}

export function paintBrand(element: HTMLElement | null) {
  const stage = element?.closest<HTMLElement>('[data-brand-stage]');
  if (element && stage?.dataset.brand) {
    paint(element, stage.dataset.brand);
  }
}

function paint(element: HTMLElement, brand: string | null | undefined) {
  if (brand) {
    element.style.setProperty('--cl-color-brand', brand);
    element.style.setProperty('--cl-color-brand-foreground', 'oklch(1 0 0)');
  } else {
    element.style.removeProperty('--cl-color-brand');
    element.style.removeProperty('--cl-color-brand-foreground');
  }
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
