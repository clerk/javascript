import { defaultContextOwnership } from './rules/default-context-ownership.ts';
import { contextExports } from './rules/context-exports.ts';
import { forwardRefParts } from './rules/forward-ref-parts.ts';
import { noClassnameClobber } from './rules/no-classname-clobber.ts';
import { noDomDirection } from './rules/no-dom-direction.ts';
import { noDynamicMessageCatalogs } from './rules/no-dynamic-message-catalogs.ts';
import { noFeatureTestDelays } from './rules/no-feature-test-delays.ts';
import { noModelReactState } from './rules/no-model-react-state.ts';
import { noPhysicalProperties } from './rules/no-physical-properties.ts';
import { noProviderAlias } from './rules/no-provider-alias.ts';
import { noRawInvoke } from './rules/no-raw-invoke.ts';
import { noRenderClock } from './rules/no-render-clock.ts';
import { noUnlocalizedJsx } from './rules/no-unlocalized-jsx.ts';
import { sharedFocusRing } from './rules/shared-focus-ring.ts';
import { useStyleTokens } from './rules/use-style-tokens.ts';
import { xstyleLast } from './rules/xstyle-last.ts';
import { stylexCreateFile } from './rules/stylex-create-file.ts';

import { stableContextValues } from './rules/stable-context-values.ts';

export default {
  rules: {
    'stable-context-values': stableContextValues,
    'default-context-ownership': defaultContextOwnership,
    'context-exports': contextExports,
    'forward-ref-parts': forwardRefParts,
    'no-classname-clobber': noClassnameClobber,
    'no-dom-direction': noDomDirection,
    'no-dynamic-message-catalogs': noDynamicMessageCatalogs,
    'no-feature-test-delays': noFeatureTestDelays,
    'no-model-react-state': noModelReactState,
    'no-physical-properties': noPhysicalProperties,
    'no-provider-alias': noProviderAlias,
    'no-raw-invoke': noRawInvoke,
    'no-render-clock': noRenderClock,
    'no-unlocalized-jsx': noUnlocalizedJsx,
    'shared-focus-ring': sharedFocusRing,
    'use-style-tokens': useStyleTokens,
    'xstyle-last': xstyleLast,
    'stylex-create-file': stylexCreateFile,
  },
};
