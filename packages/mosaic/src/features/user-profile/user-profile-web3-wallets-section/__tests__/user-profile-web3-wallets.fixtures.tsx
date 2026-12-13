import type { Web3Strategy } from '@clerk/shared/types';

import type { FakeFapiSeed } from '../../../../__tests__/feature/fake-fapi';
import { fapiClient, fapiEnvironment, fapiSession, fapiUser } from '../../../../__tests__/feature/fapi';
import type { UserJSON } from '../../../../__tests__/feature/wire';

export function web3Environment(firstFactors: readonly Web3Strategy[]) {
  const base = fapiEnvironment();
  return fapiEnvironment({
    user_settings: {
      attributes: {
        ...base.user_settings.attributes,
        web3_wallet: {
          ...base.user_settings.attributes.web3_wallet,
          enabled: true,
          used_for_first_factor: true,
          first_factors: [...firstFactors],
        },
      },
    },
  });
}

export function signedInWallets(
  firstFactors: readonly Web3Strategy[],
  user: Partial<UserJSON> = {},
  overrides: FakeFapiSeed = {},
): FakeFapiSeed {
  return {
    environment: web3Environment(firstFactors),
    client: fapiClient([fapiSession({ id: 'sess_1', user: fapiUser({ id: 'user_1', ...user }) })]),
    ...overrides,
  };
}
