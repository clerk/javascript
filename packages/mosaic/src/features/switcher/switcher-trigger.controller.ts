import { useMemo } from 'react';

import { useDebouncedAsync } from '../../hooks/use-debounced-async';
import type { SwitcherTriggerBadge } from './switcher.types';

export function useSwitcherTriggerController({
  kind,
  id,
  sessionId,
  triggerBadge,
  showTriggerLabel,
}: {
  kind: 'user' | 'organization' | 'none';
  id: string | undefined;
  sessionId: string;
  triggerBadge: SwitcherTriggerBadge;
  showTriggerLabel: boolean;
}) {
  const scope = useMemo(
    () => (kind !== 'none' && id ? { options: { kind, id }, sessionId } : undefined),
    [kind, id, sessionId],
  );
  const request = useMemo(
    () => (scope && typeof triggerBadge === 'function' ? { scope, triggerBadge } : undefined),
    [scope, triggerBadge],
  );

  const result = useDebouncedAsync(
    request,
    async value => (value ? { scope: value.scope, badge: await value.triggerBadge(value.scope.options) } : undefined),
    { delayMs: 0, enabled: showTriggerLabel && request !== undefined },
  );

  return { badge: result.data?.scope === scope ? result.data?.badge : undefined };
}
