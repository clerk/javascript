import React from 'react';

export interface MosaicOptions {
  /**
   * The surface treatment of a component's card. `flush` drops the card's shadow, its inline padding,
   * the header's top padding and the dividers between its parts, so it sits in your page's layout. A
   * card inside a dialog always stays raised.
   *
   * @default 'card'
   */
  elevation?: 'card' | 'flush';
}

const MosaicOptionsContext = React.createContext<MosaicOptions>({});

export interface MosaicOptionsProviderProps {
  options: MosaicOptions;
  children: React.ReactNode;
}

export function MosaicOptionsProvider({ options, children }: MosaicOptionsProviderProps): React.ReactElement {
  const outer = React.useContext(MosaicOptionsContext);
  const elevation = options.elevation ?? outer.elevation;
  const value = React.useMemo(() => ({ elevation }), [elevation]);
  return <MosaicOptionsContext.Provider value={value}>{children}</MosaicOptionsContext.Provider>;
}

export function useMosaicOptions(): MosaicOptions {
  return React.useContext(MosaicOptionsContext);
}
