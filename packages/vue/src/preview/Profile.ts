import { profileDefinition } from '@clerk/mosaic/internal/elements';

import type { ElementComponentProps } from './defineElementComponent';
import { defineElementComponent } from './defineElementComponent';

export type ProfileProps = ElementComponentProps<'Profile'>;

export const Profile = defineElementComponent('Profile', profileDefinition);
