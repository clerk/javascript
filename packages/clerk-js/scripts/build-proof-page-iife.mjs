import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

import { rspack } from '@rspack/core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgDir = path.resolve(__dirname, '..');
const entryPath = path.resolve(pkgDir, 'src/core/browserDeviceProofPage.iife.ts');
const outDir = path.resolve(pkgDir, 'dist');
const outFile = 'browser-device-binding-proof-page.iife.js';
const outPath = path.resolve(outDir, outFile);

const compiler = rspack({
  mode: 'production',
  context: pkgDir,
  entry: { proofPage: entryPath },
  devtool: false,
  target: ['web', 'es2020'],
  output: {
    path: outDir,
    filename: outFile,
    iife: true,
    clean: false,
  },
  resolve: {
    extensions: ['.ts', '.js'],
  },
  module: {
    rules: [
      {
        test: /\.ts$/,
        loader: 'builtin:swc-loader',
        options: {
          jsc: {
            parser: { syntax: 'typescript' },
            target: 'es2020',
          },
        },
      },
    ],
  },
  optimization: {
    minimize: true,
    moduleIds: 'deterministic',
    chunkIds: 'deterministic',
    splitChunks: false,
    runtimeChunk: false,
  },
  plugins: [new rspack.optimize.LimitChunkCountPlugin({ maxChunks: 1 })],
});

await new Promise((resolve, reject) => {
  compiler.run((err, stats) => {
    compiler.close(closeErr => {
      if (err) {
        reject(err);
        return;
      }
      if (closeErr) {
        reject(closeErr);
        return;
      }
      if (stats?.hasErrors()) {
        reject(new Error(stats.toString({ colors: false, errors: true })));
        return;
      }
      resolve(undefined);
    });
  });
});

const raw = fs.readFileSync(outPath);
const gzip = zlib.gzipSync(raw, { level: 9 });
const sha256 = createHash('sha256').update(raw).digest('hex');

console.log(
  JSON.stringify({
    output: path.relative(pkgDir, outPath),
    bytes: raw.length,
    gzipBytes: gzip.length,
    sha256,
  }),
);
