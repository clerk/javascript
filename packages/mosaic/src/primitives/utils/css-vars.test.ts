import type { MiddlewareState } from '@floating-ui/react';
import { describe, expect, it, vi } from 'vitest';

import { cssVars } from './css-vars';

// Build a minimal MiddlewareState mock for testing the middleware fn
function createMockState(
  overrides: {
    placement?: string;
    referenceWidth?: number;
    referenceHeight?: number;
    floatingWidth?: number;
    floatingHeight?: number;
    arrowX?: number;
    arrowY?: number;
    arrowElWidth?: number;
    arrowElHeight?: number;
    overflow?: { top: number; right: number; bottom: number; left: number };
  } = {},
): MiddlewareState {
  const {
    placement = 'bottom',
    referenceWidth = 100,
    referenceHeight = 40,
    floatingWidth = 200,
    floatingHeight = 150,
    arrowX,
    arrowY,
    arrowElWidth = 0,
    arrowElHeight = 0,
  } = overrides;

  const floating = document.createElement('div');
  vi.spyOn(floating.style, 'setProperty');
  if (arrowElWidth || arrowElHeight) {
    const arrowEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    arrowEl.setAttribute('data-side', 'bottom');
    Object.defineProperty(arrowEl, 'clientWidth', { value: arrowElWidth });
    Object.defineProperty(arrowEl, 'clientHeight', { value: arrowElHeight });
    floating.append(arrowEl);
  }

  return {
    placement,
    elements: {
      floating,
      reference: document.createElement('div'),
    },
    rects: {
      reference: { width: referenceWidth, height: referenceHeight, x: 0, y: 0 },
      floating: { width: floatingWidth, height: floatingHeight, x: 0, y: 0 },
    },
    middlewareData: {
      arrow: arrowX != null || arrowY != null ? { x: arrowX ?? 0, y: arrowY ?? 0, centerOffset: 0 } : {},
    },
    platform: {
      getElementRects: vi.fn(),
      getDimensions: vi.fn(),
      getClippingRect: vi.fn(() => ({
        width: 1024,
        height: 768,
        x: 0,
        y: 0,
      })),
      convertOffsetParentRelativeRectToViewportRelativeRect: vi.fn(({ rect }: { rect: unknown }) => rect),
    },
    x: 0,
    y: 0,
    initialPlacement: placement,
    strategy: 'absolute',
  } as MiddlewareState;
}

// Helper to extract setProperty calls into a map
function getVars(state: MiddlewareState): Map<string, string> {
  const style = state.elements.floating.style;
  const calls = (style.setProperty as ReturnType<typeof vi.fn>).mock.calls as [string, string][];
  return new Map(calls.map(([name, value]) => [name, value]));
}

describe('cssVars middleware', () => {
  it("has name 'cssVars'", () => {
    const mw = cssVars();
    expect(mw.name).toBe('cssVars');
  });

  describe('--cl-anchor-width and --cl-anchor-height', () => {
    it('sets anchor dimensions from reference rects', async () => {
      const mw = cssVars();
      const state = createMockState({
        referenceWidth: 120,
        referenceHeight: 36,
      });
      await mw.fn(state);

      const vars = getVars(state);
      expect(vars.get('--cl-anchor-width')).toBe('120px');
      expect(vars.get('--cl-anchor-height')).toBe('36px');
    });

    it('handles zero-size reference', async () => {
      const mw = cssVars();
      const state = createMockState({
        referenceWidth: 0,
        referenceHeight: 0,
      });
      await mw.fn(state);

      const vars = getVars(state);
      expect(vars.get('--cl-anchor-width')).toBe('0px');
      expect(vars.get('--cl-anchor-height')).toBe('0px');
    });
  });

  describe('--cl-available-width and --cl-available-height', () => {
    it('sets available dimensions as CSS vars', async () => {
      const mw = cssVars();
      const state = createMockState({
        floatingWidth: 200,
        floatingHeight: 150,
      });
      await mw.fn(state);

      const vars = getVars(state);
      // Values are set (exact numbers depend on detectOverflow's padding)
      expect(vars.has('--cl-available-width')).toBe(true);
      expect(vars.has('--cl-available-height')).toBe(true);
      expect(vars.get('--cl-available-width')).toMatch(/^\d+px$/);
      expect(vars.get('--cl-available-height')).toMatch(/^\d+px$/);
    });
  });

  describe('available size across the placement side', () => {
    it.each(['right', 'right-start', 'left-end'])(
      'gives the clipping height on %s, not the popup height, so a popup that shrank can grow back',
      async placement => {
        const state = createMockState({ placement, floatingHeight: 40 });
        await cssVars().fn(state);

        expect(getVars(state).get('--cl-available-height')).toBe('758px');
      },
    );

    it.each(['bottom', 'top-start'])('gives the clipping width on %s, not the popup width', async placement => {
      const state = createMockState({ placement, floatingWidth: 200 });
      await cssVars().fn(state);

      expect(getVars(state).get('--cl-available-width')).toBe('1014px');
    });
  });

  describe('--cl-transform-origin', () => {
    it('centers on anchor when no arrow (bottom)', async () => {
      const mw = cssVars({ sideOffset: 8 });
      // Reference: x=0, width=100 → center at 50. Floating: x=0.
      // transformX = 0 + 100/2 - 0 = 50
      const state = createMockState({
        placement: 'bottom',
        referenceWidth: 100,
      });
      await mw.fn(state);

      const vars = getVars(state);
      expect(vars.get('--cl-transform-origin')).toBe('50px -8px');
    });

    it('centers on anchor when no arrow (top)', async () => {
      const mw = cssVars({ sideOffset: 4 });
      const state = createMockState({
        placement: 'top',
        referenceWidth: 100,
      });
      await mw.fn(state);

      const vars = getVars(state);
      expect(vars.get('--cl-transform-origin')).toBe('50px calc(100% + 4px)');
    });

    it('centers on anchor when no arrow (left)', async () => {
      const mw = cssVars({ sideOffset: 6 });
      const state = createMockState({
        placement: 'left',
        referenceHeight: 40,
      });
      await mw.fn(state);

      const vars = getVars(state);
      // transformY = 0 + 40/2 - 0 = 20
      expect(vars.get('--cl-transform-origin')).toBe('calc(100% + 6px) 20px');
    });

    it('centers on anchor when no arrow (right)', async () => {
      const mw = cssVars({ sideOffset: 6 });
      const state = createMockState({
        placement: 'right',
        referenceHeight: 40,
      });
      await mw.fn(state);

      const vars = getVars(state);
      expect(vars.get('--cl-transform-origin')).toBe('-6px 20px');
    });

    it('handles alignment variants (e.g. bottom-start)', async () => {
      const mw = cssVars({ sideOffset: 4 });
      const state = createMockState({
        placement: 'bottom-start',
        referenceWidth: 100,
      });
      await mw.fn(state);

      const vars = getVars(state);
      // Side is still "bottom", centers on anchor
      expect(vars.get('--cl-transform-origin')).toBe('50px -4px');
    });

    it('uses arrow position when arrow is present', async () => {
      const mw = cssVars({ sideOffset: 4 });
      const state = createMockState({
        placement: 'bottom',
        arrowX: 50,
        arrowElWidth: 12,
      });
      await mw.fn(state);

      const vars = getVars(state);
      // transformX = arrowX + arrowWidth/2 = 50 + 6 = 56
      expect(vars.get('--cl-transform-origin')).toBe('56px -4px');
    });

    it('uses arrow Y position on left/right placement', async () => {
      const mw = cssVars({ sideOffset: 4 });
      const state = createMockState({
        placement: 'right',
        arrowY: 30,
        arrowElHeight: 10,
      });
      await mw.fn(state);

      const vars = getVars(state);
      // transformY = arrowY + arrowHeight/2 = 30 + 5 = 35
      expect(vars.get('--cl-transform-origin')).toBe('-4px 35px');
    });

    it('defaults sideOffset to 0 when not provided', async () => {
      const mw = cssVars();
      const state = createMockState({
        placement: 'bottom',
        referenceWidth: 100,
      });
      await mw.fn(state);

      const vars = getVars(state);
      expect(vars.get('--cl-transform-origin')).toBe('50px 0px');
    });
  });

  describe('--cl-anchor-origin', () => {
    it("keeps both axes of the anchor's center", async () => {
      const mw = cssVars({ sideOffset: 8 });
      const state = createMockState({
        placement: 'bottom',
        referenceWidth: 100,
        referenceHeight: 40,
      });
      await mw.fn(state);

      const vars = getVars(state);
      // Unlike --cl-transform-origin, the cross axis is the anchor's center (40/2), not
      // the floating element's own edge.
      expect(vars.get('--cl-anchor-origin')).toBe('50px 20px');
      expect(vars.get('--cl-transform-origin')).toBe('50px -8px');
    });

    it('is the same point on every side', async () => {
      const mw = cssVars({ sideOffset: 8 });

      for (const placement of ['top', 'bottom', 'left', 'right', 'bottom-end']) {
        const state = createMockState({ placement, referenceWidth: 100, referenceHeight: 40 });
        await mw.fn(state);
        expect(getVars(state).get('--cl-anchor-origin')).toBe('50px 20px');
      }
    });

    it('is relative to the floating element', async () => {
      const mw = cssVars();
      const state = createMockState({ referenceWidth: 100, referenceHeight: 40 });
      // Floating element positioned away from the anchor.
      (state as { x: number }).x = 30;
      (state as { y: number }).y = 60;
      await mw.fn(state);

      const vars = getVars(state);
      expect(vars.get('--cl-anchor-origin')).toBe('20px -40px');
    });

    it('ignores the arrow', async () => {
      const mw = cssVars({ sideOffset: 4 });
      const state = createMockState({
        placement: 'bottom',
        referenceWidth: 100,
        referenceHeight: 40,
        arrowX: 50,
        arrowElWidth: 12,
      });
      await mw.fn(state);

      const vars = getVars(state);
      // The arrow moves --cl-transform-origin but not the anchor's own center.
      expect(vars.get('--cl-transform-origin')).toBe('56px -4px');
      expect(vars.get('--cl-anchor-origin')).toBe('50px 20px');
    });
  });

  describe('return value', () => {
    it('returns empty object (no position changes)', async () => {
      const mw = cssVars();
      const state = createMockState();
      const result = await mw.fn(state);
      expect(result).toEqual({});
    });
  });

  describe('all six CSS vars are set', () => {
    it('sets exactly 6 CSS custom properties', async () => {
      const mw = cssVars({ sideOffset: 4 });
      const state = createMockState({ placement: 'bottom' });
      await mw.fn(state);

      const style = state.elements.floating.style;
      const calls = (style.setProperty as ReturnType<typeof vi.fn>).mock.calls as [string, string][];
      const varNames = calls.map(([name]) => name);

      expect(varNames).toEqual([
        '--cl-anchor-width',
        '--cl-anchor-height',
        '--cl-available-width',
        '--cl-available-height',
        '--cl-transform-origin',
        '--cl-anchor-origin',
      ]);
    });
  });

  it('uses the height an alignment middleware already settled on', async () => {
    const state = createMockState({ floatingHeight: 150 });
    state.middlewareData.alignSelectedItem = { availableHeight: 784 };

    await cssVars().fn(state);

    expect(getVars(state).get('--cl-available-height')).toBe('784px');
  });
});
