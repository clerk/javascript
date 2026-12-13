import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, test } from 'vitest';

const packageRoot = path.resolve(__dirname, '../..');
const read = (file: string) => fs.readFileSync(path.join(packageRoot, file), 'utf8');

describe('iOS manifests', () => {
  test('ships Package.swift for Swift Package Manager builds', () => {
    expect(JSON.parse(read('package.json')).files).toContain('Package.swift');
  });

  test('Package.swift links the frameworks the podspec links', () => {
    const frameworks = read('ios/ClerkExpoBiometrics.podspec')
      .match(/s\.frameworks = (.+)/)![1]
      .match(/'[^']+'/g)!
      .map(name => name.slice(1, -1));
    const linked = [...read('Package.swift').matchAll(/\.linkedFramework\("([^"]+)"\)/g)].map(match => match[1]);
    expect(linked.sort()).toEqual(frameworks.sort());
  });
});
