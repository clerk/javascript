import { contextExports } from './rules/context-exports.ts';
import { forwardRefParts } from './rules/forward-ref-parts.ts';
import { noDynamicMessageCatalogs } from './rules/no-dynamic-message-catalogs.ts';
import { noModelReactState } from './rules/no-model-react-state.ts';
import { noPhysicalProperties } from './rules/no-physical-properties.ts';
import { noProviderAlias } from './rules/no-provider-alias.ts';
import { noRawInvoke } from './rules/no-raw-invoke.ts';
import { noRenderClock } from './rules/no-render-clock.ts';
import { sharedFocusRing } from './rules/shared-focus-ring.ts';

export default {
  rules: {
    'context-exports': contextExports,
    'forward-ref-parts': forwardRefParts,
    'no-dynamic-message-catalogs': noDynamicMessageCatalogs,
    'no-model-react-state': noModelReactState,
    'no-physical-properties': noPhysicalProperties,
    'no-provider-alias': noProviderAlias,
    'no-raw-invoke': noRawInvoke,
    'no-render-clock': noRenderClock,
    'shared-focus-ring': sharedFocusRing,
  },
};
