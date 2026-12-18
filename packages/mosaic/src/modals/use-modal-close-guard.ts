import React from 'react';

export const ModalCloseGuardContext = React.createContext<((canClose: boolean) => void) | null>(null);

export function useModalCloseGuard(canClose: boolean): void {
  const setCanClose = React.useContext(ModalCloseGuardContext);
  React.useEffect(() => {
    setCanClose?.(canClose);
    return () => setCanClose?.(true);
  }, [setCanClose, canClose]);
}
