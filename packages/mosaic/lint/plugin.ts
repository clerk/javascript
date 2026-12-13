import { contextExports } from './rules/context-exports.ts';
import { forwardRefParts } from './rules/forward-ref-parts.ts';
import { hoverActivePrecedence } from './rules/hover-active-precedence.ts';
import { noDynamicMessageCatalogs } from './rules/no-dynamic-message-catalogs.ts';
import { noModelReactState } from './rules/no-model-react-state.ts';
import { noProviderAlias } from './rules/no-provider-alias.ts';
import { noRawInvoke } from './rules/no-raw-invoke.ts';
import { noRenderClock } from './rules/no-render-clock.ts';

export default {
  rules: {
    'context-exports': contextExports,
    'forward-ref-parts': forwardRefParts,
    'hover-active-precedence': hoverActivePrecedence,
    'no-dynamic-message-catalogs': noDynamicMessageCatalogs,
    'no-model-react-state': noModelReactState,
    'no-provider-alias': noProviderAlias,
    'no-raw-invoke': noRawInvoke,
    'no-render-clock': noRenderClock,
  },
};
