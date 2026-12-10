import type { ComponentDoc } from '../../docs-schema';
import type {
  BannerActionsProps,
  BannerContentProps,
  BannerDescriptionProps,
  BannerLabelProps,
  BannerRootProps,
} from './banner';

export default {
  name: 'Banner',
  description:
    'A tinted strip with a status message inside content: info, warning, error or success. `Banner.Root` draws the icon for its `color`.',
  useFor: [
    'an inline notice inside content: info, warning, error or success',
    'a warning before a risky setting',
    'a success or error message on a page',
    'a notice with buttons to act on it, such as retry, upgrade or dismiss',
  ],
  keywords: ['banner', 'alert', 'notice', 'callout', 'message', 'warning', 'error', 'success', 'info'],
  practices: [
    {
      do: true,
      text: "Pass `role='status'`, or `role='alert'` for an error, when the banner appears in response to something the user did. `Banner.Root` sets no role.",
    },
    { do: false, text: 'Use it for a form-level error on a card. Use `Card.Banner` instead.' },
    { do: false, text: 'Render an icon yourself. The root picks one for its `color`.' },
    {
      do: true,
      text: 'Wrap the label in `Banner.Content` when the banner has a description or actions, and put buttons in `Banner.Actions` after it. A label alone needs no wrapper.',
    },
  ],
  parts: {
    'Banner.Root': {
      description:
        'The strip, with the icon (`cl-banner-icon`) and a wrapping row (`cl-banner-body`) around its children. Renders a `div`.',
      slot: 'cl-banner-root',
      props: {
        color: { type: 'BannerColor', doc: '`neutral`, `warning`, `negative` or `positive`.', default: "'neutral'" },
      },
    },
    'Banner.Content': {
      description: 'Stacks the label and description. Takes the free width beside the actions. Renders a `div`.',
      slot: 'cl-banner-content',
    },
    'Banner.Label': {
      description: "The headline, as a `p`. Carries the root's `data-color`.",
      slot: 'cl-banner-label',
    },
    'Banner.Description': {
      description: "Supporting copy, as a `p`. Carries the root's `data-color`.",
      slot: 'cl-banner-description',
    },
    'Banner.Actions': {
      description:
        'Buttons beside the content, 4px apart. They wrap under the content when the row runs out of room. Buttons inside default to `size="xs"`, `variant="outline"` and `color="neutral"`. Renders a `div`.',
      slot: 'cl-banner-actions',
    },
  },
  examples: [
    {
      title: 'An error',
      code: `
<Banner.Root color='negative' role='alert'>
  <Banner.Content>
    <Banner.Label>{m.paymentFailed}</Banner.Label>
    <Banner.Description>{m.renewNow}</Banner.Description>
  </Banner.Content>
</Banner.Root>
`,
    },
    {
      title: 'With actions',
      code: `
<Banner.Root color='warning'>
  <Banner.Content>
    <Banner.Label>{m.trialEnding}</Banner.Label>
    <Banner.Description>{m.addPaymentMethod}</Banner.Description>
  </Banner.Content>
  <Banner.Actions>
    <Button onClick={dismiss}>{m.dismiss}</Button>
    <Button color='primary' variant='filled' onClick={upgrade}>{m.upgrade}</Button>
  </Banner.Actions>
</Banner.Root>
`,
    },
  ],
  related: ['Card', 'Badge'],
} satisfies ComponentDoc<{
  'Banner.Root': BannerRootProps;
  'Banner.Content': BannerContentProps;
  'Banner.Label': BannerLabelProps;
  'Banner.Description': BannerDescriptionProps;
  'Banner.Actions': BannerActionsProps;
}>;
