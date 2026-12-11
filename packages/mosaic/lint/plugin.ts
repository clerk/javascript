import { forwardRefParts } from './rules/forward-ref-parts.ts';
import { noDynamicMessageCatalogs } from './rules/no-dynamic-message-catalogs.ts';
import { noInternalContextExport } from './rules/no-internal-context-export.ts';
import { noModelReactState } from './rules/no-model-react-state.ts';
import { noProviderAlias } from './rules/no-provider-alias.ts';
import { noRawInvoke } from './rules/no-raw-invoke.ts';
import { noRenderClock } from './rules/no-render-clock.ts';

export default {
  rules: {
    'forward-ref-parts': forwardRefParts,
    'no-dynamic-message-catalogs': noDynamicMessageCatalogs,
    'no-internal-context-export': noInternalContextExport,
    'no-model-react-state': noModelReactState,
    'no-provider-alias': noProviderAlias,
    'no-raw-invoke': noRawInvoke,
    'no-render-clock': noRenderClock,
  },
};
