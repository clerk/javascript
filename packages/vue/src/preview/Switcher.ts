import { switcherDefinition } from '@clerk/mosaic/internal/elements';

import type { ElementComponentProps } from './defineElementComponent';
import { defineElementComponent } from './defineElementComponent';

export type SwitcherProps = ElementComponentProps<'Switcher'>;
export type SwitcherMenuItem = NonNullable<SwitcherProps['customMenuItems']>[number];

export const Switcher = defineElementComponent('Switcher', switcherDefinition);
