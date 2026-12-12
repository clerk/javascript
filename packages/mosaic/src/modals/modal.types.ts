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
  path: string;
  routing: ModalRoutingMode;
}

export interface ModalSurfaceConfig<Options> {
  id: string;
  variant: DialogVariant;
  load: () => Promise<{ default: ComponentType<ModalContentProps<Options>> }>;
  // The base of the segment that keeps the modal open, `/modal/<id>` by default
  path?: string;
  // The parts written on open, derived from the open options; an empty segment by default.
  initialParts?: (options: Options | undefined) => SegmentParts;
}

export interface ModalHostSurface {
  id: string;
  base: string;
  Host: ComponentType<{ children: ReactNode }>;
  Outlet: ComponentType;
}

export type ModalSurfaces = ReadonlyArray<ModalHostSurface>;

export interface ModalSurface<Options> extends ModalSurfaceConfig<Options>, ModalHostSurface {
  loader: ModalContentLoader<Options>;
  context: Context<ModalHandle<Options> | null>;
  routeContext: Context<ModalRoute<Options> | null>;
}

export interface ModalRoute<Options> {
  routing: ModalRoutingMode;
  request: ModalRequest<Options> | undefined;
}

// What the last `open` call asked for, until `close` withdraws it. Each call is a new object, so the
// surface can tell a request it has already taken up from a new one.
export interface ModalRequest<Options> {
  options: Options | undefined;
  portal: PortalContextValue | undefined;
}

export interface ModalHandle<Options> {
  open: (options?: Options, portal?: PortalContextValue) => void;
  close: () => void;
  preload: () => void;
}
