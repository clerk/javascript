import { logger } from '@clerk/shared/logger';
import React from 'react';

import { Dialog } from '../components/dialog';
import { DialogContext } from '../components/dialog/dialog';
import { EmptyState } from '../components/empty-state';
import { ExclamationCircle } from '../icons/glyphs/exclamation-circle';
import { useMessages } from '../localization';
import { useActor } from '../machine/use-machine';
import { PortalProvider } from '../primitives/portal';
import type { PortalContextValue } from '../primitives/portal/portal';
import { useOwnerRegistry } from '../routing/owner-registry';
import { useRoutingConfig } from '../routing/router-adapter';
import { isUsableKey, KEY_PATTERN, ModalSlotContext } from '../routing/slot';
import {
  useFixedRoutingMode,
  useHostPathname,
  useMosaicLocation,
  useMosaicLocationWriter,
} from '../routing/use-mosaic-location';
import type { ModalHandle, ModalHostSurface, ModalRoutingMode, ModalSurface, ModalSurfaces } from './modal.types';
import { ModalCloseGuardContext } from './use-modal-close-guard';

// The open modals in the order they opened. Modals are hosted side by side rather than inside
// one another, so the dialogs cannot tell through the floating tree that one is on top of
// another. This means that to the one beneath, a press inside the one on top is an outside press,
// and Escape reaches both so we use this to make sure only the modal on top takes a dismissal.
// This shouldn't normally happen, but it could so we might as well handle it.
interface ModalStack {
  top: string | undefined;
  register: (id: string) => () => void;
}

const ModalStackContext = React.createContext<ModalStack | null>(null);

export function ModalHost({
  surfaces,
  children,
}: {
  surfaces: ModalSurfaces;
  children: React.ReactNode;
}): React.ReactElement {
  const [open, setOpen] = React.useState<readonly string[]>([]);
  const register = React.useCallback((id: string) => {
    setOpen(previous => [...previous.filter(other => other !== id), id]);
    return () => setOpen(previous => previous.filter(other => other !== id));
  }, []);
  const stack = React.useMemo<ModalStack>(() => ({ top: open[open.length - 1], register }), [open, register]);

  return (
    <ModalStackContext.Provider value={stack}>
      {surfaces.reduceRight<React.ReactNode>(
        (inner, { id, Host }) => (
          <Host key={id}>{inner}</Host>
        ),
        children,
      )}
    </ModalStackContext.Provider>
  );
}

// Wraps the app and provides the modal's handle. It only writes, never reads the routing state, so
// nothing in the app it wraps suspends on a routing read; the reads live in ModalSurfaceRoute.
export function ModalSurfaceHost<Options>({
  surface,
  children,
}: {
  surface: ModalSurface<Options>;
  children: React.ReactNode;
}): React.ReactElement {
  const { modals, modalKeys, queryParam } = useRoutingConfig();
  const routing = useFixedRoutingMode(modals ?? 'virtual', {
    name: '"routing.modals"',
    remount: 'Remount the provider to change it.',
  });
  const keys: Partial<Record<string, string>> = modalKeys;
  const routingKey = useModalKey(surface, keys[surface.id], queryParam);
  const name = `the ${surface.id} modal`;
  const writer = useMosaicLocationWriter({ routing, routingKey, modal: true, name });
  const { own } = useOwnerRegistry();
  React.useEffect(
    () => own({ slot: routingKey, mode: routing, base: '', modal: true, scope: false, name }),
    [own, routingKey, routing, name],
  );
  const [request, setRequest] = React.useState<ModalRequest<Options> | undefined>(undefined);

  const modal = React.useMemo<ModalHandle<Options>>(() => {
    const preload = () => surface.loader.send({ type: 'LOAD' });
    return {
      open: (options, portal) => {
        preload();
        setRequest({ options, portal });
        writer.write(surface.initialParts?.(options) ?? []);
      },
      close: () => {
        writer.clear();
        setRequest(undefined);
      },
      preload,
    };
  }, [surface, writer]);

  return (
    <surface.context.Provider value={modal}>
      {children}
      <React.Suspense fallback={null}>
        <ModalSurfaceRoute
          surface={surface}
          routing={routing}
          routingKey={routingKey}
          name={name}
          request={request}
          close={modal.close}
        />
      </React.Suspense>
    </surface.context.Provider>
  );
}

// Reads the routing state, decides whether the modal is open and renders it. It sits beside the
// app in its own Suspense boundary, so a read that suspends, such as Next's `useSearchParams` on a
// static page, holds up only the modal.
function ModalSurfaceRoute<Options>({
  surface,
  routing,
  routingKey,
  name,
  request,
  close,
}: {
  surface: ModalSurface<Options>;
  routing: ModalRoutingMode;
  routingKey: string;
  name: string;
  request: ModalRequest<Options> | undefined;
  close: () => void;
}) {
  const [state, setState] = React.useState<ModalState<Options>>({
    wasOpen: false,
    openedOn: undefined,
    taken: undefined,
    content: { key: 0, options: undefined, portal: undefined },
  });

  // The modal open state is derived from the routing state, so there is no state to sync and
  // opening/closing is just writing to the appropriate routing state. This means that in a mode
  // that writes to the url, the modal opens automatically on page load if the url says so,
  // the Back button just works etc. The public modal open/close are just routing writes.
  const location = useMosaicLocation({ routing, routingKey, modal: true, name });
  const isOpen = location.useSegmentParts() !== undefined;
  const page = useHostPathname(routing);
  const pending = request !== undefined && request !== state.taken ? request : undefined;

  // Close the modal when the host moves to another pathname, in every mode
  const leftPage = isOpen && state.openedOn !== undefined && page !== undefined && state.openedOn !== page;
  React.useEffect(() => {
    if (leftPage) {
      close();
    }
  }, [leftPage, close]);
  const shown = isOpen && !leftPage;

  // Register/unregister the modal to the stack and determine if it's the top one
  const stack = React.useContext(ModalStackContext);
  const register = stack?.register;
  React.useEffect(() => {
    // Note that register returns an unregister function, so return is necessary here
    return shown ? register?.(surface.id) : undefined;
  }, [shown, register, surface.id]);
  const isTop = stack === null || stack.top === surface.id;

  // Runs once as the modal opens, and again when `open` is called while it is open. An opening
  // `open` asked for shows the options/container from that call; otherwise the modal is rendering
  // because the routing state says so, and it starts fresh without whatever was lying around since
  // last time the modal was open.
  if (isOpen && (!state.wasOpen || pending !== undefined)) {
    setState(previous => ({
      ...previous,
      wasOpen: true,
      openedOn: page,
      taken: pending ?? previous.taken,
      content: { key: previous.content.key + 1, options: pending?.options, portal: pending?.portal },
    }));
  } else if (!isOpen && state.wasOpen) {
    // Runs once as we are closing, only records wasOpen: false, we can't clear the
    // full state here as we need it around for the exit transition
    setState(previous => ({ ...previous, wasOpen: false }));
  }
  // The segment may appear without `open` being called, written from outside or restored by a URL,
  // so the content loads whenever the modal is open, not only when the handle opened it.
  React.useEffect(() => {
    if (isOpen) {
      surface.loader.send({ type: 'LOAD' });
    }
  }, [isOpen, surface]);

  return (
    <ModalSlot
      surface={surface}
      content={state.content}
      open={shown}
      routingKey={routingKey}
      routing={routing}
      close={close}
      dismissible={isTop}
    />
  );
}

function ModalSlot<Options>({
  surface,
  content,
  open,
  routingKey,
  routing,
  close,
  dismissible,
}: {
  surface: ModalSurface<Options>;
  content: ModalContent<Options>;
  open: boolean;
  routingKey: string;
  routing: ModalRoutingMode;
  close: () => void;
  dismissible: boolean;
}) {
  const [loaded] = useActor(surface.loader);
  const { Content } = loaded.context;
  const failed = loaded.value === 'failed';
  const [canClose, setCanClose] = React.useState(true);

  const dialog = (
    <Dialog.Root
      open={open && (Content !== undefined || failed)}
      onOpenChange={open => {
        if (!open && dismissible && canClose) {
          close();
        }
      }}
    >
      <Dialog.Popup variant={surface.variant}>
        {Content ? (
          <ModalCloseGuardContext.Provider value={setCanClose}>
            <ModalSlotContext.Provider value={routingKey}>
              <Content
                key={content.key}
                options={content.options}
                close={close}
                routing={routing}
                routingKey={routingKey}
              />
            </ModalSlotContext.Provider>
          </ModalCloseGuardContext.Provider>
        ) : failed ? (
          <LoadFailed />
        ) : null}
      </Dialog.Popup>
    </Dialog.Root>
  );

  return content.portal?.container === undefined ? (
    dialog
  ) : (
    <PortalProvider
      container={content.portal.container}
      strategy={content.portal.strategy}
    >
      {dialog}
    </PortalProvider>
  );
}

function useModalKey(surface: ModalHostSurface, requested: string | undefined, queryParam: string): string {
  if (requested !== undefined && isUsableKey(requested, queryParam)) {
    return requested;
  }
  let fallback = KEY_PATTERN.test(surface.key) ? surface.key : 'modal';
  while (!isUsableKey(fallback, queryParam)) {
    fallback = `${fallback}-modal`;
  }
  if (requested !== undefined || fallback !== surface.key) {
    logger.warnOnce(
      `[Clerk] The key "${requested ?? surface.key}" can't hold the ${surface.id} modal: a key has to start with a letter or digit, hold only letters, digits, ".", "-" and "_", and not be the name of a param Clerk's own URLs carry or routing.queryParam. "${fallback}" will be used instead.`,
    );
  }
  return fallback;
}

function LoadFailed() {
  const m = useMessages('errors');
  const dialog = React.useContext(DialogContext);
  return (
    <EmptyState.Root>
      <EmptyState.Icon glyph={ExclamationCircle} />
      <EmptyState.Label id={dialog?.labelId}>{m.generic}</EmptyState.Label>
    </EmptyState.Root>
  );
}

// What the last `open` call asked for, until `close` withdraws it. Each call is a new object, so the
// surface can tell a request it has already taken up from a new one.
interface ModalRequest<Options> {
  options: Options | undefined;
  portal: PortalContextValue | undefined;
}

interface ModalContent<Options> {
  key: number;
  options: Options | undefined;
  portal: PortalContextValue | undefined;
}

interface ModalState<Options> {
  // `isOpen` as of the previous render, kept only to tell the opening and closing edges apart. The
  // segment alone decides whether the modal renders.
  wasOpen: boolean;
  openedOn: string | undefined;
  taken: ModalRequest<Options> | undefined;
  content: ModalContent<Options>;
}
