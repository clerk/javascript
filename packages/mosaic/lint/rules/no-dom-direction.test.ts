import { RuleTester } from 'oxlint/plugins-dev';

import plugin from '../plugin.ts';

const ruleTester = new RuleTester({ languageOptions: { parserOptions: { lang: 'tsx' } } });

ruleTester.run('no-dom-direction', plugin.rules['no-dom-direction'], {
  valid: [
    'type HTMLElement = { dir: string }; function read(value: HTMLElement) { return value.dir; }',
    'type CSSStyleDeclaration = { direction: string }; function read(value: CSSStyleDeclaration) { return value.direction; }',
    'import { useRef } from "react"; type HTMLElement = { dir: string }; const ref = useRef<HTMLElement>(null); ref.current?.dir;',
    'import { getComputedStyle } from "../business/utils"; getComputedStyle(value).direction;',
    'import { getComputedStyle } from "../../business/utils/dom"; getComputedStyle(value).direction;',

    'const direction = useContext(DirectionContext); readingDirectionKeys(direction);',
    'const state = { direction: "forward", dir: "rtl" }; void state.direction; void state.dir;',
    'function read(value: { dir: string }) { return value.dir; }',
    'const store = { getAttribute: key => key }; store.getAttribute("dir");',
    'function getComputedStyle() { return { direction: "forward" }; } getComputedStyle().direction;',
    'const window = { getComputedStyle: () => ({ direction: "forward" }) }; window.getComputedStyle().direction;',
    'getComputedStyle(element).display;',
    'const style = getComputedStyle(element); style.getPropertyValue("height");',
    'const { height } = window.getComputedStyle(element);',
    'document.body.dir = "rtl";',
    'document.body.setAttribute("dir", "rtl");',
    'function read(element: HTMLElement) { return element.getAttribute("aria-expanded"); }',
    'const cycle = cycle; cycle.dir;',
    'import { useRef } from "react"; const ref = useRef<{ dir: string }>(null); ref.current?.dir;',
    'function useRef() { return { current: { dir: "rtl" } }; } const ref = useRef(); ref.current.dir;',
    'const { height } = getComputedStyle(element); height.direction;',
    'let value = getComputedStyle(element); value = { direction: "forward" }; value.direction;',
    'const style = getComputedStyle(element); function read(style: { direction: string }) { return style.direction; }',
    'import { getComputedStyle } from "./business"; getComputedStyle().direction;',
  ].map(code => ({ code, filename: '/repo/packages/mosaic/src/primitives/example/example.tsx' })),
  invalid: [
    'getComputedStyle(element).direction;',
    'window.getComputedStyle(element)["direction"];',
    'globalThis.getComputedStyle(element)?.direction;',
    'const style = getComputedStyle(element); const alias = style; alias.direction;',
    'const { direction: readingDirection } = getComputedStyle(element);',
    'getComputedStyle(element).getPropertyValue("direction");',
    'import { getComputedStyle as readStyle } from "../utils/dom"; readStyle(element).direction;',
    'document.documentElement.dir;',
    'import React from "react"; const ref = React.useRef<HTMLDivElement | null>(null); ref.current?.getAttribute("dir");',
    'import { useRef as makeRef } from "react"; const ref = makeRef<HTMLElement>(null); ref.current?.dir;',
    '(event.target as HTMLElement).getAttribute("dir");',
    'document.body["dir"];',
    'const element = document.querySelector("table"); element?.getAttribute("dir");',
    'function read(element: HTMLTableElement | null) { return element?.dir; }',
    'function read(element: HTMLElement) { return element.getAttributeNode("dir")?.value; }',
    'function read(element: Element) { return element.ownerDocument.defaultView.getComputedStyle(element).direction; }',
    'function read(element: HTMLElement) { return element.style.direction; }',
    'const { dir } = document.body;',
  ].map(code => ({
    code,
    filename: '/repo/packages/mosaic/src/primitives/example/example.tsx',
    errors: [{ messageId: 'useContext' }],
  })),
});

ruleTester.run('no-dom-direction', plugin.rules['no-dom-direction'], {
  valid: [
    {
      filename: '/repo/packages/mosaic/src/primitives/utils/dom.ts',
      code: 'function read(getComputedStyle: (element: unknown) => { direction: string }) { return getComputedStyle(element).direction; }',
    },
  ],
  invalid: [
    {
      filename: '/repo/packages/mosaic/src/primitives/utils/dom.ts',
      code: 'export function getComputedStyle(element: Element) { return getWindow(element).getComputedStyle(element); } const style = getComputedStyle(element); style.direction;',
      errors: [{ messageId: 'useContext' }],
    },
  ],
});
