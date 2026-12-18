import { useMemo } from 'react';

import { useDebouncedAsync } from '../../hooks/use-debounced-async';
import type { SwitcherPlan } from './switcher.types';

export function useSwitcherPlanController({
  kind,
  id,
  sessionId,
  plan,
}: {
  kind: 'user' | 'organization' | 'none';
  id: string | undefined;
  sessionId: string;
  plan: SwitcherPlan;
}) {
  const scope = useMemo(
    () => (kind !== 'none' && id ? { options: { kind, id }, sessionId } : undefined),
    [kind, id, sessionId],
  );
  const request = useMemo(() => (scope && typeof plan === 'function' ? { scope, plan } : undefined), [scope, plan]);

  const result = useDebouncedAsync(
    request,
    async value => (value ? { scope: value.scope, plan: await value.plan(value.scope.options) } : undefined),
    { delayMs: 0, enabled: request !== undefined },
  );

  return { plan: result.data?.scope === scope ? result.data?.plan : undefined };
}
