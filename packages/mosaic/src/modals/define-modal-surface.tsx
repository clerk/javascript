import React from 'react';

import type { ModalHandle, ModalRoute, ModalSurface, ModalSurfaceConfig } from './modal.types';
import { createModalContentLoader } from './modal-content-loader';
import { ModalSurfaceHost, ModalSurfaceOutlet } from './modal-host';

export function defineModalSurface<Options>(config: ModalSurfaceConfig<Options>): ModalSurface<Options> {
  const surface: ModalSurface<Options> = {
    ...config,
    base: config.path ?? `/modal/${config.id}`,
    loader: createModalContentLoader(config.load),
    context: React.createContext<ModalHandle<Options> | null>(null),
    routeContext: React.createContext<ModalRoute<Options> | null>(null),
    Host: function MosaicModalSurfaceHost({ children }) {
      return <ModalSurfaceHost surface={surface}>{children}</ModalSurfaceHost>;
    },
    Outlet: function MosaicModalSurfaceOutlet() {
      return <ModalSurfaceOutlet surface={surface} />;
    },
  };
  return surface;
}
