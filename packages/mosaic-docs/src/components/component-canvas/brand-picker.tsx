'use client';

import { type ChangeEvent, useEffect, useRef, useState } from 'react';

import { brandWave } from './brand-wave';

const brands = [
  { name: 'Default', value: null },
  { name: 'Blue', value: 'oklch(0.56 0.2 262)' },
  { name: 'Purple', value: 'oklch(0.55 0.23 295)' },
  { name: 'Green', value: 'oklch(0.6 0.16 152)' },
] as const;

type Brand = (typeof brands)[number];

export function BrandPicker({ className }: { className?: string }) {
  const [brand, setBrand] = useState<Brand>(brands[0]);
  const cancelWave = useRef<() => void>(() => {});

  useEffect(
    () => () => {
      cancelWave.current();
      applyBrand(brands[0]);
    },
    [],
  );

  const select = (next: Brand, event: ChangeEvent<HTMLInputElement>) => {
    setBrand(next);
    cancelWave.current();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      applyBrand(next);
      return;
    }
    const swatch = event.currentTarget.parentElement?.getBoundingClientRect();
    const origin = swatch ? { x: swatch.left + swatch.width / 2, y: swatch.top + swatch.height / 2 } : { x: 0, y: 0 };
    const stage = document.querySelector<HTMLElement>('[data-brand-stage]');
    if (!stage) {
      applyBrand(next);
      return;
    }
    cancelWave.current = brandWave(stage, origin, () => applyBrand(next));
  };

  return (
    <fieldset className={`glass flex min-w-0 items-center gap-1.5 rounded-full p-1.5 ${className ?? ''}`}>
      <legend className='sr-only'>Brand color</legend>
      {brands.map(option => (
        <label
          key={option.name}
          style={{ background: option.value ?? undefined }}
          className={`bg-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-foreground relative grid size-6 cursor-pointer place-items-center rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)] transition-transform duration-150 ease-out active:scale-90 ${option.value ? 'text-white' : 'text-background'}`}
        >
          <input
            type='radio'
            name='brand'
            aria-label={option.name}
            checked={option === brand}
            onChange={event => select(option, event)}
            className='peer sr-only'
          />
          <svg
            viewBox='0 0 16 16'
            aria-hidden
            className='hidden size-3.5 peer-checked:block'
          >
            <path
              d='M3.5 8.5l3 3 6-7'
              fill='none'
              stroke='currentColor'
              strokeWidth='2'
              strokeLinecap='round'
              strokeLinejoin='round'
            />
          </svg>
        </label>
      ))}
    </fieldset>
  );
}

function applyBrand(brand: Brand) {
  const root = document.documentElement.style;
  if (brand.value) {
    root.setProperty('--cl-color-brand', brand.value);
    root.setProperty('--cl-color-brand-foreground', 'oklch(1 0 0)');
  } else {
    root.removeProperty('--cl-color-brand');
    root.removeProperty('--cl-color-brand-foreground');
  }
}
