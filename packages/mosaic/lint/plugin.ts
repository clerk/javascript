import { forwardRefParts } from './rules/forward-ref-parts.ts';
import { hoverNotActive } from './rules/hover-not-active.ts';
import { noContextMergeProvide } from './rules/no-context-merge-provide.ts';
import { noDynamicMessageCatalogs } from './rules/no-dynamic-message-catalogs.ts';
import { noManualMessageInterpolation } from './rules/no-manual-message-interpolation.ts';
import { noModelReactState } from './rules/no-model-react-state.ts';
import { noRawInvoke } from './rules/no-raw-invoke.ts';
import { noRenderClock } from './rules/no-render-clock.ts';
import { noStylexCreateOutsideStyles } from './rules/no-stylex-create-outside-styles.ts';
import { publicVisibilityProps } from './rules/public-visibility-props.ts';

export default {
  rules: {
    'forward-ref-parts': forwardRefParts,
    'hover-not-active': hoverNotActive,
    'no-context-merge-provide': noContextMergeProvide,
    'no-dynamic-message-catalogs': noDynamicMessageCatalogs,
    'no-manual-message-interpolation': noManualMessageInterpolation,
    'no-model-react-state': noModelReactState,
    'no-raw-invoke': noRawInvoke,
    'no-render-clock': noRenderClock,
    'no-stylex-create-outside-styles': noStylexCreateOutsideStyles,
    'public-visibility-props': publicVisibilityProps,
  },
};
