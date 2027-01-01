# @clerk/mosaic

## 0.25.0

### Minor Changes

- Export `SignIn` and its `SignInProps` type from `@clerk/nextjs/preview` and `@clerk/react/preview`. ([#11416](https://github.com/clerk/javascript/pull/11416)) by [@austincalvelage](https://github.com/austincalvelage)

  It works with these settings:
  - Identifiers: email address and username
  - First factors: password, email code and SMS code
  - Social connections, including custom ones
  - Second factors: authenticator app, SMS code, email code and backup code
  - Password reset by email code or SMS code, and the check for a new device
  - Session tasks: choose an organization, reset password and set up two-step verification
  - Sign-up modes: public, restricted and waitlist

  Keep the existing `<SignIn />` if your app uses any of these, which the preview doesn't support yet:
  - A phone number as an identifier
  - Passkeys or email links, as a first or second factor
  - Enterprise connections or Web3 wallets
  - Invitation or sign-in token links, which carry `__clerk_ticket`
  - Sign-in and sign-up in one flow. The existing `<SignIn />` does this when `signInUrl` is a path in your app and `signUpUrl` isn't set, unless sign-up is restricted.
  - The Pages Router or a `basePath`, with Next.js

  A Protect challenge during sign-in shows in the existing Clerk UI, so keep that UI loaded if you use Protect.

  From `@clerk/nextjs/preview`, it uses path routing under the `path` you pass, so it needs a catch-all route there. Render it from that route's `layout.tsx`, with a `page.tsx` that renders nothing.

  ```tsx
  // app/sign-in/layout.tsx
  'use client';

  import { SignIn, UIProvider } from '@clerk/nextjs/preview';

  export default function Layout() {
    return (
      <UIProvider>
        <SignIn path='/sign-in' />
      </UIProvider>
    );
  }

  // app/sign-in/[[...sign-in]]/page.tsx
  export default function Page() {
    return null;
  }
  ```

  From `@clerk/react/preview`, it keeps the open screen in memory by default, so the URL does not change. Pass `routing='path'` and `path` to keep the open screen in the URL's pathname.

### Patch Changes

- The code cards in `<SignUp />` and the sign-in flow wait for the code to be sent before checking a code typed while it sends, with Continue pending. Before, Clerk refused that code with "You need to send a verification code before attempting to verify." If the send fails, its error shows and the code isn't checked. ([#11409](https://github.com/clerk/javascript/pull/11409)) by [@austincalvelage](https://github.com/austincalvelage)

- `<TaskResetPassword />` keeps its card on screen, with Sign out pending, until signing out takes the user to the next page. Before, the card emptied before the page changed. The form is disabled while signing out, and Sign out stays available while the card asks the user to verify their identity. ([#11400](https://github.com/clerk/javascript/pull/11400)) by [@austincalvelage](https://github.com/austincalvelage)

- `<TaskChooseOrganization />` keeps its card on screen, with the clicked control pending, until choosing or creating an organization, or signing out, takes the user to the next page. Before, the card emptied before the page changed, and submitting the create form again while the page was leaving could create a second organization. ([#11393](https://github.com/clerk/javascript/pull/11393)) by [@austincalvelage](https://github.com/austincalvelage)

- `<TaskSetupMFA />` keeps its card on screen, with the button pending, while Continue or Sign out takes the user to the next page. Before, Sign out emptied the card before the page changed. The card's other buttons are disabled while signing out. ([#11405](https://github.com/clerk/javascript/pull/11405)) by [@austincalvelage](https://github.com/austincalvelage)

- `<SignUp />` shows the two-step verification task in its card when the new session needs it, as the existing `<SignUp />` does. Before, it sent the user to the sign-in page's task route. ([#11408](https://github.com/clerk/javascript/pull/11408)) by [@austincalvelage](https://github.com/austincalvelage)

- Keep the last screen of Clerk's new UI components up, with its button pending, until the next page opens. Before, the card went blank while a slow page loaded. ([#11419](https://github.com/clerk/javascript/pull/11419)) by [@austincalvelage](https://github.com/austincalvelage)

- Escape now returns focus to the submenu trigger. Combobox and Autocomplete now update or clear `aria-activedescendant` as results change. ([#11415](https://github.com/clerk/javascript/pull/11415)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`4114322`](https://github.com/clerk/javascript/commit/4114322767bf8e54c46ee2dc8bd9c3b4c1069c21)]:
  - @clerk/shared@4.55.1

## 0.24.0

### Minor Changes

- **Breaking:** Avatars now fill `Combobox.Media`, `Entity.Media`, `Item.Media`, `Menu.Media`, `Radio.Media`, `Section.Media` and `Select.Media` by default. Explicit avatar props still win. ([#11373](https://github.com/clerk/javascript/pull/11373)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before                                                    | After                                                                     |
  | --------------------------------------------------------- | ------------------------------------------------------------------------- |
  | `<Avatar.Root size="fit" />`                              | `<Avatar.Root />`                                                         |
  | `<Avatar.Root />` using the default medium size           | `<Avatar.Root size="md" />`                                               |
  | Defaults inherited from an outer `AvatarContext.Provider` | Set those props on the avatar or move the provider inside the media slot. |

  Find affected slots with `git grep -nE '<(Combobox|Entity|Item|Menu|Radio|Section|Select)\.Media'`.

- **Breaking:** `Card.Actions` now shows a divider by default on the outer card in a fixed-height dialog. To keep the previous appearance, set `showDivider={false}`. ([#11403](https://github.com/clerk/javascript/pull/11403)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before           | After                                |
  | ---------------- | ------------------------------------ |
  | `<Card.Actions>` | `<Card.Actions showDivider={false}>` |

  Find affected cards with `git grep -n '<Card.Actions'` and check for a surrounding `Dialog.Popup` with a `height` prop.

- Use `Chart.useZoom` to zoom line and bar charts horizontally, share a range across charts and control it from your own buttons or range picker. Add `Chart.Overview` to pan through the full series. ([#11390](https://github.com/clerk/javascript/pull/11390)) by [@alexcarpenter](https://github.com/alexcarpenter)

### Patch Changes

- Use `<Card.Actions showDivider>` to draw a subtle, full-width line above the actions. The divider is hidden by default. ([#11396](https://github.com/clerk/javascript/pull/11396)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Select menus that open over the trigger now fade in and out without scaling, keeping the selected value in place. ([#11394](https://github.com/clerk/javascript/pull/11394)) by [@alexcarpenter](https://github.com/alexcarpenter)

## 0.23.0

### Minor Changes

- Add `Span` from `@clerk/mosaic/components/span` to change the color of inline text while keeping the surrounding font size, weight, and line height. ([#11368](https://github.com/clerk/javascript/pull/11368)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Add `maxSelected` to `Select` with `multiple`. Once that many values are selected, the unselected items are disabled until one is removed, and `Select.SelectAll` is disabled while selecting every item would pass the limit. A value above the limit is kept. ([#11190](https://github.com/clerk/javascript/pull/11190)) by [@alexcarpenter](https://github.com/alexcarpenter)

  Disabled `Select` items can now be reached with the arrow keys, as with Base UI, but still can't be selected. Typing to jump to an item skips disabled items.

- Set `animation="none"` on `Flow.Root` to switch steps without the built-in transitions. The transition data attributes remain available for custom CSS. Existing flows keep the default `scale` animation. ([#11321](https://github.com/clerk/javascript/pull/11321)) by [@alexcarpenter](https://github.com/alexcarpenter)

- **Breaking:** `InputGroup.Root` now takes size defaults from `InputGroupContext`, with explicit props taking priority. Relaxed cards continue to size groups as `lg`; otherwise groups default to `md`. It no longer inherits size from an outer `InputContext`, so nested groups reset their inputs instead of carrying outer defaults through. ([#11327](https://github.com/clerk/javascript/pull/11327)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before                                   | After                                                                 |
  | ---------------------------------------- | --------------------------------------------------------------------- |
  | `InputContext` supplies the group's size | Use `InputGroupContext` or set `size` on `InputGroup.Root` explicitly |

  Find affected usage with `rg 'InputContext|InputGroup.Root'`.

- Add `Textarea` from `@clerk/mosaic/components/textarea` for multiline fields that grow and shrink with their content. Set `rows` to control the minimum height. ([#11324](https://github.com/clerk/javascript/pull/11324)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Compose `Select.Media` and the new `Select.Value` inside `Select.Trigger` to show an icon, image, or avatar alongside the selected label or placeholder. ([#11369](https://github.com/clerk/javascript/pull/11369)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Set `height` on `Dialog.Popup` to keep a card dialog steady across steps. On screens narrower than `40rem`, the card fills the available height. Long content scrolls between the header and actions. ([#11335](https://github.com/clerk/javascript/pull/11335)) by [@alexcarpenter](https://github.com/alexcarpenter)

- **Breaking:** `IconFrame` now uses the theme foreground color by default. Monochrome logos stay the same color when a parent row changes color on hover. ([#11369](https://github.com/clerk/javascript/pull/11369)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before                                          | After                                                                                                                |
  | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
  | `<IconFrame>` inherited its parent's text color | Use `<IconFrame>` for the theme foreground or set `color: inherit` on `.cl-icon-frame` to keep the previous behavior |

  Find affected frames with `git grep -n '<IconFrame'`.

### Patch Changes

- Disabled `Menu` items and `Autocomplete` options are now reachable with the arrow keys, so keyboard and screen reader users can find them. They still cannot be activated or selected, and `Menu` typeahead still skips disabled items. ([#11191](https://github.com/clerk/javascript/pull/11191)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Fix the prop and component JSDoc in `@clerk/mosaic/ui` to match how each component behaves. For example, `hidePersonal` on `<OrganizationList />` and `<OrganizationSwitcher />` now says it hides the personal account, and redirect props now say where they fall back to when unset. ([#11274](https://github.com/clerk/javascript/pull/11274)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Match the font weight of the value in `Select.Trigger` to the item labels in the dropdown. ([#11371](https://github.com/clerk/javascript/pull/11371)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Fix 1Password not offering to save a one-time password when adding an authenticator app in `<UserProfile />`. ([#11364](https://github.com/clerk/javascript/pull/11364)) by [@dmoerner](https://github.com/dmoerner)

- Localize shared component defaults for copying, closing dialogs, pagination, step indicators, phone search, tag removal, avatar overflow, confirmations, pending buttons, combobox clearing, and toast regions. Explicit labels supplied by the application still take precedence. ([#11311](https://github.com/clerk/javascript/pull/11311)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Swipe down to dismiss compact dialogs when outside dismissal is enabled. Keep focused fields visible above the mobile keyboard. ([#11336](https://github.com/clerk/javascript/pull/11336)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Fix the pressed background of Item and SwitcherItem rows being overridden by the hover background. ([#11358](https://github.com/clerk/javascript/pull/11358)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Keep context values stable in menu indicators, tables, avatar uploads, profiles and the account switcher to avoid unnecessary context updates when their inputs have not changed. ([#11326](https://github.com/clerk/javascript/pull/11326)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Respect localization and overrides for user profile panel headings, billing controls and accessible labels, security Add buttons, and the action bar's Clear selection label. ([#11311](https://github.com/clerk/javascript/pull/11311)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Switch rounding now follows the full-radius token, and phone-input flag sizing follows the base text-size token when those tokens are customized. ([#11315](https://github.com/clerk/javascript/pull/11315)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`5b98fda`](https://github.com/clerk/javascript/commit/5b98fda365ef48bfa095b07ea533d42ff588b9f6), [`f456c70`](https://github.com/clerk/javascript/commit/f456c708923b3d58b2cb808f85d9643544fede9b), [`7f2f818`](https://github.com/clerk/javascript/commit/7f2f818e99d72db30b0924af492bbed07825c3ea)]:
  - @clerk/shared@4.55.0

## 0.22.0

### Minor Changes

- **Breaking:** Keep the chart tooltip off the selected bar or point on a narrow chart. Below a 416px plot it used to pin to the top left of the chart, over whatever was selected there. It now sits beside the selection wherever either side has room, and otherwise above the plot, or below it without room above. `data-side` can now be `top`. ([#11322](https://github.com/clerk/javascript/pull/11322)) by [@austincalvelage](https://github.com/austincalvelage)

  `pinned` loses its `'auto'` value, which was the default. TypeScript flags it.

  | Before           | After                                                                                                  |
  | ---------------- | ------------------------------------------------------------------------------------------------------ |
  | `pinned='auto'`  | Remove the prop                                                                                        |
  | `pinned`         | No change. Pins to the top left at any width                                                           |
  | `pinned={false}` | Now the default. A tooltip that fits on neither side goes above the plot instead of over the selection |

  Find usages with `git grep -n "pinned='auto'"`.

- Add a styled `LineChart` at `@clerk/mosaic/components/chart`. `LineChart.Root` takes the same rows, category key and series as `BarChart.Root`. With no children it draws the legend, a dotted grid, one line per series, both axes and a tooltip with one row per series. ([#11322](https://github.com/clerk/javascript/pull/11322)) by [@austincalvelage](https://github.com/austincalvelage)

  ```tsx
  import { LineChart, type LineChartSeries } from '@clerk/mosaic/components/chart';

  const series: LineChartSeries<Row>[] = [
    { key: 'retention', label: 'Retention', color: 1, value: row => row.retention },
    { key: 'goal', label: 'Goal', color: 'var(--cl-color-foreground-secondary)', dashed: true, value: row => row.goal },
  ];

  <LineChart.Root
    aria-label='Weekly retention'
    data={rows}
    index={row => row.week}
    series={series}
  />;
  ```

  A `null`, `undefined` or non-finite value leaves a gap, and `0` is drawn. A dot marks a value with no neighbour and the end of a line that stops before the last period. `dashed` dashes a line and its swatch. The first series paints on top.

  Children set the layout, as on the bar chart. For a sparkline, render `LineChart.Lines` alone in `LineChart.Plot`, at any `height`. Its children replace the zero line and the lines, so mapping only the lines leaves the zero line out:

  ```tsx
  <LineChart.Root
    aria-label='Calls over the last 30 days'
    data={rows}
    index={getDay}
    series={series}
    height={24}
  >
    <LineChart.Plot>
      <LineChart.Lines>
        {lines =>
          lines.map(line => (
            <LineChart.Line
              key={line.key}
              line={line}
            />
          ))
        }
      </LineChart.Lines>
    </LineChart.Plot>
  </LineChart.Root>
  ```

  Its styles ship in `@clerk/mosaic/chart.css`, beside the bar chart's. The headless `Chart` primitive gains `Chart.useLineChart`, `Chart.Lines`, `Chart.Line` and `Chart.Dot`.

- Add a `--cl-font-family-mono` token for monospace text, defaulting to the system monospace stack. Setup keys, setup URIs and backup codes now use it, so characters like `O` and `0` or `l` and `1` are easy to tell apart. Override the token to use your own monospace font. ([#11212](https://github.com/clerk/javascript/pull/11212)) by [@prestonwebdev](https://github.com/prestonwebdev)

- Add `modePriority` to the combined `Switcher`. With `modePriority='user'` and an organization active, the switcher leads with the account: the trigger shows the account's avatar badged with the organization's and names the account over the organization, and the popup header shows the account with the organization's avatar beside its name. The default, `'organization'`, still leads with the organization. ([#11123](https://github.com/clerk/javascript/pull/11123)) by [@andrewtam](https://github.com/andrewtam)

  With `showTriggerLabel={false}` the trigger's avatar keeps its badge under either priority. Before, the organization's avatar stood alone, without the account's.

  The popup header leading with an organization now shows the account's avatar beside the organization's name, in `.cl-switcher-header-title-badge`, instead of as a badge on the organization's avatar.

  The trigger's second line is themed through `.cl-switcher-trigger-content` and `.cl-switcher-trigger-description`, and the header's organization mark through `.cl-switcher-header-title-badge`. `Switcher.Trigger` takes a `description`, `Switcher.Header` a `titleBadge`, and `Switcher.BadgedAvatar` a `shape`.

- Keep the member's role whole in the `Switcher` popup header: a long email now truncates before the role instead of cutting it off, and hovering the line shows it in full. `Switcher.Header` takes a node as its `description`, such as a `MiddleTruncate`. ([#11123](https://github.com/clerk/javascript/pull/11123)) by [@andrewtam](https://github.com/andrewtam)

- **Breaking:** A `Switcher.Trigger` with no `name` no longer draws its own focus ring. Its avatar draws it instead, so set `focusRing` on the avatar when composing one yourself. `UserButton`, `OrganizationSwitcher` and `Switcher` already do. ([#11123](https://github.com/clerk/javascript/pull/11123)) by [@andrewtam](https://github.com/andrewtam)

  | Before                                                      | After                                                                 |
  | ----------------------------------------------------------- | --------------------------------------------------------------------- |
  | `<Switcher.Trigger avatar={<Switcher.Avatar … />} />`       | `<Switcher.Trigger avatar={<Switcher.Avatar … focusRing />} />`       |
  | `<Switcher.Trigger avatar={<Switcher.BadgedAvatar … />} />` | `<Switcher.Trigger avatar={<Switcher.BadgedAvatar … focusRing />} />` |

  A custom `avatar` node takes no `focusRing`, so its trigger shows no focus indicator. Use `Switcher.Avatar`, or draw the node's own ring under `.cl-switcher-trigger:focus-visible`.

  Find usages with `git grep -n '@clerk/mosaic/components/switcher'` and check each `Trigger` that passes no `name`.

- **Breaking:** The full `Switcher` trigger has a second line beneath the name, and the plan moves onto it as text instead of sitting beside the name as a badge. Leading with the organization, the line reads the account's name and then the plan, as in `Alice Smith · Pro`. With `modePriority='user'` it reads the organization and then its plan, as in `Acme · Pro`. The condensed trigger, `UserButton` and `OrganizationSwitcher` keep the badge and show no second line. ([#11123](https://github.com/clerk/javascript/pull/11123)) by [@andrewtam](https://github.com/andrewtam)

  | Before                                                   | After                                                       |
  | -------------------------------------------------------- | ----------------------------------------------------------- |
  | `.cl-switcher-trigger [data-badge-id]` on a full trigger | `.cl-switcher-trigger-description`                          |
  | `<Switcher />` with the plan as a badge                  | `<Switcher triggerVariant='condensed' />` to keep the badge |

  Find usages with `git grep -n -E 'cl-switcher-trigger.*(data-badge-id|cl-badge)'`.

- **Breaking:** Table keyboard navigation and tree-row expansion now follow `DirectionProvider`, defaulting to left-to-right without a provider. DOM `dir` attributes and CSS `direction` no longer select the keyboard direction. ([#11318](https://github.com/clerk/javascript/pull/11318)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before                                               | After                                                                                                |
  | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
  | A table inherits `dir="rtl"` or CSS `direction: rtl` | Wrap the table with `<DirectionProvider direction="rtl">`, or use `<MosaicProvider direction="rtl">` |

  Find affected tables with `git grep -n -E 'Table\.Root|dir=.*rtl|direction:.*rtl'` and check whether their reading direction comes from a provider.

### Patch Changes

- Use the themed keyboard focus outline for linked badges, toast notifications, and the Solana wallet discovery link. ([#11319](https://github.com/clerk/javascript/pull/11319)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Keep long labels within tabs and segmented controls, allow action bars and steppers to reflow in narrow layouts, and prevent long data labels and unbroken message text from overflowing their containers. ([#11314](https://github.com/clerk/javascript/pull/11314)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Keep the chart cursor on a period without values. Hovering it or reaching it with the keyboard now shows the cursor and highlights its X label, with no tooltip. Screen readers hear its name, such as `Feb, No values for this period`. Before, the cursor disappeared and the announcement named no period. `onSelectionChange` still reports null there. The headless chart object gains `currentCategory`. ([#11322](https://github.com/clerk/javascript/pull/11322)) by [@austincalvelage](https://github.com/austincalvelage)

- Widen the bar chart's Y axis from 44px to 48px, so a `100%` label fits. A chart tooltip with only a heading no longer has a minimum width, so it fits beside the selection on narrower charts. ([#11322](https://github.com/clerk/javascript/pull/11322)) by [@austincalvelage](https://github.com/austincalvelage)

- Keep selected radio indicators centered in right-to-left layouts. ([#11334](https://github.com/clerk/javascript/pull/11334)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Show the loading screen between the bot protection check and the enterprise connection chooser in sign-up. Before, a "Something went wrong" screen or the chooser from an earlier visit could flash first. With path routing, the browser's Back now returns from that chooser to the form in one press. ([#11333](https://github.com/clerk/javascript/pull/11333)) by [@clark-the-agent](https://github.com/apps/clark-the-agent)

- Remove the underline from switcher and menu items rendered as links. ([#11284](https://github.com/clerk/javascript/pull/11284)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`aa6097e`](https://github.com/clerk/javascript/commit/aa6097e1141a22035992db31ed7422c5c8fb6fdd), [`a85523d`](https://github.com/clerk/javascript/commit/a85523d33da058c5c7349e784f578b78ffee002c), [`8ba7dc6`](https://github.com/clerk/javascript/commit/8ba7dc6616e0fcc6963ce20a050b9b03adf5fc4e)]:
  - @clerk/shared@4.54.0

## 0.21.0

### Minor Changes

- Add an `elevation` prop to `SignUp`, `Waitlist`, `CreateOrganization`, `OrganizationList`, `OAuthConsent`, `OAuthDeviceVerification`, `TaskChooseOrganization`, `TaskResetPassword` and `TaskSetupMFA`. `'card'`, the default, draws the card's border and shadow. `'flush'` removes them so the component blends into the page. The prop's type is exported as `CardElevationProps` from `@clerk/mosaic/components/card`. ([#11267](https://github.com/clerk/javascript/pull/11267)) by [@alexcarpenter](https://github.com/alexcarpenter)

  ```tsx
  <SignUp elevation='flush' />
  ```

- Export `useContextProps` and `Provider` from `@clerk/mosaic`, so your own components can take default props from a context the way Mosaic's do. ([#11270](https://github.com/clerk/javascript/pull/11270)) by [@alexcarpenter](https://github.com/alexcarpenter)

- **Breaking:** Remove four read hooks and two context value types. ([#11126](https://github.com/clerk/javascript/pull/11126)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before                     | After                                   |
  | -------------------------- | --------------------------------------- |
  | `useHeadingLevel()`        | `React.useContext(HeadingLevelContext)` |
  | `useDirection()`           | `React.useContext(DirectionContext)`    |
  | `Flow.useFlowStepActive()` | No replacement                          |
  | `Panel.usePanelTitle()`    | No replacement                          |
  | `DialogContextValue`       | No replacement                          |
  | `DrawerContextValue`       | No replacement                          |

  Find usages with `git grep -nE 'useHeadingLevel|useDirection|useFlowStepActive|usePanelTitle|DialogContextValue|DrawerContextValue'`.

  `Card.Title`, `Card.Description` and `Panel.Title` still give up their ids inside an exiting `Flow.Step`. To focus a panel's title, pass a `ref` to `Panel.Title`.

  A part rendered outside its root now throws `Must be rendered inside <Root>.`, naming the root.

  Export default-props contexts for `Button`, `Card`, `Checkbox`, `Badge`, `ProviderButtonGroup`, `Avatar` and `Radio.Item` (`ButtonContext`, `CardContext`, and so on). `InputContext` now accepts any `Input` prop. Props set on the component win.

  The nearest provider now wins for inputs in an `InputGroup`: the group's size and `ghost` variant override an outer `InputContext`, and a nested `InputGroup.Root` without a `size` takes its parent group's size. An input in a `Popover` or `Dialog` opened from an `InputGroup` no longer takes the group's size, variant, disabled or invalid state, and an avatar or text in one no longer takes the size, shape or styles of an `AvatarGroup` or `Card.Footer` it is opened from.

- Add a `strategy` prop to `PortalProvider`. Set `strategy="fixed"` so anchored overlays below it (Select, Popover, Menu, Tooltip, Combobox, Autocomplete and anchored toasts) position with `position: fixed` and are no longer clipped when the portal container sits inside an `overflow: hidden` ancestor. Modals that `Switcher` opens, such as invite members, keep the strategy too. The default stays `'absolute'`. ([#11278](https://github.com/clerk/javascript/pull/11278)) by [@alexcarpenter](https://github.com/alexcarpenter)

### Patch Changes

- Updated dependencies [[`a3a471b`](https://github.com/clerk/javascript/commit/a3a471b2738ab449f554f3e9cd62cc672612b161)]:
  - @clerk/shared@4.53.3

## 0.20.0

### Minor Changes

- Add `Banner.Content` and `Banner.Actions`. Actions sit to the right of the content while there is room and wrap under it when there is not. Buttons inside default to `size='xs'`, `variant='outline'` and `color='neutral'`, 4px apart. ([#11237](https://github.com/clerk/javascript/pull/11237)) by [@alexcarpenter](https://github.com/alexcarpenter)

  **Breaking:** `Banner.Root` no longer stacks its children. Wrap a label and description in `Banner.Content`, or they sit side by side. A banner with only a label is unchanged. A banner with actions also needs `Banner.Content`, even around a lone label, so the actions sit at the end. The `.cl-banner-content` class moves from the wrapper `Banner.Root` rendered to the new `Banner.Content` part; the wrapper is now `.cl-banner-body`.

  | Before                                                            | After                                                                                              |
  | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
  | `<Banner.Root><Banner.Label/><Banner.Description/></Banner.Root>` | `<Banner.Root><Banner.Content><Banner.Label/><Banner.Description/></Banner.Content></Banner.Root>` |
  | `.cl-banner-root > .cl-banner-content` (wrapper)                  | `.cl-banner-root > .cl-banner-body`                                                                |

  Find usages with `git grep -n -A2 'Banner.Label' | grep Banner.Description` and `git grep -n cl-banner-content`.

- Add `Field.Details` for fields that show only while a checkbox, switch or radio is checked. Place it last in the control's `Field.Content`. It opens and closes with the control whether or not the control is controlled, animates, and lines up under the label. Screen readers announce it as a group named by the control's label. Its fields are not rendered while it is closed, so they are not submitted. ([#11226](https://github.com/clerk/javascript/pull/11226)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Add `experimental.newCreateOrganization` and `experimental.newInviteMembers` to `MosaicProvider`. With them, `Switcher` and `OrganizationSwitcher` open Mosaic's own create organization and invite members modals instead of Clerk's. Each modal stays open while its request is in flight, and closes when the user signs out. The invite members modal also closes when the user loses permission to invite in the active organization. ([#11266](https://github.com/clerk/javascript/pull/11266)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Export the user and organization profile sections from `@clerk/nextjs/preview`, so you can mount a single section, such as passkeys or the organization's danger zone, on any page without the full profile. Each section reads the user or active organization from Clerk, takes an optional `fallback` to show while Clerk loads, and renders nothing when its feature is unavailable. ([#11228](https://github.com/clerk/javascript/pull/11228)) by [@kylemac](https://github.com/kylemac)
  - User profile: `UserProfileActiveDevicesSection`, `UserProfileConnectedAccountsSection`, `UserProfileDangerSection`, `UserProfileEmailSection`, `UserProfileEnterpriseAccountsSection`, `UserProfileMFASection`, `UserProfilePasskeysSection`, `UserProfilePasswordSection`, `UserProfilePhoneSection`, `UserProfileProfileSection`, `UserProfileWeb3WalletsSection`
  - Organization profile: `OrganizationProfileDangerSection`, `OrganizationProfileProfileSection`

  Each section's props type is exported with it, for example `UserProfilePasskeysSectionProps`. `UserProfileConnectedAccountsSection` takes `additionalOAuthScopes`, and `OrganizationProfileDangerSection` takes `afterLeaveOrganizationUrl`, matching the same props on `<UserProfile />` and `<OrganizationProfile />`.

  ```tsx
  import { OrganizationProfileDangerSection, UserProfilePasskeysSection } from '@clerk/nextjs/preview';

  <UserProfilePasskeysSection />
  <OrganizationProfileDangerSection afterLeaveOrganizationUrl='/organizations' />
  ```

- Export `SignUp` and its `SignUpProps` type from `@clerk/nextjs/preview` and `@clerk/react/preview`. ([#11173](https://github.com/clerk/javascript/pull/11173)) by [@austincalvelage](https://github.com/austincalvelage)

  From `@clerk/nextjs/preview`, as with `<SignUp />` from `@clerk/nextjs`, it uses path routing on the route it renders on, so mount it on a catch-all route such as `app/sign-up/[[...sign-up]]/page.tsx`. Path routing supports the App Router without a `basePath`. The Pages Router and a `basePath` aren't supported yet.

  ```tsx
  // app/sign-up/[[...sign-up]]/page.tsx
  'use client';

  import { SignUp, UIProvider } from '@clerk/nextjs/preview';

  export default function Page() {
    return (
      <UIProvider>
        <SignUp />
      </UIProvider>
    );
  }
  ```

  From `@clerk/react/preview`, it keeps the open screen in memory by default, so the URL does not change. Pass `routing='path'` and `path` to keep the open screen in the URL's pathname.

  The preview has no `SignIn` yet, so keep the existing `<SignIn />`. When a new user picks a social provider on `<SignIn />` or Google One Tap and your instance still needs something from them, such as legal consent or a username, they're sent to the sign-up URL with that screen in its hash, such as `/sign-up#/continue`. With path routing this `SignUp` opens on that screen. With `@clerk/react/preview`'s default virtual routing it reads no screen from the hash yet, so they arrive on the start form instead. While the existing Clerk UI is loaded, a Protect challenge during sign-up shows in its modal.

- Export the user and organization profile panels from `@clerk/nextjs/preview` and `@clerk/react/preview`, so you can mount a whole profile page, such as the user's security settings or the organization's members, on any page without the full profile. Each panel reads the user or active organization from Clerk. The user panels render nothing when nobody is signed in, the organization panels render nothing when no organization is active, and the API keys panels also render nothing when API keys are off for the instance. ([#11239](https://github.com/clerk/javascript/pull/11239)) by [@alexcarpenter](https://github.com/alexcarpenter)
  - User profile: `UserProfileProfilePanel`, `UserProfileSecurityPanel`, `UserProfileAPIKeysPanel`
  - Organization profile: `OrganizationProfileGeneralPanel`, `OrganizationProfileMembersPanel`, `OrganizationProfileSecurityPanel`, `OrganizationProfileAPIKeysPanel`

  Each panel's props type is exported with it, for example `UserProfileSecurityPanelProps`. `UserProfileProfilePanel`, `UserProfileSecurityPanel` and `OrganizationProfileGeneralPanel` take the sections to show as `children`, in the order you list them. The members, organization security and API keys panels take an optional `fallback` to show while Clerk loads, and the API keys panels also take `perPage` and `showDescription`.

  ```tsx
  import {
    UserProfilePasskeysSection,
    UserProfilePasswordSection,
    UserProfileSecurityPanel,
  } from '@clerk/nextjs/preview';

  <UserProfileSecurityPanel>
    <UserProfilePasswordSection />
    <UserProfilePasskeysSection />
  </UserProfileSecurityPanel>;
  ```

### Patch Changes

- Remove the extra space above the list of methods in the "Add 2-step verification" dialog. ([#11261](https://github.com/clerk/javascript/pull/11261)) by [@alexcarpenter](https://github.com/alexcarpenter)

- A component in path routing now opens on a route given in the URL hash, as Clerk's URL builders and the existing components write it: `/sign-up#/continue?redirect_url=/dashboard` becomes `/sign-up/continue?redirect_url=/dashboard`. The hash's params move into the query string and win over a param of the same name. A hash that does not start with `/` is left alone. ([#11250](https://github.com/clerk/javascript/pull/11250)) by [@Ephem](https://github.com/Ephem)

- The `profile` dialog no longer fills the window on desktop. From 48rem wide it is capped at 50rem (800px) tall and 64rem wide, and shrinks to fit smaller windows. Below 48rem it still takes the full screen. ([#11244](https://github.com/clerk/javascript/pull/11244)) by [@alexcarpenter](https://github.com/alexcarpenter)

  In the card and in the `profile` dialog, `Profile.Nav` now scrolls when its pages are taller than the surface, so every page stays reachable. With `elevation="flush"` it still grows with the page.

- When an instance verifies email addresses by link, the link in the email now opens the page the `UserProfile` was on, in any routing mode and in the profile modal. Before, it opened the instance's hosted profile URL. Opening the link shows whether the address was verified, the link expired or was invalid, or it was opened on another device, in place of the profile. This also works when nobody is signed in. The link's parameters are then removed from the URL, so a reload or the next time the profile opens shows the profile. ([#11179](https://github.com/clerk/javascript/pull/11179)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`c46d226`](https://github.com/clerk/javascript/commit/c46d226a034817f8065faa1fe10c6196710b04da)]:
  - @clerk/shared@4.53.2

## 0.19.0

### Minor Changes

- **Breaking:** `ActionBar.Dismiss` now defaults to the neutral color. Pass `color='primary'` to keep the previous look. ([#11224](https://github.com/clerk/javascript/pull/11224)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Prop                                | Before      | After       |
  | ----------------------------------- | ----------- | ----------- |
  | `ActionBar.Dismiss` `color` default | `'primary'` | `'neutral'` |

  Find usages with `git grep -n 'ActionBar.Dismiss'`.

  `ActionBar.Action` now takes `isPending`, `pendingLabel` and `spinDelay`, the same props as `SubmitButton`. A pending action shows a spinner, ignores presses, is announced as busy and keeps its place in the bar's arrow-key navigation. It still defaults to `type="button"`.

  `ActionBar.Root` is now positioned against the viewport, so a portal container that hides its overflow, such as a narrow navigation drawer, no longer cuts the bar off. An ancestor with a CSS `transform`, such as a drawer while it slides in, can still clip it.

- **Breaking:** Remove `negative` from `ChartSeries`. Bars already drew above or below zero by the sign of each value, and the flag only ordered the legend and placed zero values in the tooltip. `BarChart` now reads both from `data`: a series with no positive value, including one whose values are all zero, lists after the stack above zero in the legend, and its zero values list with the tooltip's negative section. Return negative numbers from `value` for a series below zero. TypeScript flags a series literal that still sets the flag; delete it. ([#11211](https://github.com/clerk/javascript/pull/11211)) by [@austincalvelage](https://github.com/austincalvelage)

  | Before                                         | After                          |
  | ---------------------------------------------- | ------------------------------ |
  | `{ key, label, color, value, negative: true }` | `{ key, label, color, value }` |

  Find usages with `git grep -n "negative: true"`.

- **Breaking:** `Chart.Tooltip` and `BarChart.Tooltip` keep `sideOffset` from the side of the selected bar as painted, at any bar width, instead of from the period's center. The default gap is now 4px, so the styled tooltip no longer touches a 32px bar or covers a wider one. `tooltipAnchor` on the chart object is the span the tooltip sits beside: the selected bar's left and right sides as painted, or the whole band when no `Chart.Bar` is mounted. ([#11211](https://github.com/clerk/javascript/pull/11211)) by [@austincalvelage](https://github.com/austincalvelage)

  | Before                                         | After                                                              |
  | ---------------------------------------------- | ------------------------------------------------------------------ |
  | `sideOffset` measured from the category center | `sideOffset` measured from the side of the painted bar             |
  | `sideOffset` default `16`                      | `sideOffset` default `4`                                           |
  | `chart.tooltipAnchor`: `{ x, y }`, the center  | `chart.tooltipAnchor`: `{ left, right, y }` (`ChartTooltipAnchor`) |

  To keep a tooltip where it was, pass the old offset minus half the bar width. A custom popover that read `tooltipAnchor.x` reads `left` or `right` for the side it opens on; TypeScript flags the old field.

  Find usages with `git grep -nE "tooltipAnchor|sideOffset"` in files that import `@clerk/mosaic/primitives/chart` or `@clerk/mosaic/components/chart`.

- Add `GoogleOneTap` to `@clerk/nextjs/preview` and `@clerk/react/preview`. On an instance with Google One Tap set up, it shows Google's One Tap prompt to signed-out visitors and signs them in or up with the Google account they pick. They stay on the current page unless `signInForceRedirectUrl` or `signUpForceRedirectUrl` says otherwise. A user who needs another sign-in factor finishes on the sign-in page, and a new user who still has to provide something, such as a username or legal consent, finishes on the sign-up page. Both pages are opened at the same URLs the current `<GoogleOneTap />` uses, so the current `<SignIn />` and `<SignUp />` pick up where Google One Tap left off. ([#11133](https://github.com/clerk/javascript/pull/11133)) by [@austincalvelage](https://github.com/austincalvelage)

- **Breaking:** Remove the Print button from the `TaskSetupMfa` backup codes screen, along with its two localization keys. A catalog that still sets either key no longer type-checks; delete the key. ([#11204](https://github.com/clerk/javascript/pull/11204)) by [@austincalvelage](https://github.com/austincalvelage)

  | Before                            | After   |
  | --------------------------------- | ------- |
  | `taskSetupMfa.success.print`      | Removed |
  | `taskSetupMfa.success.printTitle` | Removed |

  Find usages with `git grep -nE "success\.print|[^[:alnum:]_]print(Title)?:"`.

  The `TaskSetupMfa` card also renders at default density with centered headers, so its inputs and buttons use the standard size and `Card.Actions` lay out in a row. The backup codes screen explains the codes in its description, shows them in the primary text color, and offers full-width Download and Copy buttons.

- Export `OAuthDeviceVerification` and its `OAuthDeviceVerificationProps` type from `@clerk/nextjs/preview` and `@clerk/react/preview`. `<OAuthDeviceVerification />` lets the signed-in user approve or deny a device that started the OAuth device authorization flow. The user enters the code the device shows, or arrives with it in the `user_code` URL parameter, reviews the requested scopes, and picks an organization when the application reads organizations. ([#11135](https://github.com/clerk/javascript/pull/11135)) by [@austincalvelage](https://github.com/austincalvelage)

  ```tsx
  import { OAuthDeviceVerification } from '@clerk/nextjs/preview';

  <OAuthDeviceVerification />;
  ```

- Export `TaskResetPassword` and its `TaskResetPasswordProps` type from `@clerk/nextjs/preview` and `@clerk/react/preview`. `<TaskResetPassword />` resolves the `reset-password` session task: the user sets a new password, chooses whether to sign out of their other devices, and continues to their next task or to `redirectUrlComplete`. ([#11134](https://github.com/clerk/javascript/pull/11134)) by [@austincalvelage](https://github.com/austincalvelage)

  ```tsx
  import { TaskResetPassword } from '@clerk/nextjs/preview';

  <TaskResetPassword redirectUrlComplete='/dashboard' />;
  ```

- **Breaking:** The OTP primitive is now one real input drawn as boxes, so password managers such as 1Password show their inline badge beside the code and fill it. Autofill, paste and screen readers see a single `autocomplete="one-time-code"` field. Several props are renamed (see below), and the styled `Otp` component's `ref` and label point at that input. ([#11220](https://github.com/clerk/javascript/pull/11220)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before                                                   | After                                                                       |
  | -------------------------------------------------------- | --------------------------------------------------------------------------- |
  | `length` on `Otp.Root` and the styled `Otp`              | `maxLength`                                                                 |
  | `pattern`: `'numeric'` / `'alpha'` (default `'numeric'`) | `'digits'` / `'letters'` (default `'digits'`)                               |
  | `useOtp().length`                                        | `useOtp().maxLength`                                                        |
  | `OtpSlot` type (a slot read from `useOtp().slots`)       | `OtpSlotState`                                                              |
  | Slot data `{ char: '', isActive, isFilled }`             | `{ char: null, active }` when empty                                         |
  | `<Otp.Input index={slot.index} />` per slot              | `<Otp.Input aria-label='…' />` once, plus `<Otp.Slot index={slot.index} />` |
  | `aria-label` / `aria-labelledby` on `Otp.Root`           | On `Otp.Input`                                                              |
  | `id` on `Otp.Root` (applied to the first slot)           | `id` on `Otp.Input`                                                         |
  | `Otp.Root` has `role="group"`                            | No role; the input is the named control                                     |
  | Slots named "Character N of M"                           | Slots are `aria-hidden`                                                     |
  | `data-active` / `data-filled` on each `Otp.Input`        | On each `Otp.Slot`, plus `data-fake-caret`                                  |
  | A hidden `<input name>` submits the code                 | `Otp.Input` submits it under `name`                                         |
  | Styled `Otp`: `.cl-otp-slot` is an `<input>`             | `.cl-otp-slot` is a `<div>`; the input is `.cl-otp-input`                   |

  Find usages with `git grep -nE "<Otp\b|Otp\.(Root|Input)|useOtp|OtpSlot\b|Character [0-9]+ of|cl-otp-slot"`.

### Patch Changes

- The authenticator app step in `UserProfile` no longer shows a "Verification code" label above the code boxes, matching every other code field. Screen readers still announce the field as "Verification code". ([#11238](https://github.com/clerk/javascript/pull/11238)) by [@austincalvelage](https://github.com/austincalvelage)

- Show a numbers icon for the backup codes row in the user profile's 2-step verification section, instead of the phone icon used for SMS verification. ([#11215](https://github.com/clerk/javascript/pull/11215)) by [@prestonwebdev](https://github.com/prestonwebdev)

- Add 2px of block padding around `Card.Actions`, so the gap above and below the buttons matches the visual gap around text in other card sections. ([#11236](https://github.com/clerk/javascript/pull/11236)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Keep showing the chosen phone number while it is being added as an SMS verification method, in `UserProfile` and in the `TaskSetupMfa` session task. The picker briefly showed the phone number's ID instead. ([#11216](https://github.com/clerk/javascript/pull/11216)) by [@austincalvelage](https://github.com/austincalvelage)

- No change in behavior for apps that use `@clerk/ui` or `@clerk/shared`. `<SignUp />` in `@clerk/ui` reads `email_address`, `phone_number`, `username`, `first_name` and `last_name` from the URL as before. ([#11132](https://github.com/clerk/javascript/pull/11132)) by [@austincalvelage](https://github.com/austincalvelage)

  `@clerk/mosaic` does not export its `SignUp` yet, so nothing changes for its users either.

- Fix the switcher's account and settings flyouts covering the switcher when it sits near the bottom of the viewport. They now open beside the switcher and grow upward from their row. ([#11241](https://github.com/clerk/javascript/pull/11241)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Fix `Table` row dividers rendering darker than the table's outer border in Safari. ([#11207](https://github.com/clerk/javascript/pull/11207)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Show the OAuth consent client identity notice as a banner label, so it uses the primary text color and medium weight like other single-line banners. ([#11205](https://github.com/clerk/javascript/pull/11205)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`3935108`](https://github.com/clerk/javascript/commit/39351085a70e7fc03b7ff8e4e513fb43b655fced), [`9695f7e`](https://github.com/clerk/javascript/commit/9695f7e059afa41645f86c025e3cb2c6074d36d3)]:
  - @clerk/shared@4.53.1

## 0.18.0

### Minor Changes

- Add a styled `Chart` at `@clerk/mosaic/components/chart`. `BarChart.Root` takes rows, a category key and series that each name a color. With no children it draws the legend, a dotted grid, the bars, both axes and a tooltip with one row per series. It handles values above and below zero, a projected total, dimming through `highlight`, an empty state and a retry when the Canvas fails to paint. ([#10960](https://github.com/clerk/javascript/pull/10960)) by [@austincalvelage](https://github.com/austincalvelage)

  ```tsx
  import { BarChart, type ChartSeries } from '@clerk/mosaic/components/chart';

  const series: ChartSeries<Row>[] = [
    { key: 'signups', label: 'Sign-ups', color: 1, value: row => row.signups },
    { key: 'churned', label: 'Churned', color: 3, value: row => row.churned, negative: true },
  ];

  <BarChart.Root
    aria-label='Weekly growth'
    data={rows}
    index={row => row.week}
    series={series}
  />;
  ```

  Each series names its color: a palette slot from `1` to `6` or a CSS color. `negative: true` marks a series drawn below zero. The legend lists the series top to bottom as the bars draw, and the tooltip lists a zero value with the section its series is drawn in. The `tooltip` prop renders a custom tooltip body, typed from `data`.

  Children set the layout. `BarChart.Legend` goes anywhere, such as in a row beside an action, and `BarChart.Plot` holds the layers drawn on the plot. Each axis reserves its own room beside the plot, so leaving one out needs no `margin`. Leaving out `BarChart.Tooltip` gives a chart that takes no focus.

  ```tsx
  <BarChart.Root
    aria-label='Weekly growth'
    data={rows}
    index={getWeek}
    series={series}
    onActivate={openPeriod}
  >
    <header>
      <BarChart.Legend />
      <ExportButton />
    </header>
    <BarChart.Plot>
      <BarChart.Grid />
      <BarChart.Bars />
      <BarChart.XAxis ticks='calendar' />
      <BarChart.Tooltip />
    </BarChart.Plot>
  </BarChart.Root>
  ```

  The chart's styles ship in their own sheet, `@clerk/mosaic/chart.css`, so `styles.css` does not grow for apps that render no chart. Import it into the same cascade layer as `styles.css`:

  ```css
  @import '@clerk/mosaic/styles.css' layer(components);
  @import '@clerk/mosaic/chart.css' layer(components);
  ```

  The palette ships in `chart.css` as six new tokens, `--cl-color-chart-1` to `--cl-color-chart-6`, a gray ramp that mixes `--cl-color-neutral` into `--cl-color-surface`, so it follows the theme in light and dark mode. Set the tokens to give series hues.

- The chart tooltip now slides between bars instead of jumping, and stays put when it first opens. With reduced motion it only fades. While the selected bar is scrolled out of view the tooltip hides, and it comes back when the bar does. Moving the pointer within one bar no longer rerenders the chart. ([#10960](https://github.com/clerk/javascript/pull/10960)) by [@austincalvelage](https://github.com/austincalvelage)

  `BarChart.Tooltip`, and the headless `Chart.Tooltip` it renders, carry two new attributes for styling: `data-moving`, from the first change of bar until it closes, and `data-anchor-hidden`, while the selected bar is out of view.

- Add a headless `Chart` primitive for stacked bar charts with values above and below zero. `Chart.useBarChart` lays out the bars and owns pointer and keyboard selection, `Chart.Bars` paints them on Canvas, and the shared `Chart` parts add the grid, axes, cursor and tooltip. The parts ship no styles: style `Chart.Bar` and each other part with `className` and `data-*` attributes. ([#10953](https://github.com/clerk/javascript/pull/10953)) by [@austincalvelage](https://github.com/austincalvelage)

  ```tsx
  import { Chart } from '@clerk/mosaic/primitives/chart';

  const chart = Chart.useBarChart({ data, series, index });

  <Chart.Root
    chart={chart}
    aria-label='Weekly sign-ups'
  >
    <Chart.Bars>
      <Chart.Bar className='bar' />
    </Chart.Bars>
    <Chart.XAxis>
      {ticks =>
        ticks.map(tick => (
          <Chart.XTick
            key={tick.key}
            tick={tick}
          />
        ))
      }
    </Chart.XAxis>
  </Chart.Root>;
  ```

### Patch Changes

- Fix `Autocomplete` so the first ArrowDown after typing moves the highlight from the first option to the next one, instead of needing a second press. ([#11192](https://github.com/clerk/javascript/pull/11192)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Draw the ChatGPT logo in the text color, so it stays visible in dark themes. ([#11196](https://github.com/clerk/javascript/pull/11196)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Wrap section descriptions with `text-wrap: pretty` instead of `balance`, so lines fill the available width and avoid short last lines. ([#11199](https://github.com/clerk/javascript/pull/11199)) by [@alexcarpenter](https://github.com/alexcarpenter)

- `<Switcher />` keeps its `.cl-switcher-*` classes when Organizations is disabled. It used to switch to `.cl-user-button-*` along with the user-only menu, so CSS written for `.cl-switcher-*` stopped matching. ([#11198](https://github.com/clerk/javascript/pull/11198)) by [@alexcarpenter](https://github.com/alexcarpenter)

## 0.17.0

### Minor Changes

- The verification code field shakes once when a code is rejected, the same shake as a repeated toast, and one focus ring glides between the boxes as you type. While a code is being checked, the boxes dim only if the check takes longer than a moment, so a quick check no longer flashes. A clicked digit no longer shows the browser's selection highlight. Both motions are skipped under reduced motion. Style the ring through `.cl-otp-ring`, and set `--cl-otp-ring-duration` to change how long it glides, or `0s` to turn the glide off. On right-to-left pages the code stays left to right, so the first character is in the leftmost box and `ArrowRight` moves forward. ([#11119](https://github.com/clerk/javascript/pull/11119)) by [@prestonwebdev](https://github.com/prestonwebdev)

  `Otp.Root`'s `onComplete` now fires only when the user's typing or pasting fills the code, or when a full code is pasted again so a rejected code can be retried. Setting a controlled `value` to a full code no longer calls it.

### Patch Changes

- Clicking a `Field.Label` no longer selects its text. ([#11166](https://github.com/clerk/javascript/pull/11166)) by [@alexcarpenter](https://github.com/alexcarpenter)

- `Toast` icons and the `Waitlist` redirect spinner now align with the first line of wrapping text. `Field.Label` inherits its text size from `Field.Root`. ([#11167](https://github.com/clerk/javascript/pull/11167)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Fix hovering the gap between Select, Menu and Combobox items when the host app sets `pointer-events: none` on `::before` and `::after`. The pointer now moves straight to the next item instead of dropping the highlight. ([#11187](https://github.com/clerk/javascript/pull/11187)) by [@alexcarpenter](https://github.com/alexcarpenter)

- A `Table` empty state now stays centered in the visible area when the table is wider than its container and scrolls sideways, as the API keys table does on a phone. ([#11182](https://github.com/clerk/javascript/pull/11182)) by [@austincalvelage](https://github.com/austincalvelage)

- A field message, popover or other animated element that closes and reopens right away now stays visible. Before, editing a rejected verification code could leave the boxes red with the error message invisible underneath. ([#11130](https://github.com/clerk/javascript/pull/11130)) by [@prestonwebdev](https://github.com/prestonwebdev)

## 0.16.0

### Minor Changes

- **Breaking:** Move `align` from `Field.Description` to `Field.Root`. The label, description, feedback messages (error, hint, success) and the boxes of an `Otp` inside the field all follow it, so an error under a centered code now centers too. The sign-in and sign-up code steps now center their error under the code. Values and default (`'start'`) are unchanged. `data-align` moves from `.cl-field-description` to `.cl-field-root`, and the `FieldDescriptionAlign` type is now `FieldAlign`. ([#11122](https://github.com/clerk/javascript/pull/11122)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before                               | After                         |
  | ------------------------------------ | ----------------------------- |
  | `<Field.Description align='center'>` | `<Field.Root align='center'>` |
  | `.cl-field-description[data-align]`  | `.cl-field-root[data-align]`  |
  | `FieldDescriptionAlign`              | `FieldAlign`                  |

  Find usages with `git grep -nE "Field.Description[^>]*align|FieldDescriptionAlign|field-description\[data-align"`.

- `SignIn` and `SignUp`, which aren't exported yet, now use the shared card layout: buttons in `Card.Actions`, sign-in, sign-up and help prompts in `Card.Footer`, step warnings in `Card.Banner`, a relaxed card, and one application logo above every step that stays in place while the steps change. Steps with two buttons stack them, the start step's passkey action is a provider button, and monochrome provider logos such as GitHub's take the button's text color, so they show in dark themes. ([#11096](https://github.com/clerk/javascript/pull/11096)) by [@austincalvelage](https://github.com/austincalvelage)

- **Breaking:** `Card.Footer` changes two defaults. `Text` inside it is now `foreground-secondary` as well as `xs`, and a `Button` with `variant='link'` no longer takes `fullWidth` from a surrounding default, such as `Card.Footer` or `Card.Actions`. A footer prompt like "Already have an account? Sign in" no longer needs `color` or `fullWidth={false}`. ([#11096](https://github.com/clerk/javascript/pull/11096)) by [@austincalvelage](https://github.com/austincalvelage)

  | Before                                                                   | After                                                   |
  | ------------------------------------------------------------------------ | ------------------------------------------------------- |
  | `Text` in `Card.Footer` is `foreground`                                  | `foreground-secondary`; pass `color` to override        |
  | `Button variant='link'` in `Card.Footer` or `Card.Actions` fills the row | Inline at its own width; pass `fullWidth` to stretch it |

  Find usages with `git grep -n -e "Card.Footer" -e "Card.Actions"`.

- A `Checkbox` placed inside `Menu.CheckboxItemIndicator` now follows its menu item: it takes the item's checked and disabled state and a matching size, and never takes focus or a click, so the row stays the only control. ([#11115](https://github.com/clerk/javascript/pull/11115)) by [@alexcarpenter](https://github.com/alexcarpenter)

  ```tsx
  <Menu.CheckboxItemIndicator>
    <Checkbox />
  </Menu.CheckboxItemIndicator>
  ```

  A `Radio.Item` placed inside `Menu.RadioItemIndicator` follows its item the same way.

  ```tsx
  <Menu.RadioItemIndicator>
    <Radio.Item />
  </Menu.RadioItemIndicator>
  ```

  Content passed as `children` to `Menu.CheckboxItemIndicator` or `Menu.RadioItemIndicator` now stays visible while the item is unchecked; only the default check hides. A `render` function on either indicator now receives the item's `checked` and `disabled` state as its second argument.

  `Checkbox` now keeps its tick color when placed inside a component that tints icons, such as a menu item or a button.

- `Card.Actions` in a `density='relaxed'` card now stacks its buttons in a `column` by default. Pass `layout='row'` to keep them side by side. ([#11096](https://github.com/clerk/javascript/pull/11096)) by [@austincalvelage](https://github.com/austincalvelage)

- `TaskSetupMFA` and `TaskChooseOrganization` now show the application's logo at the top of the card, linked to the home URL when there is one, and render in a relaxed card with a centered header, matching sign-in and sign-up. The logo stays in place while the task moves between steps. Style it with `.cl-application-logo` and `.cl-application-logo-link`. ([#11096](https://github.com/clerk/javascript/pull/11096)) by [@austincalvelage](https://github.com/austincalvelage)

- Export `APIKeys` and its `APIKeysProps` type from `@clerk/nextjs/preview`. `<APIKeys />` lists the active organization's API keys, or the signed-in user's when no organization is active, with search, create and revoke. ([#11116](https://github.com/clerk/javascript/pull/11116)) by [@kylemac](https://github.com/kylemac)

  ```tsx
  import { APIKeys } from '@clerk/nextjs/preview';

  <APIKeys
    perPage={20}
    showDescription
  />;
  ```

### Patch Changes

- Make `Combobox`, `PhoneInput`, `Select` and `Menu` items look and line up the same. Every item now uses a 20px media column with an 8px gap before the text, normal font weight, the same hover and active background, and primary text color. Combobox and phone input country items move their text right to match, and Combobox and Select items lose their medium font weight. The flag in the `PhoneInput` country trigger moves 2px right to stay lined up with the flags in its list. Menu items without media now start their text at the same edge as Select and Combobox items. ([#11117](https://github.com/clerk/javascript/pull/11117)) by [@alexcarpenter](https://github.com/alexcarpenter)

## 0.15.0

### Minor Changes

- **Breaking:** The root `@clerk/mosaic` entry no longer exports the feature components or `MosaicProvider`. Import them from `@clerk/nextjs/preview` instead, where `MosaicProvider` is now called `UIProvider`. Design-components exported from `@clerk/mosaic/components/*` and `@clerk/mosaic/primitives/*` stay as is and `PortalProvider` is now both exported from the `@clerk/mosaic` root and re-exported through `@clerk/nextjs/preview`. ([#11080](https://github.com/clerk/javascript/pull/11080)) by [@Ephem](https://github.com/Ephem)

  | Before                                               | After                                                         |
  | ---------------------------------------------------- | ------------------------------------------------------------- |
  | `import { UserButton } from '@clerk/mosaic'`         | `import { UserButton } from '@clerk/nextjs/preview'`          |
  | `import { MosaicProvider } from '@clerk/mosaic'`     | `import { UIProvider } from '@clerk/nextjs/preview'`          |
  | `import type { MosaicProfile } from '@clerk/mosaic'` | `import type { ProfileOptions } from '@clerk/nextjs/preview'` |

  The same applies to `OAuthConsent`, `OrganizationProfile`, `OrganizationSwitcher`, `Profile`, `Switcher`, `UserAvatar`, `UserProfile`, their props types, and the `RouterAdapter`, `RoutingOptions`, `RoutingMode` and `ModalRoutingMode` types.

  Import the stylesheet from `@clerk/nextjs/preview/styles.css` instead of `@clerk/mosaic/styles.css` when using these components.

  Find usages with `git grep -n "from '@clerk/mosaic'"`.

### Patch Changes

- Stop installing `@wallet-standard/core` and its dependencies alongside `@clerk/mosaic`. The wallet discovery code the Web3 wallets section uses now ships inside the package and still loads only when that section renders. ([#11080](https://github.com/clerk/javascript/pull/11080)) by [@Ephem](https://github.com/Ephem)

- Fix `Switch`, `Stepper`, and `ActionBar` rendering unstyled when using `@clerk/mosaic/styles.css`. Their styles were missing from the stylesheet. ([#11097](https://github.com/clerk/javascript/pull/11097)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`ac220ee`](https://github.com/clerk/javascript/commit/ac220ee68c36180a2811b0a199b2faeac69c7c4b), [`47e5807`](https://github.com/clerk/javascript/commit/47e58071f639b71174e8efc572242381cc24232b)]:
  - @clerk/shared@4.53.0

## 0.14.1

### Patch Changes

- Show the Deny button in `OAuthConsent` in the neutral color, matching other secondary outline buttons. ([#11089](https://github.com/clerk/javascript/pull/11089)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Remove the extra space above the header and above the Clerk branding in the `UserButton`, `OrganizationSwitcher` and `Switcher` popups. ([#11087](https://github.com/clerk/javascript/pull/11087)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`f54c266`](https://github.com/clerk/javascript/commit/f54c26600af2566bb580ac1a3f14b4785e2d5bfc)]:
  - @clerk/shared@4.52.0

## 0.14.0

### Minor Changes

- Add `logomarkImageUrl` to `DisplayConfig`. ([#10965](https://github.com/clerk/javascript/pull/10965)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Add `variant` to `Avatar.Fallback`. `'initials'` paints its children; `'skeleton'`, the default, keeps the blank fill. ([#10965](https://github.com/clerk/javascript/pull/10965)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Add `AvatarGroup`, which stacks avatars in an overlapping row with an optional "+N" overflow count. ([#11019](https://github.com/clerk/javascript/pull/11019)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Add `Card.Actions` for a card's buttons, with `layout` set to `column`, `row` or `row-end`. ([#11047](https://github.com/clerk/javascript/pull/11047)) by [@alexcarpenter](https://github.com/alexcarpenter)

  Add `density='relaxed'` to `Card.Root` for a card that fills the page, like sign-in. It adds space around the parts, centers the header and footer, and makes the inputs and buttons inside `lg`.

  Add `align` to `Field.Description`.

  Add `size='sm'` and `groupSize` to `Otp`. `groupSize` splits the slots into groups, like a device code.

  Export `InputContext`, which sets the default `size` and `variant` of the inputs inside it.

  **Breaking:** `Link` without a `size` now takes the size of the text around it, instead of `md`. Pass `size='md'` to keep the old size.

- **Breaking:** Prebuilt components now render their buttons in `Card.Actions` instead of `Card.Footer`, so the button row's styling hook changed. `Card.Footer` now holds only text and links below the buttons. ([#11064](https://github.com/clerk/javascript/pull/11064)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before                                    | After                                   |
  | ----------------------------------------- | --------------------------------------- |
  | `.cl-card-footer` around a card's buttons | `.cl-card-actions` (with `data-layout`) |

  The invite-members dialog's Cancel and Send invites buttons now sit at the end of the row at their own width, instead of filling it, and the email hint now shows below the field instead of beside its label. On `OAuthConsent`, the redirect notice moved below the Deny and Allow buttons, into the footer above "Signed in as". `Waitlist` now centers its header. `Card.Title` and `Heading` no longer show the browser's focus outline when a flow moves focus to them, such as the `Waitlist` success title.

  Find affected styles with `git grep -n "cl-card-footer"`.

- Adds links that open a Mosaic component on a given page, in every routing mode. ([#10860](https://github.com/clerk/javascript/pull/10860)) by [@Ephem](https://github.com/Ephem)

  A link is a query param named after the component's base: `?l.user=security` opens the `UserProfile` at `/user` on its security page, and `?l.modal.user=account` opens the profile modal. `routing={{ keyPrefix: { link: 'back' } }}` on `MosaicProvider` changes the `l` prefix, and links named `__clerk_link.user` are read as well. The param is removed as the page loads, and the component opens on that page when it appears, even if it mounts later. The link is dropped if the pathname changes first.

  Redirect flows in `UserProfile` (connecting an OAuth or enterprise account, and verifying an email address through an identity provider) return to the page and modal they started from, through such a link in `virtual` mode and through the component's own URL in the other modes. The `__clerk_mosaic_modal` query param is no longer written or read. `MosaicProvider` now reads the URL for links and modals inside its own Suspense boundaries, so it no longer makes the app under it need one, under Next.js Cache Components included.

- Add `MiddleTruncate`, which truncates text in the middle and keeps the last `tail` characters visible. ([#11020](https://github.com/clerk/javascript/pull/11020)) by [@alexcarpenter](https://github.com/alexcarpenter)

- `OAuthConsent` shows the Claude or ChatGPT logo when the OAuth application has no logo and redirects to one of those clients, and the OAuth application's initials otherwise. ([#10965](https://github.com/clerk/javascript/pull/10965)) by [@alexcarpenter](https://github.com/alexcarpenter)

- **Breaking:** A `Panel.Root` inside a `Profile.ContentPanel` now needs a `Panel.Body` around its title and content. The body is the page's scrolling area. Without one, a development warning tells you to add it. ([#11073](https://github.com/clerk/javascript/pull/11073)) by [@dstaley](https://github.com/dstaley)

  ```tsx
  <Panel.Root>
    <Panel.Body>
      <Panel.Title>Account</Panel.Title>…
    </Panel.Body>
  </Panel.Root>
  ```

  `Panel` adds these parts, which also work outside a `Profile`:

  | Part                        | Use                                                                            |
  | --------------------------- | ------------------------------------------------------------------------------ |
  | `Panel.Body`                | The page content. In a profile it scrolls.                                     |
  | `Panel.Footer`              | Actions after the body. In a profile it stays pinned below the scrolling body. |
  | `Panel.Steps`, `Panel.Step` | Swap between a page and its sub-pages in place, and focus the new title.       |
  | `back` on `Panel.Root`      | A back button above `Panel.Title`, read as "Back to {label}".                  |

  These replace `Profile.Footer`, `Profile.SubPage`, and the `label`, `subPage`, `onSubPageChange` and `subPageDirection` props of `Profile.ContentPanel`.

- `OAuthConsent` now lets users grant access to more than one organization. ([#10970](https://github.com/clerk/javascript/pull/10970)) by [@alexcarpenter](https://github.com/alexcarpenter)

### Patch Changes

- Darken the edge ring on bordered avatars so it stays visible against light and dark images. ([#10965](https://github.com/clerk/javascript/pull/10965)) by [@alexcarpenter](https://github.com/alexcarpenter)

- A `Card` in a dialog now shows its close button in the top corner instead of in `Card.Header`. ([#11056](https://github.com/clerk/javascript/pull/11056)) by [@alexcarpenter](https://github.com/alexcarpenter)

- `Drawer` now keeps a focused field above the on-screen keyboard the same way `Dialog` does, including when the sheet rests at a lower snap point: the sheet opens fully while the keyboard is up and returns to its snap point when it closes. On iOS, open overlays that lock scrolling (`Dialog`, `Drawer`, `Select`) now stop a touch drag from panning the page behind them, while still letting you drag a text selection's handles. ([#11059](https://github.com/clerk/javascript/pull/11059)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Swiping a `Drawer` closed now slides it off the screen instead of making it vanish. A faster swipe still closes it faster. ([#11059](https://github.com/clerk/javascript/pull/11059)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Fix `TagInput` and other input groups showing the gray read-only background, and losing their hover border, when they contain a hidden form input. Only a visible read-only input now gives a group the read-only background. ([#11058](https://github.com/clerk/javascript/pull/11058)) by [@alexcarpenter](https://github.com/alexcarpenter)

- `OAuthConsent` now shows a loading placeholder in place of the application logomark until the image loads, instead of an empty space. ([#11082](https://github.com/clerk/javascript/pull/11082)) by [@alexcarpenter](https://github.com/alexcarpenter)

- `Button`, `Badge` and `Banner` now derive their inline padding and icon gap from the font's line and cap height, so icons sit as far from the side as from the top and labels stay balanced when a theme changes the font, type scale, spacing or radius. `Badge` icons should use `<Icon size='inherit'>`. ([#11044](https://github.com/clerk/javascript/pull/11044)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Fix the switcher trigger badge not updating when the `triggerBadge` callback changes. A new callback now requests the badge again, and the previous badge stays visible until the new one resolves. Wrap the callback in `useCallback` to avoid a request on every render. ([#11063](https://github.com/clerk/javascript/pull/11063)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`bf4b90d`](https://github.com/clerk/javascript/commit/bf4b90de46f2b3a95d35891ca2c8b8fce0e12659), [`35510fa`](https://github.com/clerk/javascript/commit/35510faffc4a1658f5c7e6ac41bee94d5da75eba)]:
  - @clerk/shared@4.51.0

## 0.13.0

### Minor Changes

- Add `Select.SelectAll` for multiple selects. It selects every enabled item, or clears them once all are selected, and shows a check when all are selected and a dash when some are. It renders nothing in a single select. While the row is rendered and enabled, Ctrl+A (⌘+A on macOS) does the same from the open list. ([#11007](https://github.com/clerk/javascript/pull/11007)) by [@alexcarpenter](https://github.com/alexcarpenter)

  Add `Select.Separator`, a divider between items, such as below `Select.SelectAll`. Screen readers skip it.

  The organization select in `OAuthConsent` now has a "Select all" row when the user picks which organizations to grant access to.

- Adds 'path', 'query' and 'hash' routing modes. ([#10977](https://github.com/clerk/javascript/pull/10977)) by [@Ephem](https://github.com/Ephem)

  `UserProfile`, `OrganizationProfile` and `Profile` take a `routing` prop that keeps the open page in the pathname under `path`, in a query param, or in the hash, so the page survives a reload and Back returns to the previous one. `virtual`, in memory, stays the default.

  `MosaicProvider` takes a `routing` prop. `adapter` connects the URL modes to the host router (`usePathname` and `useSearchParams` from `next/navigation` is the Next.js one), `modals: 'query' | 'hash'` puts the profile modals in the URL too, and `keyPrefix` sets what the param names start with.

  Modals now close when the host navigates to another pathname.

### Patch Changes

- Fix `Select.Trigger` with `variant='ghost'` showing a border and no hover background. Ghost triggers are borderless again and tint on hover like a ghost `Button`; outline triggers are unchanged. ([#11017](https://github.com/clerk/javascript/pull/11017)) by [@alexcarpenter](https://github.com/alexcarpenter)

## 0.12.0

### Minor Changes

- **Breaking:** Rename the `Option` parts of `Select` and `Combobox` to `Item`. This applies to both the styled components and the headless primitives. Behavior is unchanged, and TypeScript flags the old names. ([#10997](https://github.com/clerk/javascript/pull/10997)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before                           | After                          |
  | -------------------------------- | ------------------------------ |
  | `Select.Option`                  | `Select.Item`                  |
  | `Combobox.Option`                | `Combobox.Item`                |
  | `Combobox.OptionIndicator`       | `Combobox.ItemIndicator`       |
  | `SelectOptionProps`              | `SelectItemProps`              |
  | `ComboboxOptionProps`            | `ComboboxItemProps`            |
  | `ComboboxOptionIndicatorProps`   | `ComboboxItemIndicatorProps`   |
  | `.cl-select-option`              | `.cl-select-item`              |
  | `.cl-select-option-media`        | `.cl-select-item-media`        |
  | `.cl-select-option-content`      | `.cl-select-item-content`      |
  | `.cl-select-option-label`        | `.cl-select-item-label`        |
  | `.cl-select-option-description`  | `.cl-select-item-description`  |
  | `.cl-select-option-indicator`    | `.cl-select-item-indicator`    |
  | `.cl-combobox-option`            | `.cl-combobox-item`            |
  | `.cl-combobox-option-media`      | `.cl-combobox-item-media`      |
  | `.cl-combobox-option-label`      | `.cl-combobox-item-label`      |
  | `.cl-combobox-option-detail`     | `.cl-combobox-item-detail`     |
  | `.cl-combobox-option-indicator`  | `.cl-combobox-item-indicator`  |
  | `.cl-phone-input-country-option` | `.cl-phone-input-country-item` |

  Add `Select.ItemIndicator`, which renders only inside the selected item. It is `aria-hidden` and works like `Combobox.ItemIndicator`. Both indicators take `keepMounted`, which renders them in every item and puts `data-selected` only on the selected one. The styled `Select.ItemIndicator` and `Combobox.ItemIndicator` default `keepMounted` to `true` and hide the check on unselected items while keeping its width, so rows no longer change width as the selection moves; pass `keepMounted={false}` to render the check only in the selected item. The primitives default to `false`. The styled `Select.Item` renders a `Select.ItemIndicator`, so the check's `.cl-select-item-indicator` element is now a `span` wrapping the icon.

  A styled `Select.Item` with children no longer adds a check, matching `Combobox.Item`. Add `<Select.ItemIndicator />` to composed rows that should show one.

  Find usages with `git grep -nE "(Select|Combobox)\.Option|OptionIndicator|(Select|Combobox)Option(Indicator)?Props|cl-(select|combobox|phone-input-country)-option"`.

- **Breaking:** Remove `Menu.Indicator` and the `size` prop on `Menu.Media`. Menu now has checkbox and radio items, so a checkmark that marks the current choice goes in their indicator and is announced with `aria-checked`. Anything else at the end of a row, such as a spinner, goes in a trailing `Menu.Media`, which keeps its width while empty. `Menu.Media` is now always 20px wide; `size='xs'` made it 16px without changing the row height, so the label no longer lined up with the other rows. ([#11000](https://github.com/clerk/javascript/pull/11000)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before                                                     | After                                                                                            |
  | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
  | `<Menu.Item>` with a check in `<Menu.Indicator>`           | `<Menu.RadioItem value>` in a `<Menu.RadioGroup>`, with the check in `<Menu.RadioItemIndicator>` |
  | A toggled `<Menu.Item>` with a check in `<Menu.Indicator>` | `<Menu.CheckboxItem>`, with the check in `<Menu.CheckboxItemIndicator>`                          |
  | Any other `<Menu.Indicator>…</Menu.Indicator>`             | `<Menu.Media>…</Menu.Media>`                                                                     |
  | `MenuIndicatorProps`                                       | `MenuMediaProps`, `MenuRadioItemIndicatorProps` or `MenuCheckboxItemIndicatorProps`              |
  | `.cl-menu-item-indicator`                                  | `.cl-menu-item-media`, `.cl-menu-radio-item-indicator` or `.cl-menu-checkbox-item-indicator`     |
  | `<Menu.Media size='xs'>` or `size='sm'`                    | `<Menu.Media>`                                                                                   |
  | `MenuMediaSize`                                            | Remove it                                                                                        |
  | `.cl-menu-item-media[data-size]`                           | `.cl-menu-item-media`                                                                            |

  Find usages with `git grep -nE 'Menu\.Indicator|MenuIndicatorProps|cl-menu-item-indicator|MenuMediaSize|Menu\.Media[^>]*size='`.

  Checkbox and radio items keep the menu open on click. Pass `closeOnClick` to close it.

  In the Switcher's accounts flyout, each account is now a `menuitemradio` inside a group named "Switch account", and the active one has `aria-checked="true"` in place of `aria-current="true"`.

### Patch Changes

- Updated dependencies [[`7c8fdc3`](https://github.com/clerk/javascript/commit/7c8fdc3116284ec4888002ba304589be1055952a), [`02a65cd`](https://github.com/clerk/javascript/commit/02a65cde13e22ddef85bce29a10531d90ad6ae34), [`125302a`](https://github.com/clerk/javascript/commit/125302ac5534da32909a19680792cdee00fabc4e), [`125302a`](https://github.com/clerk/javascript/commit/125302ac5534da32909a19680792cdee00fabc4e)]:
  - @clerk/shared@4.50.0

## 0.11.1

### Patch Changes

- Updated dependencies [[`63864a8`](https://github.com/clerk/javascript/commit/63864a8a9262f24b15bd4626b1a49f1dbab83989)]:
  - @clerk/shared@4.49.0

## 0.11.0

### Minor Changes

- `OAuthConsent` now lets the user clear the scopes they don't want to grant, and posts only the scopes left checked. `offline_access` is listed as required and can't be cleared. The organization picker only shows while `user:org:read` is checked. The consent card also shows a warning when the application registered itself, and names the host when its details come from a client metadata document. ([#10952](https://github.com/clerk/javascript/pull/10952)) by [@alexcarpenter](https://github.com/alexcarpenter)

### Patch Changes

- Fix elements passed from a React Server Component in development. A `render` element, such as `<Dialog.Trigger render={<Button />}>`, no longer renders as a plain unstyled element with a hydration mismatch, and an `icons` override on `MosaicProvider` no longer throws `Cannot read properties of undefined (reading 'className')`. ([#10940](https://github.com/clerk/javascript/pull/10940)) by [@alexcarpenter](https://github.com/alexcarpenter)

## 0.10.0

### Minor Changes

- `<OrganizationProfile />` and `<Profile />` now show a Security page with the organization's SSO bypass allow list. Members with the `org:sys_entconns_sso_bypass:manage` permission can see who is on the list, page through it, remove members after a confirmation, and add members by email or by role. The page shows to members with `org:sys_entconns_sso_bypass:manage` once the organization has an enterprise connection, and to members with `org:sys_entconns:manage` when self-serve SSO or self-serve Directory Sync is enabled for the instance and the organization. ([#10882](https://github.com/clerk/javascript/pull/10882)) by [@kylemac](https://github.com/kylemac)

- **Breaking:** A page's `Panel.Title` is now its profile page title, so `Profile.Content` no longer takes `pageTitle`. On compact layouts it still opens the navigation. ([#10932](https://github.com/clerk/javascript/pull/10932)) by [@alexcarpenter](https://github.com/alexcarpenter)

  A page can now open sub-pages. Give its `Profile.ContentPanel` a `label`, `subPage` and `onSubPageChange`, and wrap each view in a `Profile.SubPage`, with `value={null}` for the page itself. A sub-page's `Panel.Title` gets a back button to the page above it.

  | Before                                | After                                                                                         |
  | ------------------------------------- | --------------------------------------------------------------------------------------------- |
  | `<Profile.Content pageTitle={label}>` | `<Profile.Content>`, with `<Panel.Title>{label}</Panel.Title>` in each `Profile.ContentPanel` |

  Find affected usage with `git grep -n "pageTitle="`.

### Patch Changes

- A `Card.Root` inside a `Dialog.Popup` now defaults to `elevation='overlay'`, so dialog cards no longer need to set it. Cards outside a dialog still default to `'card'`, and an explicit `elevation` still wins. ([#10935](https://github.com/clerk/javascript/pull/10935)) by [@alexcarpenter](https://github.com/alexcarpenter)

- `Flow.Root` clips its content only vertically, and only while it moves between steps, so a focus ring at the edge of a step is no longer cut off. ([#10932](https://github.com/clerk/javascript/pull/10932)) by [@alexcarpenter](https://github.com/alexcarpenter)

- `SegmentedControl.Root` now keeps its natural width inside flex and grid containers instead of stretching to fill them. Pass the new `fullWidth` prop to fill the container, with the items sharing the width evenly. ([#10920](https://github.com/clerk/javascript/pull/10920)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`2619870`](https://github.com/clerk/javascript/commit/26198706450d42a827b77282b8b1efc6bb44458f), [`d3f7ab5`](https://github.com/clerk/javascript/commit/d3f7ab5bd4254ed41fe7ad3241ec1ff12555384e), [`e9ed081`](https://github.com/clerk/javascript/commit/e9ed081fa357fc070b5a8839016e956153ad9716)]:
  - @clerk/shared@4.48.3

## 0.9.1

### Patch Changes

- Updated dependencies [[`8066057`](https://github.com/clerk/javascript/commit/80660572f80ff05150ce15d1d47f75122ea4561a), [`6977a93`](https://github.com/clerk/javascript/commit/6977a938f11a2618fe01923eae87a10fef64e420)]:
  - @clerk/shared@4.48.2

## 0.9.0

### Minor Changes

- **Breaking:** Remove the `placement` prop from `Icon`, along with the `data-icon` attribute it rendered. `Button` now tightens its padding on the side of an `Icon` placed directly before or after the label, read from its position. An icon inside a wrapper element no longer counts as leading or trailing, so the button keeps its text padding. Delete `placement` from your `Icon`s; TypeScript flags the ones left. ([#10910](https://github.com/clerk/javascript/pull/10910)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before                                           | After                   |
  | ------------------------------------------------ | ----------------------- |
  | `<Icon glyph={Plus} placement='inline-start' />` | `<Icon glyph={Plus} />` |

  Find usages with `git grep -nE "placement=\{?['\"]inline-|data-icon"`.

  The text label inside `Button` and `SubmitButton` now carries a `cl-button-label` class you can target in your styles.

- **Breaking:** Two helpers move onto their component's namespace. Behavior is unchanged; TypeScript flags the old imports. ([#10806](https://github.com/clerk/javascript/pull/10806)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before                                                         | After                          |
  | -------------------------------------------------------------- | ------------------------------ |
  | `usePanelTitle` from `@clerk/mosaic/components/panel`          | `Panel.usePanelTitle`          |
  | `sectionCompactStyles` from `@clerk/mosaic/components/section` | `Section.sectionCompactStyles` |

  Find usages with `git grep -nE "usePanelTitle|sectionCompactStyles"`.

  Every component and primitive on the Mosaic docs site now imports from its docs path:
  - Components from `@clerk/mosaic/components/<name>`: `ActionBar`, `Checkbox`, `Combobox`, `CopyButton`, `Dialog`, `Drawer`, `Flow`, `InputGroup`, `Link`, `Menu`, `Otp`, `Pagination`, `PasswordInput`, `PhoneInput`, `Reveal`, `Select`, `Separator`, `Spinner`, `Stepper`, `Switch`, `Tabs`, `TagInput`, `Tooltip` and `VisuallyHidden`
  - Headless primitives from `@clerk/mosaic/primitives/<name>`

  Components and compound primitives export one namespace plus their types, and helpers live on the namespace.

### Patch Changes

- Compound components imported from `@clerk/mosaic/components/*` (`Avatar`, `Banner`, `Card`, `DataList`, `EmptyState`, `Entity`, `Field`, `Item`, `Panel`, `Popover`, `Profile`, `Radio`, `Section`, `SegmentedControl`, `Switcher` and `Table`) can now be rendered from React Server Components, e.g. `<Avatar.Root>` in a Next.js App Router page. ([#10806](https://github.com/clerk/javascript/pull/10806)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Glyphs imported from `@clerk/mosaic/icons/glyphs/*` can now be passed to `Icon` from React Server Components, e.g. `<Icon glyph={External} />` in a Next.js App Router page. Before, the page failed to render with "Functions cannot be passed directly to Client Components". ([#10806](https://github.com/clerk/javascript/pull/10806)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`0a49e7e`](https://github.com/clerk/javascript/commit/0a49e7e71d8799f5dd0eecf1bece3e19c3b2d71b)]:
  - @clerk/shared@4.48.1

## 0.8.0

### Minor Changes

- **Breaking:** The Settings submenu in `UserButton` and `OrganizationSwitcher` now reads "Manage account" instead of "Manage profile", and its message key is renamed to match. TypeScript flags overrides that still use the old key. ([#10908](https://github.com/clerk/javascript/pull/10908)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before                                | After                                 |
  | ------------------------------------- | ------------------------------------- |
  | `userButton.manage.profile`           | `userButton.manage.account`           |
  | `organizationSwitcher.manage.profile` | `organizationSwitcher.manage.account` |

  Find usages with `git grep -nE "manage\.profile|manage: *\{"`.

- The combined organization and user switcher now shows the user's role in the active organization next to their identifier in the popup header, for example `cameron@clerk.com · Admin`. ([#10869](https://github.com/clerk/javascript/pull/10869)) by [@prestonwebdev](https://github.com/prestonwebdev)

### Patch Changes

- Fix a React "unique key" warning that `OAuthConsent` logged on every render in development. It came from copy that puts a link or button inside a styled part of the text, such as the redirect domain in the consent subtitle. ([#10888](https://github.com/clerk/javascript/pull/10888)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Switcher rows and menu items now use the primary foreground color for their text and icons at rest, instead of the secondary color that only darkened on hover. Trailing icons, such as the active checkmark and submenu chevrons, stay secondary. ([#10889](https://github.com/clerk/javascript/pull/10889)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`9f40d5c`](https://github.com/clerk/javascript/commit/9f40d5cb48807e6e4223f233e8b6e8bba96be2db)]:
  - @clerk/shared@4.48.0

## 0.7.0

### Minor Changes

- **Breaking:** Add a `Profile` component that shows the account's pages, the active organization's pages, or both. `<UserProfile />` now shows only the account's pages, and `<OrganizationProfile />` only the organization's. To keep both in one profile, render `<Profile />`. ([#10758](https://github.com/clerk/javascript/pull/10758)) by [@alexcarpenter](https://github.com/alexcarpenter)

  ```tsx
  <Profile />
  <Profile mode='user' />
  <Profile mode='organization' afterLeaveOrganizationUrl='/organizations' />
  ```

  `mode` defaults to `'combined'`. Without a `mode`, `Profile` follows `MosaicProvider`'s `profile.combined`, so `false` shows only the account's pages.

  With `experimental.newProfiles`, the profile a menu opens now matches the menu. `<UserButton />` and `<Switcher mode='user' />` open the account's pages, a lone `<OrganizationSwitcher />` opens the organization's pages, and only a combined `<Switcher />` opens one profile with both. `profile.combined: false` still splits a combined menu's profile in two.

  | Before                                           | After                                          |
  | ------------------------------------------------ | ---------------------------------------------- |
  | `<UserProfile />`                                | `<Profile />`                                  |
  | `<UserProfile combined />`                       | `<Profile />`                                  |
  | `<UserProfile combined={false} />`               | `<UserProfile />` or `<Profile mode='user' />` |
  | `<UserProfile organizationProfileProps={...} />` | `<Profile organizationProfileProps={...} />`   |

  To find the code to update, run:

  ```sh
  git grep -n '<UserProfile'
  ```

  New exported type: `ProfileProps`.

- **Breaking:** Add `Switcher`, the account and organization menu, and make `UserButton` list accounts only. `Switcher` takes `mode`: `'combined'` (the default) lists accounts and organizations, `'user'` lists accounts only, and `'organization'` lists organizations. `<UserButton />` is now `<Switcher mode='user' />` and `<OrganizationSwitcher />` is `<Switcher mode='organization' />`. Each mode takes only its own props, so TypeScript flags organization options on `UserButton` and `triggerVariant` outside `combined`. A `mode` chosen at runtime takes only the props every mode shares. ([#10752](https://github.com/clerk/javascript/pull/10752)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before                                                                                                          | After                                                    |
  | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
  | `<UserButton />` (accounts and organizations)                                                                   | `<Switcher />`                                           |
  | `<UserButton combined={false} />`                                                                               | `<UserButton />` or `<Switcher mode='user' />`           |
  | `<UserButton triggerVariant='condensed' />`                                                                     | `<Switcher triggerVariant='condensed' />`                |
  | Organization props on `UserButton` (`hidePersonal`, `afterSelectOrganizationUrl`, `createOrganizationUrl`, ...) | The same props on `Switcher`                             |
  | `UserButtonProps` (combined menu)                                                                               | `SwitcherProps`                                          |
  | `UserButtonProps` (user-only menu)                                                                              | `UserButtonProps`, which now takes account options only  |
  | `.cl-user-button-*` classes on the combined menu                                                                | `.cl-switcher-*`; `UserButton` keeps `.cl-user-button-*` |

  Find usages with `git grep -n -e "UserButton" -e "cl-user-button-"`.

- **Breaking:** Rename `Consent` to `OAuthConsent`. Behavior is unchanged; TypeScript flags the old names. ([#10870](https://github.com/clerk/javascript/pull/10870)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before                                            | After                                                         |
  | ------------------------------------------------- | ------------------------------------------------------------- |
  | `Consent`                                         | `OAuthConsent`                                                |
  | `ConsentProps`                                    | `OAuthConsentProps`                                           |
  | `consent.*` localization keys                     | `oauthConsent.*`                                              |
  | `consent_missing_client_id` error code            | `oauth_consent_missing_client_id`                             |
  | `consent_missing_redirect_uri` error code         | `oauth_consent_missing_redirect_uri`                          |
  | `.cl-consent-scopes` / `.cl-consent-redirect-url` | `.cl-oauth-consent-scopes` / `.cl-oauth-consent-redirect-url` |

  Find usages with `git grep -nE "(^|[^[:alnum:]_])(Consent(Props)?([^[:alnum:]_]|$)|consent[\"']?[[:space:]]*(\.[[:alpha:]]|:)|consent_missing_)|cl-consent-"`.

### Patch Changes

- Add component entry points: ([#10854](https://github.com/clerk/javascript/pull/10854)) by [@maxyinger](https://github.com/maxyinger)
  - `Card` from `@clerk/mosaic/components/card` and `Field` from `@clerk/mosaic/components/field`
  - `Popover` from `@clerk/mosaic/components/popover`
  - `ProviderButton` and `ProviderButtonGroup` from `@clerk/mosaic/components/provider-button`
  - `Switcher` from `@clerk/mosaic/components/switcher`: `Switcher.Root`, `Switcher.Trigger` and `Switcher.Popup`, and the content parts `Switcher.Header`, `Switcher.Separator`, `Switcher.Group`, `Switcher.Item` (with `ItemMedia`, `ItemContent`, `ItemLabel`, `ItemDescription` and `ItemTrailing`), `Switcher.Avatar` and `Switcher.BadgedAvatar`. `UserButton` and `OrganizationSwitcher` are built from them
  - The `Building`, `Checkmark`, `ChevronDown`, `ChevronRight`, `Cog6Teeth`, `EllipsisHorizontal`, `Key`, `SecurityLockSquare`, `SecurityPhone`, `SignOut`, `SwitchAccount` and `UsersAddRight` glyphs from `@clerk/mosaic/icons/glyphs/<name>`

- Updated dependencies [[`c71b7d3`](https://github.com/clerk/javascript/commit/c71b7d389f28393511b92e8d416bb6641d6b0ab0), [`2ab3bb8`](https://github.com/clerk/javascript/commit/2ab3bb881435dee9cf520e2e230f932e2c13b443)]:
  - @clerk/shared@4.47.0

## 0.6.0

### Minor Changes

- Export the `<Consent />` component. ([#10848](https://github.com/clerk/javascript/pull/10848)) by [@alexcarpenter](https://github.com/alexcarpenter)

### Patch Changes

- Export `Avatar`, `Badge`, `Banner`, `Button`, `DataList`, `EmptyState`, `Entity`, `Heading`, `Icon`, `Input`, `Item`, `Skeleton`, `Table` and `Text` from `@clerk/mosaic/components/<name>`, and the `External` glyph from `@clerk/mosaic/icons/glyphs/external`, the import paths Swingset documents. Style them with `@clerk/mosaic/styles.css`. ([#10754](https://github.com/clerk/javascript/pull/10754)) by [@djgould](https://github.com/djgould)

- Export `ActionMenu`, `Panel`, `Profile`, `Radio`, `Section` and `SegmentedControl` from `@clerk/mosaic/components/<name>`, and the `ArrowUpRight`, `Code`, `Plus`, `ShieldCheck` and `UserCircle` glyphs from `@clerk/mosaic/icons/glyphs/<name>`. Style them with `@clerk/mosaic/styles.css`. ([#10754](https://github.com/clerk/javascript/pull/10754)) by [@djgould](https://github.com/djgould)

- Updated dependencies [[`23ac615`](https://github.com/clerk/javascript/commit/23ac615a5f566c03685fb99dcef9b3ff58deadca), [`23ac615`](https://github.com/clerk/javascript/commit/23ac615a5f566c03685fb99dcef9b3ff58deadca)]:
  - @clerk/shared@4.46.0

## 0.5.0

### Minor Changes

- Picking a profile picture in `UserProfile`, or a logo in `OrganizationProfile` or `CreateOrganization`, now opens a dialog to crop it to a square before it uploads. Animated images upload as picked. ([#10784](https://github.com/clerk/javascript/pull/10784)) by [@alexcarpenter](https://github.com/alexcarpenter)

### Patch Changes

- Let the avatar and logo cropper zoom out until the whole image fits, so a wide logo or a tall photo can be uploaded without cutting it off. A JPEG zoomed out this way is saved as a PNG, so the area around it stays transparent. ([#10809](https://github.com/clerk/javascript/pull/10809)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`eb24fb0`](https://github.com/clerk/javascript/commit/eb24fb0a4bf55d25e8d7b19fc1d16bc4089cac35), [`eb24fb0`](https://github.com/clerk/javascript/commit/eb24fb0a4bf55d25e8d7b19fc1d16bc4089cac35)]:
  - @clerk/shared@4.45.1

## 0.4.0

### Minor Changes

- **Breaking:** Screen readers now announce `Combobox.Empty` when a search matches no options. It renders a polite `role="status"` `<div>` (it was a `<p>`) that stays mounted and shows its children only when nothing matches, so keep it in the popup or beside the list rather than rendering it conditionally. To make this work, `Combobox.Root` now owns the items, and `Combobox.Collection` only renders them: ([#10794](https://github.com/clerk/javascript/pull/10794)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before                                                                      | After                                                       |
  | --------------------------------------------------------------------------- | ----------------------------------------------------------- |
  | `<Combobox.Collection items={items} itemToStringLabel={toLabel}>`           | `<Combobox.Root items={items} itemToStringLabel={toLabel}>` |
  | `<Combobox.Collection empty={<Combobox.Empty>No results</Combobox.Empty>}>` | `<Combobox.Empty>No results</Combobox.Empty>` beside it     |
  | `{item => …}`                                                               | `{(item: Item) => …}`                                       |

  Without `items` on the root, `Combobox.Empty` always shows its children. The `ComboboxEmpty` ref is now an `HTMLDivElement`.

  Find usages with `git grep -nE "Combobox\.(Collection|Empty)|ComboboxEmpty"`.

## 0.3.0

### Minor Changes

- Add `Combobox.Media`, `Combobox.Label` and `Combobox.Detail` for composing a combobox option, styled through `.cl-combobox-option-media`, `.cl-combobox-option-label` and `.cl-combobox-option-detail`. `PhoneInput` builds its country options from these parts, which centers each country's name in its row and gives the flag, name and calling code targetable classes. ([#10764](https://github.com/clerk/javascript/pull/10764)) by [@alexcarpenter](https://github.com/alexcarpenter)

- `UserProfile` and `OrganizationProfile` now route their pages through a location instead of local state, which changes a few things for consumers: ([#10602](https://github.com/clerk/javascript/pull/10602)) by [@Ephem](https://github.com/Ephem)
  - The `defaultPage` prop is removed. A profile opens on the first page in its navigation, as the legacy components do. To open on another page, put it first with `pageOrder`, or open the profile as a modal with the `page` option.
  - A new `path` prop sets the base a profile's pages live under, `/user` and `/organization` by default. Two profiles on one page need different bases.
  - There is no path or hash mode yet, so urls are not updated, this will come in a later version.
  - A custom page whose `path` cannot be a route, because it is percent-encoded, starts with a colon, or is the URL segment of a built-in page such as `api-keys`, is left out of the navigation with a console warning instead of rendering a page that cannot be reached.

- **Breaking:** Simplify `Item` to one size and one look. Rows are always bordered and size to their content. TypeScript flags the removed props. ([#10665](https://github.com/clerk/javascript/pull/10665)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before                                                   | After                    |
  | -------------------------------------------------------- | ------------------------ |
  | `<Item.Root size='xs' \| 'md' \| 'lg'>`                  | `<Item.Root>`            |
  | `<Item.Root variant='outline' \| 'default'>`             | `<Item.Root>` (bordered) |
  | `<Item.Group variant='outline' \| 'default'>`            | `<Item.Group>`           |
  | `<Item.Separator />`                                     | Removed                  |
  | `.cl-item[data-size]`, `.cl-item-media[data-size]`       | Removed                  |
  | `.cl-item[data-variant]`, `.cl-item-group[data-variant]` | Removed                  |

  `Item.Label`'s `variant` is unchanged.

  Find usages with `git grep -nE "Item\.(Root|Group)[^>]*(size|variant)=|Item\.Separator|cl-item(-media|-group)?\[data-(size|variant)"`.

- **Breaking:** Rename the `.cl-` classes on `Menu` item parts to match the `<row>-<part>` scheme used by `Select` and `Combobox`. Components and props are unchanged; only the classes change. ([#10763](https://github.com/clerk/javascript/pull/10763)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before              | After                    |
  | ------------------- | ------------------------ |
  | `cl-menu-media`     | `cl-menu-item-media`     |
  | `cl-menu-label`     | `cl-menu-item-label`     |
  | `cl-menu-indicator` | `cl-menu-item-indicator` |

  Find usages with `git grep -n "cl-menu-media\|cl-menu-label\|cl-menu-indicator"`.

- Configure the profile on `MosaicProvider` with the new `profile` prop, so `UserButton`, `OrganizationSwitcher` and `UserProfile` share one setup. This makes pairings like a user-only `UserButton` beside an `OrganizationSwitcher` with one combined profile possible. ([#10546](https://github.com/clerk/javascript/pull/10546)) by [@alexcarpenter](https://github.com/alexcarpenter)

  ```tsx
  <MosaicProvider profile={{ combined: true, userProfileProps, organizationProfileProps }}>
    <OrganizationSwitcher />
    <UserButton combined={false} />
  </MosaicProvider>
  ```

  Breaking changes:
  - `UserButton`: `mode` is replaced by `combined`, which only decides what the menu lists. `mode='user'` becomes `combined={false}`, and to keep the account-only profile too, also set `profile={{ combined: false }}` on `MosaicProvider`.
  - `UserButton` and `OrganizationSwitcher`: `userProfileProps` and `organizationProfileProps` move to `MosaicProvider`'s `profile`.
  - `UserButton` and `OrganizationSwitcher`: `userProfileUrl` and `organizationProfileUrl` move to `MosaicProvider`'s `profile`.
  - `UserButton` and `OrganizationSwitcher`: `userProfileMode` and `organizationProfileMode` are removed. Setting a URL routes there, and leaving it out opens the modal.
  - `UserButton` and `OrganizationSwitcher`: `appearance` is no longer accepted in `userProfileProps` or `organizationProfileProps`.
  - `UserButton` and `OrganizationSwitcher`: link items (`href`) are no longer accepted in `customPages`.
  - `UserButton` and `OrganizationSwitcher`: `afterLeaveOrganizationUrl` moves to `profile.organizationProfileProps`, which also takes `apiKeysProps`.
  - `UserProfile`: `mode` is replaced by `combined`. When unset it follows `profile.combined`, and it also picks up the provider's profile props, with its own props winning. `OrganizationProfile` picks them up the same way.
  - With `experimental.newProfiles`, `OrganizationSwitcher` now opens the combined profile by default. Set `profile={{ combined: false }}` for the standalone organization profile.
  - The `UserProfileMode` type is removed.

### Patch Changes

- `PhoneInput` requires `countryTriggerLabel`, `countryPopupLabel`, and `countrySearchLabel`, which set the accessible names of its country trigger, popup, and search input. The country picker in UserProfile's add phone number and add SMS verification dialogs can now be localized through the `userProfile.phone.addDialog.phone.*` keys. ([#10694](https://github.com/clerk/javascript/pull/10694)) by [@austincalvelage](https://github.com/austincalvelage)

- Draw the divider above a card footer that follows a multi-step flow, and match the OAuth consent "Signed in as" text size to the other task footers. ([#10591](https://github.com/clerk/javascript/pull/10591)) by [@kylemac](https://github.com/kylemac)

- Reduce option re-renders in `Combobox`, `Autocomplete` and `Select`. ([#10621](https://github.com/clerk/javascript/pull/10621)) by [@alexcarpenter](https://github.com/alexcarpenter)

- On touch devices, link buttons no longer show their underline after a tap. With reduced motion turned on, `Drawer` now opens at its resting position instead of starting below it for a frame. ([#10692](https://github.com/clerk/javascript/pull/10692)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Fix the resend countdown in the email, phone and SMS verification dialogs staying locked too long after the device sleeps or the tab is throttled in the background. ([#10619](https://github.com/clerk/javascript/pull/10619)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Fix the organization profile's page order when `OrganizationSwitcher` or `UserButton` opens the legacy profile for a member who can manage the SSO bypass allowlist. The Security page now stays where `pageOrder` puts it instead of moving to the top. ([#10546](https://github.com/clerk/javascript/pull/10546)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Add `Radio.Card`, a radio laid out as an `Item` row that picks its `value` when clicked anywhere. Fill it with `Radio.Media` and `Radio.Content`, which holds `Radio.Label` and an optional `Radio.Description`. `Radio.Group` takes `layout='stack' | 'grid'`, and `Radio.Section` splits a group into titled sets. ([#10665](https://github.com/clerk/javascript/pull/10665)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`12ef401`](https://github.com/clerk/javascript/commit/12ef401940fc71bd45a6c635f8e670cc5d556d35), [`57b4e0b`](https://github.com/clerk/javascript/commit/57b4e0bfef0dcddc9428efab949547f15600a0f6), [`6bb6ecb`](https://github.com/clerk/javascript/commit/6bb6ecb2b159e98fbebe768f898bdb64cecb007c), [`85afdd1`](https://github.com/clerk/javascript/commit/85afdd1ae903adbf04ec9529de4496423f77343d)]:
  - @clerk/shared@4.45.0

## 0.2.2

### Patch Changes

- Drop an image onto the profile picture row in `UserProfile` or the logo row in `OrganizationProfile` to upload it. While a file is dragged over the row, the avatar darkens and shows an upload icon. `FileUpload.Dropzone` now ignores drags that carry no files, such as selected text or links. ([#10601](https://github.com/clerk/javascript/pull/10601)) by [@alexcarpenter](https://github.com/alexcarpenter)

- The logo picker in `CreateOrganization` now matches `UserProfile` and `OrganizationProfile`: once a logo is chosen, the Upload button is replaced by a menu to change or remove it, and an image can be dropped onto the row. Clicking the Logo label opens the file picker, and a rejected file's error now shows below the row instead of replacing the description. In all three, dragging a file of an unsupported type over the avatar shows a blocked icon instead of the upload arrow. In `OrganizationProfile`, the logo menu no longer shows icons, and its Remove item now uses the destructive color, as in `UserProfile`. ([#10604](https://github.com/clerk/javascript/pull/10604)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Controls such as inputs, selects, checkboxes, radios and outline buttons keep the stronger `--cl-color-border`, while containers and dividers (cards, sections, tables, menus, the profile nav) use `--cl-color-border-subtle`. The two are now 12 and 8 percent washes in both modes, which makes light-mode controls firmer and leaves containers close to where they were. The profile opened in a dialog draws a border. Outline buttons fill with the surface color, and their hover and pressed states tint that fill. Banners, badges, toasts and the tag-input error use the `-subtle` tokens, and the neutral badge and banner use `--cl-color-neutral-subtle`. ([#10496](https://github.com/clerk/javascript/pull/10496)) by [@prestonwebdev](https://github.com/prestonwebdev)

- Fix keyboard navigation in tabs and accordions. The tab stop now lands on the selected tab even when it isn't the first, and arrow keys pressed in a field inside an accordion panel stay with that field. `ActionBar.Root` now calls `onFocus` and `onBlur` handlers passed by consumers. ([#10573](https://github.com/clerk/javascript/pull/10573)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Confirm dialogs now stay busy until their action finishes, even after you cancel a reverification prompt, and they can't be reopened or confirmed a second time while the request is in flight. ([#10628](https://github.com/clerk/javascript/pull/10628)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Keep keyboard focus on the input while saving an organization name or slug, renaming a passkey, verifying an authenticator code, or sending organization invitations. Focus previously dropped to the page. ([#10618](https://github.com/clerk/javascript/pull/10618)) by [@alexcarpenter](https://github.com/alexcarpenter)

- - Fixed an issue where an outgoing Flow step could show content from an update that never appeared on screen. ([#10651](https://github.com/clerk/javascript/pull/10651)) by [@dstaley](https://github.com/dstaley)

  - Fixed an issue where adding a tag while a controlled TagInput update was still pending could use the pending tag list instead of the list shown on screen.

- Move the OAuth consent redirect domain helper into `@clerk/shared` so it can be shared across UI packages. No behavior change. ([#10218](https://github.com/clerk/javascript/pull/10218)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Form submit buttons now show their pending state and keep focus while the form submits, instead of looking disabled. ([#10627](https://github.com/clerk/javascript/pull/10627)) by [@alexcarpenter](https://github.com/alexcarpenter)

- `IconFrame` and `Avatar` now share one size scale and set of corner radii: `xs`, `sm`, `md` and `lg` are 24, 32, 40 and 48px. `IconFrame` sizes are now `xs`, `sm`, `md` and `lg` and the default is `md` (40px), replacing `sm`, `md`, `lg` and `xl`. `Avatar` `md` is 40px instead of 38px, square `Avatar` at `md` has a 6px radius instead of 8px, and provider icons in the connected accounts, enterprise accounts and Web3 wallets sections are 16px instead of 20px. ([#10600](https://github.com/clerk/javascript/pull/10600)) by [@prestonwebdev](https://github.com/prestonwebdev)

- Keep the phone entry screen pending until the first verification code is sent in `UserProfile`. Disable Cancel while verifying or resending a phone verification code. ([#10561](https://github.com/clerk/javascript/pull/10561)) by [@austincalvelage](https://github.com/austincalvelage)

- Updated dependencies [[`88c99e3`](https://github.com/clerk/javascript/commit/88c99e3762d6f8ce8e198ee027bd3b1c77414ffc)]:
  - @clerk/shared@4.44.1

## 0.2.1

### Patch Changes

- Tighten component motion. Input hover and focus now appear instantly and fade on the way out, toasts leave faster than they arrive, hover and press feedback on `Checkbox`, `Radio`, the `Drawer` handle, the switcher trigger and the tag remove button responds instantly, and the `Table` expand icon respects `prefers-reduced-motion`. ([#10578](https://github.com/clerk/javascript/pull/10578)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Preserve verification code delivery errors and resend cooldowns when navigating to other methods or help and back in UserProfile. ([#10564](https://github.com/clerk/javascript/pull/10564)) by [@austincalvelage](https://github.com/austincalvelage)

- Show the generic error message in the `UserProfile` add email and add phone dialogs when sending a verification fails with a Clerk response that carries no error details. Previously these dialogs showed no message. ([#10563](https://github.com/clerk/javascript/pull/10563)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Add `Card.Media`, a slot for a logo, icon or image at the top of `Card.Header`, with 24px of space below it. Style it with `.cl-card-media`. `Card.Header` also takes an `align` prop, `start` by default, so `align='center'` centers its content. ([#10590](https://github.com/clerk/javascript/pull/10590)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Align the corners of `Select`, `Combobox`, `Menu` and `PhoneInput` options and `ActionBar` buttons with their surrounding surface. These radii now follow `--cl-radius-lg` and `--cl-spacing` rather than `--cl-radius-md`, so an override of `--cl-radius-md` no longer changes them. ([#10579](https://github.com/clerk/javascript/pull/10579)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Center the pending spinner on an `OrganizationList` row in a trailing column that mirrors the row's avatar, instead of pressing it against the row's edge. ([#10607](https://github.com/clerk/javascript/pull/10607)) by [@alexcarpenter](https://github.com/alexcarpenter)

- When users are asked to confirm their identity again, they can now use a passkey set up as their second step, as long as their browser supports passkeys. ([#10570](https://github.com/clerk/javascript/pull/10570)) by [@austincalvelage](https://github.com/austincalvelage)

- Add `<UserAvatar />`, which shows the signed-in user's profile image. It takes `shape`, `size` and `fallback`, renders nothing when nobody is signed in, and can be styled through `.cl-user-avatar`. ([#10500](https://github.com/clerk/javascript/pull/10500)) by [@kylemac](https://github.com/kylemac)

- Fix the `OrganizationList` loading skeleton. Avatar placeholders now match the size of the loaded avatars instead of shrinking to the width of the initials, and the personal account row is shown unless `hidePersonal` is set. ([#10608](https://github.com/clerk/javascript/pull/10608)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Preserve all errors during UserProfile reverification. Show errors for the active password or code beside that field, and unrelated errors in a banner without marking the field invalid. ([#10558](https://github.com/clerk/javascript/pull/10558)) by [@austincalvelage](https://github.com/austincalvelage)

- Updated dependencies [[`917748a`](https://github.com/clerk/javascript/commit/917748ab54aa75ae073bfb07b31938a1c193794a), [`064bab8`](https://github.com/clerk/javascript/commit/064bab8220547de81c98d8f9d521968228935598)]:
  - @clerk/shared@4.44.0

## 0.2.0

### Minor Changes

- **Breaking:** Replace and remove color tokens. TypeScript does not flag these, so find usages with `git grep -nE -e '--cl-color-(background|brand-secondary)'`. ([#10493](https://github.com/clerk/javascript/pull/10493)) by [@prestonwebdev](https://github.com/prestonwebdev)

  | Before                         | After                                                                                                                      |
  | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
  | `--cl-color-background`        | `--cl-color-page` for the profile shell, `--cl-color-surface` for anything raised on it, such as cards, menus and controls |
  | `--cl-color-background-subtle` | `--cl-color-surface-subtle`                                                                                                |
  | `--cl-color-brand-secondary`   | Removed, with no direct replacement. Choose another token by where it is used.                                             |

  Dark mode gives the profile its own shell color. `--cl-color-background` is replaced by `--cl-color-page`, the base layer (near-black in dark mode, white in light), which backs the profile shell. A new `--cl-color-surface` backs everything raised on it, such as cards, sections, menus, popovers and controls, and the gray ramp mixes into it. The surface is derived from the page (neutral mixed 5 percent into it in dark mode, white mixed 60 percent into it in light mode), so retinting `--cl-color-page` retints the shell, the surface and the ramp together, and with the default white page the shell, surface and borders look the same in light mode. `--cl-color-background-subtle` is renamed `--cl-color-surface-subtle`.

  Brand and the negative, positive and warning colors now share one set of derived tokens: `-foreground`, `-subtle`, `-border` and `-alpha-100|200|300`, so overriding a seed retints its companions. `-foreground` flips to dark text in dark mode for brand, positive and warning, where white would fail, while negative keeps white text. `--cl-color-brand-secondary` is removed. `--cl-color-neutral-subtle` is new. `--cl-color-border` and `--cl-color-border-subtle` are now neutral washes (7 and 4 percent in light mode, 12 and 8 in dark mode), so they stay visible on the surface and faded fills.

  In light mode the negative, positive and warning colors are slightly darker so their text passes contrast on their own `-subtle` fill, `--cl-color-foreground-secondary` is a little darker, and `--cl-color-input-placeholder` has its own value that now passes contrast on the field.

- **Breaking:** Nest localization keys under the component they appear in, for example `userProfileMfa.label` is now `userProfile.mfa.label`. Update any `localization` overrides that use the old keys, written as nested objects or dot paths; TypeScript flags each one. Keys below a root stay the same unless listed here. ([#10458](https://github.com/clerk/javascript/pull/10458)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before                                 | After                                     |
  | -------------------------------------- | ----------------------------------------- |
  | `apiKeysTable`                         | `apiKeys`                                 |
  | `membersTableTab`                      | `organizationProfile.members.list`        |
  | `invitationsTableTab`                  | `organizationProfile.members.invitations` |
  | `requestsTableTab`                     | `organizationProfile.members.requests`    |
  | `organizationProfileInviteMembers`     | `organizationProfile.members.invite`      |
  | `organizationProfileProfileSection`    | `organizationProfile.profile`             |
  | `organizationProfileDangerSection`     | `organizationProfile.danger`              |
  | `userProfileProfileSection`            | `userProfile.profile`                     |
  | `userProfileContact`                   | `userProfile.contact`                     |
  | `userProfileContact.email`             | `userProfile.email`                       |
  | `userProfileContact.phone`             | `userProfile.phone`                       |
  | `userProfileAddEmail`                  | `userProfile.email.addDialog`             |
  | `userProfileAddPhone`                  | `userProfile.phone.addDialog`             |
  | `userProfileConnectedAccounts`         | `userProfile.connectedAccounts`           |
  | `userProfileEnterpriseAccountsSection` | `userProfile.enterpriseAccounts`          |
  | `userProfileWeb3Wallets`               | `userProfile.web3Wallets`                 |
  | `userProfilePasswordSection`           | `userProfile.password`                    |
  | `userProfilePasskeys`                  | `userProfile.passkeys`                    |
  | `userProfileMfa`                       | `userProfile.mfa`                         |
  | `userProfileAddSms`                    | `userProfile.mfa.addSms`                  |
  | `userProfileAddAuthenticator`          | `userProfile.mfa.addAuthenticator`        |
  | `userProfileAuthenticatorSetup`        | `userProfile.mfa.authenticatorSetup`      |
  | `userProfileBackupCodes`               | `userProfile.mfa.backupCodes`             |
  | `userProfileActiveDevices`             | `userProfile.activeDevices`               |
  | `userProfileDangerSection`             | `userProfile.danger`                      |

  Keys under `reverification` are also renamed:

  | Before                                                                                                   | After                                              |
  | -------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
  | `alternativeMethods.title`, `.description`                                                               | `methods.title`, `.description`                    |
  | `alternativeMethods.blockButton__<method>`                                                               | `methods.<method>`                                 |
  | `alternativeMethods.actionText`                                                                          | `methods.helpText`                                 |
  | `alternativeMethods.actionLink`                                                                          | `methods.help`                                     |
  | `alternativeMethods.getHelp.title`, `.description`                                                       | `help.title`, `.description`                       |
  | `alternativeMethods.getHelp.blockButton__emailSupport`                                                   | `help.emailSupport`                                |
  | `backupCodeMfa.*`                                                                                        | `backupCode.*`                                     |
  | `formFieldLabel__backupCode`                                                                             | `backupCode.label`                                 |
  | `formFieldLabel__password`                                                                               | `password.label`                                   |
  | `formFieldInputPlaceholder__password`                                                                    | `password.placeholder`                             |
  | `formFieldAction__showPassword`, `formFieldAction__hidePassword`                                         | `password.showPassword`, `.hidePassword`           |
  | `emailCode.formTitle`, `phoneCode.formTitle`, `totpMfa.formTitle`                                        | `emailCode.label`, `phoneCode.label`, `totp.label` |
  | `emailCode.resendButton`, `phoneCode.resendButton`                                                       | `emailCode.resend`, `phoneCode.resend`             |
  | `totpMfa.title`, `.description`                                                                          | `totp.title`, `.description`                       |
  | `phoneCodeMfa.*`                                                                                         | `phoneCode.*`, with the renames above              |
  | `error.closeButton`                                                                                      | `error.close`                                      |
  | `backButton`                                                                                             | `back`                                             |
  | `formButtonPrimary`                                                                                      | `continue`                                         |
  | `footerActionLink__useAnotherMethod`                                                                     | `useAnotherMethod`                                 |
  | `unstable__errors__generic`                                                                              | `attemptFailed`                                    |
  | `passkey.blockButton__passkey`, `password.actionLink`, `formButtonReset`, `identityPreviewEditButton__*` | Removed. Delete the override.                      |

  Find usages with:

  ```sh
  git grep -nE -e 'apiKeysTable|(members|invitations|requests)TableTab|organizationProfile(InviteMembers|DangerSection|ProfileSection)' \
    -e 'userProfile(ActiveDevices|AddEmail|AddPhone|AddAuthenticator|AddSms|AuthenticatorSetup|BackupCodes|ConnectedAccounts|Contact|DangerSection|EnterpriseAccountsSection|Mfa|Passkeys|PasswordSection|ProfileSection|Web3Wallets)'
  ```

- **Breaking:** Rename two `UserButton` and `OrganizationSwitcher` props. Values and defaults are unchanged; TypeScript flags each old name. ([#10554](https://github.com/clerk/javascript/pull/10554)) by [@alexcarpenter](https://github.com/alexcarpenter)

  | Before               | After              |
  | -------------------- | ------------------ |
  | `renderTriggerLabel` | `showTriggerLabel` |
  | `renderTriggerBadge` | `triggerBadge`     |

  Find usages with `git grep -nE 'renderTrigger(Label|Badge)'`.

### Patch Changes

- Fix hover-enabled menus, such as the `UserButton` account and settings flyouts, sometimes closing when the pointer moved toward an item after the menu was opened with a click. ([#10533](https://github.com/clerk/javascript/pull/10533)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Fix the user profile modal's return from a redirect on Next.js App Router apps: the URL change now reaches the router, so `useSearchParams` no longer keeps the removed param and going back no longer reloads the page. History state that isn't a plain object is also kept intact. ([#10550](https://github.com/clerk/javascript/pull/10550)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Ellipsis menus, the dialog and card close buttons, the Cancel buttons in the confirmation, delete and rename dialogs, and the reverification Back button and resend and help links use the neutral color instead of the brand color, and the "You" badge in the members table is neutral. Field labels use the neutral text color, and disabled inputs and tag inputs are tinted with the neutral color. Email and phone values in the user profile use the primary text color. An interactive row's icon darkens fully on hover, and an outlined interactive row firms up its border on hover. ([#10494](https://github.com/clerk/javascript/pull/10494)) by [@prestonwebdev](https://github.com/prestonwebdev)

- The user profile modal now reopens on the Account page after a user leaves it to connect or reconnect a social or enterprise account, or to verify an email address through enterprise SSO. Mosaic no longer sends `__clerk_modal_state` on these redirects, so returning from them no longer opens the legacy profile modal. ([#10545](https://github.com/clerk/javascript/pull/10545)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Suppress organization invitation success notifications when the members panel closes or the active organization or session changes before the invitation finishes. ([#10551](https://github.com/clerk/javascript/pull/10551)) by [@austincalvelage](https://github.com/austincalvelage)

- Updated dependencies [[`debfc72`](https://github.com/clerk/javascript/commit/debfc72bc2f49a004b20365773824b283bc3cda0)]:
  - @clerk/shared@4.43.1

## 0.1.15

### Patch Changes

- Fix menu rows in `<UserButton />` and `<OrganizationSwitcher />` showing the browser's default button border and background on pages without a CSS reset. ([#10466](https://github.com/clerk/javascript/pull/10466)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`4ce996f`](https://github.com/clerk/javascript/commit/4ce996ff283e6bee334109a245aaa7384b7e38e5)]:
  - @clerk/shared@4.43.0

## 0.1.14

### Patch Changes

- Fix primitive parts dropping their own event handler, `className` or `style` when a consumer passes `undefined` for that prop. For example, `<Dialog.Trigger onClick={undefined}>` now still opens the dialog. ([#10433](https://github.com/clerk/javascript/pull/10433)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Fix the gap around the badge on the UserButton avatar breaking when the avatar or its badge is resized. `.cl-user-button-avatar` now reads `--cl-avatar-badge-size`, `--cl-avatar-badge-gap` and `--cl-avatar-badge-offset`, and the cutout behind the badge follows them. ([#10455](https://github.com/clerk/javascript/pull/10455)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Add a `direction` prop to `MosaicProvider` (`'ltr' | 'rtl'`, default `'ltr'`). Arrow-key navigation in tabs, segmented controls, one-time code inputs, tag inputs, and nested menus now follows this prop instead of the nearest `dir` attribute. Pages that render right-to-left should pass `direction="rtl"`. ([#10420](https://github.com/clerk/javascript/pull/10420)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Filled icon frames now use a translucent background, so they darken with the row on hover instead of showing as a lighter patch. The reverification method picker's icon frames no longer have a border. ([#10423](https://github.com/clerk/javascript/pull/10423)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Darken `--cl-color-foreground-secondary` in light mode so secondary text meets WCAG AA contrast on both the default and subtle backgrounds. ([#10459](https://github.com/clerk/javascript/pull/10459)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Fix the `UserButton` and `OrganizationSwitcher` trigger badge flickering when the popup opens with an inline `renderTriggerBadge` function. The badge is now only requested again when the displayed user, organization or session changes, and each request uses the latest `renderTriggerBadge` you pass. ([#10456](https://github.com/clerk/javascript/pull/10456)) by [@alexcarpenter](https://github.com/alexcarpenter)

## 0.1.13

### Patch Changes

- Add `selfServeDirectorySyncEnabled` to `OrganizationResource`. Self-serve Directory Sync is now enabled per organization by this setting instead of following `selfServeSSOEnabled`. In `<OrganizationProfile />`, the Security page now appears for organizations that have only Directory Sync enabled, and their admins can manage the connection's directory. Organizations that have self-serve SSO without Directory Sync no longer see the Directory Sync section. ([#10374](https://github.com/clerk/javascript/pull/10374)) by [@kalafut](https://github.com/kalafut)

- Correct secondary text, brand colors, and status backgrounds and borders in light and dark modes to match the Mosaic design palette. Align dark input backgrounds with the surrounding surface and keep translucent error highlights red in both modes. ([#10375](https://github.com/clerk/javascript/pull/10375)) by [@austincalvelage](https://github.com/austincalvelage)

- Updated dependencies [[`0a6e367`](https://github.com/clerk/javascript/commit/0a6e3678ccc032ce9f00908bc125510e98b5a835), [`cf9c897`](https://github.com/clerk/javascript/commit/cf9c897afb10c0a8a8155ddc8b3bc2534032bcff)]:
  - @clerk/shared@4.42.0

## 0.1.12

### Patch Changes

- Prevent actions in `UserButton` and `OrganizationSwitcher` menus from activating during the closing animation. ([#10366](https://github.com/clerk/javascript/pull/10366)) by [@austincalvelage](https://github.com/austincalvelage)

- Reduce the size of the published bundle by only including the icons that Mosaic components render. Icon overrides passed to `MosaicProvider` through `icons` work as before. ([#10309](https://github.com/clerk/javascript/pull/10309)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Fix the OKX Wallet logo in the user profile Web3 wallets section so it follows the text color and stays visible in dark mode. ([#10370](https://github.com/clerk/javascript/pull/10370)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Fix the password visibility toggle in the reverification dialog. ([#10345](https://github.com/clerk/javascript/pull/10345)) by [@mwickett](https://github.com/mwickett)

- Fix the keyboard focus ring on `UserButton` and `OrganizationSwitcher` rows being covered by the row below it. ([#10381](https://github.com/clerk/javascript/pull/10381)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`8c3739d`](https://github.com/clerk/javascript/commit/8c3739dd7027335dc0a625e856daf5b3e482b8df), [`0334b05`](https://github.com/clerk/javascript/commit/0334b0539bd7058a5e02520d519a20eefe84659c)]:
  - @clerk/shared@4.41.1

## 0.1.11

### Patch Changes

- Add support for supplying an async function to `renderTriggerBadge` for `UserButton` and `OrganizationSwitcher` which allows supplying custom label text for the badge rendered alongside the trigger's label. ([#10287](https://github.com/clerk/javascript/pull/10287)) by [@dstaley](https://github.com/dstaley)

- An organization joined by accepting an invitation in `UserButton` or `OrganizationSwitcher` now stays listed right away, even before it appears in the loaded memberships, and selecting it follows `afterSelectOrganizationUrl`. ([#10280](https://github.com/clerk/javascript/pull/10280)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Menu items now use the secondary foreground color at rest and the primary foreground color on hover, matching the `UserButton` menu rows. ([#10281](https://github.com/clerk/javascript/pull/10281)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Fix menus in Safari not opening on the first click when their trigger already had focus, such as right after a dialog closes and returns focus to it. ([#10306](https://github.com/clerk/javascript/pull/10306)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Add `PortalProvider` to render Mosaic overlays into a custom container, and stop the page from shifting when a Mosaic overlay opens while another library has already locked scrolling. ([#10299](https://github.com/clerk/javascript/pull/10299)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Stop the page from shifting when a Mosaic overlay opens on a page that does not scroll. ([#10312](https://github.com/clerk/javascript/pull/10312)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`e5cfdff`](https://github.com/clerk/javascript/commit/e5cfdffc768f99a3be50a10ef247f5dbe8b3ed18)]:
  - @clerk/shared@4.41.0

## 0.1.10

### Patch Changes

- `<UserButton />` in `combined` mode now defaults to a larger trigger that badges the active organization with the user's avatar. Pass `triggerVariant='condensed'` to keep the previous, smaller trigger. ([#10279](https://github.com/clerk/javascript/pull/10279)) by [@alexcarpenter](https://github.com/alexcarpenter)

## 0.1.9

### Patch Changes

- Remove the `organization` option from `UserButton`'s `mode` prop. `mode` now accepts `combined` (the default) or `user`. For an organization-only switcher, use the new `OrganizationSwitcher` export. ([#10129](https://github.com/clerk/javascript/pull/10129)) by [@alexcarpenter](https://github.com/alexcarpenter)

- The name shown in the `UserButton` and `OrganizationSwitcher` trigger can now be styled with the `.cl-user-button-trigger-label` and `.cl-organization-switcher-trigger-label` classes. ([#10261](https://github.com/clerk/javascript/pull/10261)) by [@alexcarpenter](https://github.com/alexcarpenter)

- `UserButton` now leads with the active organization, and `UserButton` and `OrganizationSwitcher` move **Settings** and **Invite members** from the header into rows below the organization list. ([#10159](https://github.com/clerk/javascript/pull/10159)) by [@alexcarpenter](https://github.com/alexcarpenter)

## 0.1.8

### Patch Changes

- Updated dependencies [[`dcb03d3`](https://github.com/clerk/javascript/commit/dcb03d3c6d4597b029e39ef3eebc2ec681bb48b1), [`31c1930`](https://github.com/clerk/javascript/commit/31c1930f0d4933cf952133c784692cb5159a7659)]:
  - @clerk/shared@4.40.0

## 0.1.7

### Patch Changes

- Rename the `userButton.workspaces` localization keys to `userButton.organizations`. Update any overrides of `userButton.workspaces.*` to use `userButton.organizations.*`. ([#10072](https://github.com/clerk/javascript/pull/10072)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Show the active organization's name, instead of the account's email or username, under the user's name in the `UserButton` popover header when an organization is active in combined mode. ([#10096](https://github.com/clerk/javascript/pull/10096)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`568c668`](https://github.com/clerk/javascript/commit/568c6689ab25972f66c44e0fb72f025c2d56a7c0)]:
  - @clerk/shared@4.39.1

## 0.1.6

### Patch Changes

- Update `UserButton` to the latest designs. Combined mode always leads with the account, and the `modePriority` prop is removed. **Settings** opens organization and profile settings, and **Sign out of all accounts** moves into the **Switch account** menu. ([#10002](https://github.com/clerk/javascript/pull/10002)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`2654caa`](https://github.com/clerk/javascript/commit/2654caaecb9f59d3bd4103a1e12425bc04760260)]:
  - @clerk/shared@4.39.0

## 0.1.5

### Patch Changes

- Updated dependencies [[`f6937c8`](https://github.com/clerk/javascript/commit/f6937c84e5fc02b520e12908df804f62e9970e2c)]:
  - @clerk/shared@4.38.0

## 0.1.4

### Patch Changes

- `Menu.Popup` now holds its contents while it animates closed. ([#9813](https://github.com/clerk/javascript/pull/9813)) by [@maxyinger](https://github.com/maxyinger)

- Stop showing keyboard focus rings on menu items when a menu is opened and hovered with the mouse. Focus rings still appear when navigating the menu with the keyboard. ([#9986](https://github.com/clerk/javascript/pull/9986)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`c8eb8d5`](https://github.com/clerk/javascript/commit/c8eb8d5beb6b85b7ca056191c8ae60a296065cda)]:
  - @clerk/shared@4.37.1

## 0.1.3

### Patch Changes

- Remove the `modePriority` prop from `UserButton`. The header now follows what it leads with: an active organization offers Settings and Invite, and an account offers Settings and Sign out. ([#9807](https://github.com/clerk/javascript/pull/9807)) by [@alexcarpenter](https://github.com/alexcarpenter)

  The rows in the `UserButton` popup are now themed through their own `.cl-user-button-item` slots (`-media`, `-content`, `-label`, `-description`, `-trailing`), plus `.cl-user-button-group` and `.cl-user-button-separator`, instead of the shared `.cl-item` slots.

- Bring back the `modePriority` prop on `UserButton`. With `modePriority='user'`, a combined `UserButton` leads with the account, and its avatar is badged with the active organization in both the trigger and the header. The badged avatar is themed through `.cl-user-button-avatar` and `.cl-user-button-avatar-badge`. ([#9951](https://github.com/clerk/javascript/pull/9951)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`6a14691`](https://github.com/clerk/javascript/commit/6a14691f8d98dcafd3956e1ea97cb35d56a34864), [`0ee4ee2`](https://github.com/clerk/javascript/commit/0ee4ee2b49286a8cae5f251ec997f30c8a863205), [`7a3fcf5`](https://github.com/clerk/javascript/commit/7a3fcf5b2d536b4e444920a3e87c4f70da3487ba), [`69c1b9c`](https://github.com/clerk/javascript/commit/69c1b9c886ab0860a9af12872235b6e492b2b2d0), [`d9cf0f2`](https://github.com/clerk/javascript/commit/d9cf0f29ea2ef8388bbd5736007ca71f9411bf42)]:
  - @clerk/shared@4.37.0

## 0.1.2

### Patch Changes

- Updated dependencies [[`645a532`](https://github.com/clerk/javascript/commit/645a5327d9c7cae8052e39958ec4d737457d179a), [`84ee588`](https://github.com/clerk/javascript/commit/84ee588a712ffa0bb2988531d7a2727c9e06ac37), [`4e538ac`](https://github.com/clerk/javascript/commit/4e538ac07ed412706516531d9be9696bbd31bf24)]:
  - @clerk/shared@4.36.0

## 0.1.1

### Patch Changes

- Updated dependencies [[`b3af79e`](https://github.com/clerk/javascript/commit/b3af79e946aaa403595b31e472b07b138db39dc6), [`cc6f11a`](https://github.com/clerk/javascript/commit/cc6f11af564b62daf186f9721594efd864ce093f), [`d46b544`](https://github.com/clerk/javascript/commit/d46b5446e89f15c5532bfbbc09fdc05a0fbcbf8d), [`f50f48c`](https://github.com/clerk/javascript/commit/f50f48cf3c67807c8def30d4a6d29d6c7bf904d2)]:
  - @clerk/shared@4.35.0

## 0.1.0

### Minor Changes

- Add `@clerk/mosaic`, an experimental standalone package for next generation Clerk components. ([#9765](https://github.com/clerk/javascript/pull/9765)) by [@Ephem](https://github.com/Ephem)

  If you try this out, make sure to pin your version as breaking changes can happen in minors.

- `Avatar` now draws a 1px inset outline over its image and fallback so it keeps an edge against a matching background. Pass `bordered={false}` to `Avatar.Root` to drop it. ([#9815](https://github.com/clerk/javascript/pull/9815)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Export `MosaicProvider` to enable customizing messages and icons within the new components. ([#9801](https://github.com/clerk/javascript/pull/9801)) by [@alexcarpenter](https://github.com/alexcarpenter)

### Patch Changes

- Update link button to use underline position from font over hardcoded offset ([#9796](https://github.com/clerk/javascript/pull/9796)) by [@maxyinger](https://github.com/maxyinger)

- `@floating-ui/react` is now installed as a dependency of `@clerk/mosaic` instead of being bundled into its output, so apps that already use it can share a single copy. ([#9819](https://github.com/clerk/javascript/pull/9819)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Internal: the primitives previously in the private `@clerk/headless` package (Accordion, Dialog, Select, etc.) now live inside `@clerk/mosaic` as internal building blocks. No public API changes. ([#9819](https://github.com/clerk/javascript/pull/9819)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Direction-aware icons (the forward chevrons on menu rows, the log-out arrow, and the previous/next arrows in paginated lists) now mirror horizontally when rendered under an ancestor with `dir="rtl"`. ([#9803](https://github.com/clerk/javascript/pull/9803)) by [@alexcarpenter](https://github.com/alexcarpenter)

- Updated dependencies [[`804d3db`](https://github.com/clerk/javascript/commit/804d3db182746d3b403411025b5dccc5aeafc719), [`64c8e3e`](https://github.com/clerk/javascript/commit/64c8e3ec55e79a2ccc79ae27cbadaeef9481f3d9), [`07b4c2b`](https://github.com/clerk/javascript/commit/07b4c2b3c8bfa394f4331efcc363ee4064336f9d), [`4e36687`](https://github.com/clerk/javascript/commit/4e366874c5c4348750d43073cd8ec7aa4564e476), [`9e7485c`](https://github.com/clerk/javascript/commit/9e7485c8efc33e9458643372ce133b229347c03d)]:
  - @clerk/shared@4.34.0
