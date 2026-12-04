import type { ReactNode } from 'react';

import { Card } from '../../components/card';
import { useDefaultCardActionsLayout } from '../../components/card/card';

interface VerificationActionsProps {
  primary: ReactNode;
  secondary?: ReactNode;
}

/**
 * The actions of a verification block, which renders in sign-in's relaxed card and in
 * reverification's default one. Stacked, the primary goes first; in a row it goes last, as in
 * every Mosaic dialog.
 */
export function VerificationActions({ primary, secondary }: VerificationActionsProps) {
  const stacked = useDefaultCardActionsLayout() === 'column';
  return (
    <Card.Actions>
      {stacked ? primary : secondary}
      {stacked ? secondary : primary}
    </Card.Actions>
  );
}
