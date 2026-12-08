import { http, HttpResponse } from 'msw';
import { beforeEach } from 'vitest';
import { page } from 'vitest/browser';

import { worker } from './src/__tests__/feature/fake-fapi';

import './dist/styles.css';

const styles = document.createElement('style');
styles.textContent = `
  @font-face {
    font-family: 'Inter Visual';
    src: url('/fonts/InterVariable.woff2') format('woff2');
    font-style: normal;
    font-weight: 100 900;
  }
  :root {
    font-family: 'Inter Visual', sans-serif;
    background: light-dark(white, #171717);
    color: light-dark(black, white);
  }
  *, *::before, *::after {
    caret-color: transparent !important;
  }
  body {
    margin: 0;
    padding: 24px;
  }
`;
document.head.append(styles);

beforeEach(async () => {
  worker.use(
    http.get('https://img.clerk.com/static/:file', ({ params }) => fetch(`/provider-icons/${String(params.file)}`)),
    http.all('https://img.clerk.com/*', () => HttpResponse.error()),
  );
  await page.viewport(1280, 900);
  for (const weight of [400, 500, 600]) {
    const faces = await document.fonts.load(`${weight} 16px "Inter Visual"`);
    if (faces.length === 0) {
      throw new Error(`Inter Visual ${weight} failed to load`);
    }
  }
  await document.fonts.ready;
});
