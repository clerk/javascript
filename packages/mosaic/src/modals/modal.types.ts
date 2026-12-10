import type { ComponentType, Context, ReactNode } from 'react';

import type { DialogVariant } from '../components/dialog/dialog';
import type { PortalContextValue } from '../primitives/portal/portal';
import type { SegmentParts } from '../routing/location';
import type { ModalRoutingMode } from '../routing/router-adapter';
import type { ModalContentLoader } from './modal-content-loader';

export type { ModalRoutingMode };

export interface ModalContentProps<Options> {
  options: Options | undefined;
  close: () => void;
  routing: ModalRoutingMode;
  routingKey: string;
}

export interface ModalSurfaceConfig<Options> {
  id: string;
  variant: DialogVariant;
  load: () => Promise<{ default: ComponentType<ModalContentProps<Options>> }>;
  // The key of the segment that keeps the modal open, the id by default. The provider's
  // `routing.modalKeys` can replace it.
  key?: string;
  // The parts written on open, derived from the open options; an empty segment by default.
  initialParts?: (options: Options | undefined) => SegmentParts;
}

export interface ModalHostSurface {
  id: string;
  key: string;
  Host: ComponentType<{ children: ReactNode }>;
}

export type ModalSurfaces = ReadonlyArray<ModalHostSurface>;

export interface ModalSurface<Options> extends Omit<ModalSurfaceConfig<Options>, 'key'>, ModalHostSurface {
  loader: ModalContentLoader<Options>;
  context: Context<ModalHandle<Options> | null>;
}

export interface ModalHandle<Options> {
  open: (options?: Options, portal?: PortalContextValue) => void;
  close: () => void;
  preload: () => void;
}
