import type { ComponentDoc } from '../../docs-schema';
import type {
  PanelBodyProps,
  PanelFooterProps,
  PanelRootProps,
  PanelSectionsProps,
  PanelStepProps,
  PanelStepsProps,
  PanelTitleProps,
} from './panel';

export default {
  name: 'Panel',
  description:
    'A page of content: a body with a title and its sections, then a footer of actions. `Panel.Steps` moves between a page and its sub-pages. Inside a `Profile.ContentPanel` the body scrolls and the footer stays pinned below it. `Panel.Context` holds a ref to the title element, to move focus to it.',
  useFor: [
    'a page of settings with a title and sections',
    'a page inside a `Profile`',
    'a page with actions pinned below its content',
    'a page that opens sub-pages with a back button',
    'focusing the page title after navigation, with `Panel.Context`',
  ],
  keywords: ['panel', 'page', 'page title', 'sections', 'settings page', 'sub-page', 'footer', 'back button'],
  practices: [
    { do: true, text: 'Put `Panel.Title` and the content in `Panel.Body`, and actions in `Panel.Footer` after it.' },
    { do: true, text: 'Put each `Section` inside `Panel.Sections`, so its heading is one level below the title.' },
    {
      do: true,
      text: 'For sub-pages, render one `Panel.Step` per page in `Panel.Steps`, and give each sub-page a `back`. Keep the open step in the URL.',
    },
    {
      do: false,
      text: 'Render your own heading for a `Profile.ContentPanel` page. Use `Panel.Title`: it is the page title there, and on compact layouts it opens the navigation.',
    },
    {
      do: false,
      text: 'Switch sub-pages with a conditional or your own `Flow`. `Panel.Steps` swaps them in place and focuses the new title.',
    },
  ],
  parts: {
    'Panel.Root': {
      description: 'A `div` that holds the title ref for `Panel.Context`.',
      slot: 'cl-panel',
      props: {
        back: {
          type: '{ label: string; onClick: () => void; disabled?: boolean }',
          doc: 'Puts a back button above `Panel.Title`, read as "Back to {label}".',
        },
      },
    },
    'Panel.Body': {
      description: 'The page content. Inside a `Profile.ContentPanel` it is the scrolling area.',
      slot: 'cl-panel-body',
    },
    'Panel.Title': {
      description:
        "A `2xl` `Heading` at the current level that takes focus when its step opens. In a `Profile.ContentPanel` it is the page title, and on compact layouts the navigation's trigger.",
      slot: 'cl-panel-title',
    },
    'Panel.Sections': {
      description: 'A `div` that sets the heading level one deeper for its children.',
      slot: 'cl-panel-sections',
    },
    'Panel.Footer': {
      description: 'Actions after the body. Inside a `Profile.ContentPanel` it stays pinned below the scrolling body.',
      slot: 'cl-panel-footer',
    },
    'Panel.Steps': {
      description:
        'Shows the `Panel.Step` whose `ids` hold `value`, without a transition. Carries `data-value`, and `data-transitioning` while a step you animate is leaving.',
      props: {
        value: { type: 'string', doc: 'The open step. Matches a `Panel.Step` id.' },
        direction: {
          type: 'FlowDirection',
          doc: '`1` forward or `-1` back, for a step transition you add. Each step gets it as `--cl-flow-transition-direction`.',
          default: '1',
        },
      },
      slot: 'cl-panel-steps',
    },
    'Panel.Step': {
      description:
        'One page or sub-page in `Panel.Steps`. To fade or slide steps, style `[data-starting-style]` and `[data-ending-style]` with `xstyle`; the leaving step stays mounted until its transition ends. `data-open` and `data-closed` mark its state.',
      slot: 'cl-panel-step',
      props: { ids: { type: 'readonly string[]', doc: 'The `Panel.Steps` values it shows for.' } },
    },
  },
  examples: [
    {
      title: 'A page',
      code: `
<Panel.Root>
  <Panel.Body>
    <Panel.Title>Account</Panel.Title>
    <Panel.Sections>
      <Section.Root>…</Section.Root>
    </Panel.Sections>
  </Panel.Body>
  <Panel.Footer>
    <Button>Save</Button>
  </Panel.Footer>
</Panel.Root>
`,
    },
    {
      title: 'A page with a sub-page',
      code: `
<Panel.Steps value={subPage ?? 'page'}>
  <Panel.Step ids={['page']}>
    <SecurityPanel onManagePasskeys={() => setSubPage('passkeys')} />
  </Panel.Step>
  <Panel.Step ids={['passkeys']}>
    <Panel.Root back={{ label: 'Security', onClick: () => setSubPage(null) }}>
      <Panel.Body>
        <Panel.Title>Passkeys</Panel.Title>
        …
      </Panel.Body>
    </Panel.Root>
  </Panel.Step>
</Panel.Steps>
`,
    },
  ],
  related: ['Profile', 'Section', 'Heading', 'Flow'],
  exports: {
    'Panel.Context': {
      description:
        'Holds `titleRef`, the `Panel.Title` element, to move focus to it. `null` outside a `Panel.Root`. Read it with `useContext`.',
    },
  },
} satisfies ComponentDoc<{
  'Panel.Root': PanelRootProps;
  'Panel.Body': PanelBodyProps;
  'Panel.Title': PanelTitleProps;
  'Panel.Sections': PanelSectionsProps;
  'Panel.Footer': PanelFooterProps;
  'Panel.Steps': PanelStepsProps;
  'Panel.Step': PanelStepProps;
}>;
