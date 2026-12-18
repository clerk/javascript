import type { ComponentDoc } from '../../docs-schema';
import type { MosaicComponentProps } from '../../props';
import type { CardActionsProps, CardBannerProps, CardProps } from './card';

export default {
  name: 'Card',
  description:
    'The surface a flow renders on: media, header, message slot, content, actions and footer, signed with "Secured by Clerk". Rendered as the content of a `Dialog.Popup`, the title and description name the dialog and the card carries its close button in the corner.',
  useFor: [
    'the surface a sign-in, sign-up or profile screen renders on',
    'the content of a dialog, with a title, description and actions',
    'a form-level error above a form, with `Card.Banner`',
  ],
  keywords: ['card', 'panel', 'surface', 'container', 'dialog content', 'header', 'actions', 'footer'],
  practices: [
    {
      do: true,
      text: 'Pass `renderBranding` from the host, such as `displayConfig.branded`, on a connected surface.',
    },
    {
      do: true,
      text: "Keep `Card.Banner` rendered with `role='alert'` and pass it the message, or nothing. It collapses while empty, so the live region is in place before the message arrives.",
    },
    {
      do: false,
      text: 'Add a close button to a card in a dialog. `Card.Root` renders one in its corner when the dialog shows it.',
    },
    { do: false, text: 'Pass `id` to `Card.Title` or `Card.Description` in a dialog. The dialog owns both ids.' },
  ],
  parts: {
    'Card.Root': {
      description:
        'The surface. Draws the card treatment only when it is the outermost card in its dialog and not `flush`. Appends the branding when `renderBranding`.',
      slot: 'cl-card-root',
      props: {
        elevation: {
          type: "'card' | 'flush' | 'overlay'",
          doc: '`card`, `flush` or `overlay`. Inside a `Dialog` it defaults to `overlay`.',
          default: "'card'",
        },
        size: {
          type: "'md' | 'lg'",
          doc: 'Width. `lg` is for forms that need the room, like a tag input, and lays out `Card.Actions` at `row-end` by default.',
          default: "'md'",
        },
        density: {
          type: "'default' | 'relaxed'",
          doc: 'The space around the parts. `relaxed` is for a whole-page card, like sign-in. It centers every `Card.Header` and `Card.Footer`, enlarges the title, makes inputs and buttons inside `lg`, and stacks `Card.Actions` in a `column` by default.',
          default: "'default'",
        },
        align: {
          type: "'start' | 'center'",
          doc: 'Aligns every `Card.Header` and `Card.Footer`. A `relaxed` card is always `center`.',
          default: "'start'",
        },
        renderBranding: {
          type: 'boolean',
          doc: 'Signs the foot of the card with "Secured by Clerk".',
          default: 'true',
        },
      },
    },
    'Card.Header': {
      description:
        'Holds the title and description in `cl-card-header-content`. Inside a dialog with `showCloseButton`, keeps its title clear of the corner close button unless `Card.Media` is above it.',
      slot: 'cl-card-header',
    },
    'Card.Media': { description: 'An icon or image above the header, always centered.', slot: 'cl-card-media' },
    'Card.Title': {
      description: 'An `h2`. In a dialog, on the active flow step, takes the id the popup is labelled by.',
      slot: 'cl-card-title',
    },
    'Card.Description': {
      description: 'A `p`. In a dialog, on the active flow step, takes the id the popup is described by.',
      slot: 'cl-card-description',
    },
    'Card.Banner': {
      description:
        'A message slot between the header and the content. Expands into a `Banner` while its children hold a message and collapses when they are empty.',
      slot: 'cl-card-banner',
      props: { color: { type: "BannerRootProps['color']", doc: 'The banner color.', default: "'neutral'" } },
    },
    'Card.Content': { description: 'The body.', slot: 'cl-card-content' },
    'Card.Actions': {
      description:
        "The card's buttons. In `column` and `row` they default to `fullWidth`; in `row-end` they keep their own width. Carries `data-layout`.",
      slot: 'cl-card-actions',
      props: {
        showDivider: {
          type: 'boolean',
          doc: 'Draws a full-width line above the actions and sets `data-divider`.',
          default: 'true on the outer card in a fixed-height dialog, false otherwise',
        },
        layout: {
          type: "'column' | 'row' | 'row-end'",
          doc: 'How the buttons lay out.',
          default: "'row', 'column' in a `relaxed` card, or 'row-end' in a `lg` card",
        },
      },
    },
    'Card.Footer': {
      description:
        'Secondary text or links below the actions. `Text` inside defaults to `xs` and `foreground-secondary`. Buttons inside default to `fullWidth`, except a `link` button, which stays in its line of text. Carries `data-elevation`.',
      slot: 'cl-card-footer',
    },
  },
  exports: {
    CardContext: {
      description:
        'Sets default props for every `Card.Root` inside it. A prop set on the card wins. A card nested in a card, or opened in a `Dialog` or `Popover`, does not inherit them.',
    },
  },
  playground: {
    part: 'Card.Root',
    defaults: {
      children: [
        {
          __element: 'Card.Header',
          children: [
            { __element: 'Card.Title', children: 'Delete project' },
            { __element: 'Card.Description', children: 'This removes the project and its data.' },
          ],
        },
        {
          __element: 'Card.Actions',
          children: [
            { __element: 'Button', props: { variant: 'outline', color: 'neutral' }, children: 'Cancel' },
            { __element: 'Button', props: { color: 'negative' }, children: 'Delete' },
          ],
        },
      ],
    },
  },
  examples: [
    {
      title: 'A card with a form error',
      code: `
<Card.Root renderBranding={renderBranding}>
  <Card.Header>
    <Card.Title>{m.title}</Card.Title>
    <Card.Description>{m.description}</Card.Description>
  </Card.Header>
  <Card.Banner role='alert' color='negative'>
    {form.error}
  </Card.Banner>
  <Card.Content>…</Card.Content>
  <Card.Actions>…</Card.Actions>
  <Card.Footer>…</Card.Footer>
</Card.Root>
`,
    },
  ],
  related: ['Dialog', 'Banner', 'Flow', 'Branding'],
} satisfies ComponentDoc<{
  'Card.Root': CardProps;
  'Card.Header': MosaicComponentProps<'div'>;
  'Card.Media': MosaicComponentProps<'div'>;
  'Card.Title': MosaicComponentProps<'h2'>;
  'Card.Description': MosaicComponentProps<'p'>;
  'Card.Banner': CardBannerProps;
  'Card.Content': MosaicComponentProps<'div'>;
  'Card.Actions': CardActionsProps;
  'Card.Footer': MosaicComponentProps<'div'>;
}>;
