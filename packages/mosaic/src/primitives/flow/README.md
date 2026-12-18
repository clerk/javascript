# Flow

A controlled, headless primitive for rendering one step of a multi-step flow at a time while preserving outgoing steps until their exit animations finish.

## Usage

```tsx
import { Flow } from '../../primitives/flow';

<Flow.Root
  value={machine.status}
  direction={machine.direction}
>
  <Flow.Step ids={['enter-password', 'enter-password-pending', 'enter-password-error']}>
    <PasswordView {...passwordViewProps} />
  </Flow.Step>
  <Flow.Step ids={['enter-code', 'enter-code-pending', 'enter-code-error']}>
    <OtpView {...otpViewProps} />
  </Flow.Step>
</Flow.Root>;
```

The controller owns the active value and direction. `Flow.Root` renders an unstyled viewport that measures the active step, while `Flow.Step` maps controller states to presence and transition attributes.

Multiple ids can select the same step. Moving between those ids updates the existing step without starting a transition.

## Parts

| Part        | Default Element | Description                                 |
| ----------- | --------------- | ------------------------------------------- |
| `Flow.Root` | `<div>`         | Provides state and measures the active step |
| `Flow.Step` | `<div>`         | Renders while active or completing an exit  |

## Props

### `Flow.Root`

| Prop        | Type      | Default      | Description                              |
| ----------- | --------- | ------------ | ---------------------------------------- |
| `value`     | `string`  | **required** | The active controller state              |
| `direction` | `-1 \| 1` | `1`          | Direction used by step transition styles |

### `Flow.Step`

| Prop  | Type                | Default      | Description                               |
| ----- | ------------------- | ------------ | ----------------------------------------- |
| `ids` | `readonly string[]` | **required** | Controller states represented by the step |

`Flow.Step` also accepts standard `<div>` attributes and the package's `render` prop.

## Focus

`Flow.useFlowAutoFocus()` returns a ref. Attach it to the element a step should focus when it enters:

```tsx
import { Flow } from '../../primitives/flow';

function PasswordView() {
  return (
    <input
      ref={Flow.useFlowAutoFocus()}
      type='password'
    />
  );
}
```

Focus moves only for a step that transitions in; the initially active step is left to whatever container opened it. Focus is applied with `preventScroll` as soon as the step enters, and only when focus is currently on the body or inside `Flow.Root`, so it never steals from elsewhere on the page. Style `Flow.Root` with `overflow: clip` rather than `hidden` so focusing an element that is still sliding in cannot scroll the viewport. When several mounted elements are marked, the first in DOM order outside an exiting step is focused. A mark inside a nested flow also counts for every step that encloses it, so a step whose content is another flow focuses that flow's active step when it enters. Outside a `Flow.Step` the hook returns a no-op ref.

## Transition attributes

| Attribute             | Description                                              |
| --------------------- | -------------------------------------------------------- |
| `data-open`           | The step is active                                       |
| `data-closed`         | The step is exiting                                      |
| `data-starting-style` | Present for the incoming step's initial animation frame  |
| `data-ending-style`   | Present while the outgoing step's animation is finishing |

The initially active step does not receive `data-starting-style`. An exiting step is inert, hidden from the accessibility tree, and retains the content from its last active render until it unmounts. Mosaic's own parts read the internal `FlowStepContext`, whose `active` is `false` inside an exiting step, including inside any flow nested in it, and `true` everywhere else, so they can give up an id they share with the incoming step, as `Card.Title` does with the dialog's label.

`Flow.Root` carries `data-initial` through the first measured frame. Styled adapters can use it to disable viewport transitions so the initial step never animates.

`Flow.Root` carries `data-transitioning` from a step change until its own `height` transition finishes, independent of how long the steps take to enter or exit. If the height does not transition, it clears at once, and other animations on the root are ignored. Styled adapters should only transition the viewport height under it, so a resize inside the active step (for example a field message animating open) is tracked as-is instead of being animated a second time.

`Flow.Root` carries `data-height-change` set to `grow` or `shrink` after the measured step height changes, so the height transition can use a different curve in each direction.

## CSS variable

| CSS variable                     | Element     | Description                                   |
| -------------------------------- | ----------- | --------------------------------------------- |
| `--cl-flow-step-height`          | `Flow.Root` | Measured height of the active/entering step   |
| `--cl-flow-transition-direction` | `Flow.Step` | Transition direction expressed as `1` or `-1` |

The styled root can animate its height toward `--cl-flow-step-height`. Each step can multiply its offset by `--cl-flow-transition-direction` to reverse directional motion without branching in React.
