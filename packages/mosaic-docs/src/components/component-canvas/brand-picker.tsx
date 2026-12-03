'use client';

import { useEffect, useState } from 'react';

const brands = [
  { name: 'Default', value: null },
  { name: 'Blue', value: 'oklch(0.56 0.2 262)' },
  { name: 'Purple', value: 'oklch(0.55 0.23 295)' },
  { name: 'Green', value: 'oklch(0.6 0.16 152)' },
] as const;

type Brand = (typeof brands)[number];

export function BrandPicker({ className }: { className?: string }) {
  const [brand, setBrand] = useState<Brand>(brands[0]);

  useEffect(() => {
    if (!brand.value) {
      return;
    }
    const root = document.documentElement.style;
    root.setProperty('--cl-color-brand', brand.value);
    root.setProperty('--cl-color-brand-foreground', 'oklch(1 0 0)');
    return () => {
      root.removeProperty('--cl-color-brand');
      root.removeProperty('--cl-color-brand-foreground');
    };
  }, [brand]);

  return (
    <fieldset
      className={`bg-background/40 flex min-w-0 items-center gap-1.5 rounded-full p-1.5 shadow-[0_0_0_1px_light-dark(rgb(0_0_0/0.08),rgb(255_255_255/0.1)),0_1px_1px_rgb(0_0_0/0.04),0_2px_4px_-1px_rgb(0_0_0/0.06),0_8px_16px_-4px_rgb(0_0_0/0.08),0_24px_48px_-12px_rgb(0_0_0/0.16),inset_0_1px_0_light-dark(rgb(255_255_255/0.6),rgb(255_255_255/0.06))] backdrop-blur-xl backdrop-saturate-150 ${className ?? ''}`}
    >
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
            onChange={() => setBrand(option)}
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
