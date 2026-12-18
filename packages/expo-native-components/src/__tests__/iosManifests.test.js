import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, test } from 'vitest';

const packageRoot = path.resolve(__dirname, '../..');
const read = file => fs.readFileSync(path.join(packageRoot, file), 'utf8');

const podspec = read('ios/ClerkExpo.podspec');
const packageSwift = read('Package.swift');

describe('iOS manifests', () => {
  test('ships Package.swift for Swift Package Manager builds', () => {
    expect(JSON.parse(read('package.json')).files).toContain('Package.swift');
  });

  test('Package.swift pins the same clerk-ios version as the podspec', () => {
    const podspecVersion = podspec.match(/clerk_ios_version = '([^']+)'/)[1];
    expect(packageSwift).toContain(
      `.package(url: "https://github.com/clerk/clerk-ios.git", exact: "${podspecVersion}")`,
    );
  });

  test('Package.swift links the clerk-ios products the podspec links', () => {
    const products = podspec
      .match(/products: \[([^\]]+)\]/)[1]
      .match(/'[^']+'/g)
      .map(p => p.slice(1, -1));
    for (const product of products) {
      expect(packageSwift).toContain(`.product(name: "${product}", package: "clerk-ios")`);
    }
  });

  test('Package.swift targets the same minimum iOS version as the podspec', () => {
    const podspecMajor = podspec.match(/:ios => '(\d+)\.0'/)[1];
    expect(packageSwift).toContain(`.iOS(.v${podspecMajor})`);
  });
});
