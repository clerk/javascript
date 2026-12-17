import { logger } from '@clerk/shared/logger';
import { createContext } from 'react';

import { normalizeBase } from './base-path';
import { isFlowParam } from './url-params';

/**
 * Where a component keeps its open page or step: `virtual` in memory, so the URL doesn't change;
 * `path` in the URL's pathname; `query` in a query-string param; `hash` in the URL's hash.
 */
export type RoutingMode = 'virtual' | 'path' | 'hash' | 'query';

export interface SlotOptions {
  routing: RoutingMode;
  path?: string;
  routingKey?: string;
  modal?: boolean;
  name?: string;
}

export interface Slot {
  mode: RoutingMode;
  base: string;
  key: string | undefined;
  modal: boolean;
  name: string | undefined;
}

export const DEFAULT_SLOT = '';

export const ModalSlotContext = createContext<string | undefined>(undefined);

export function isUsableKey(key: string, queryParam: string): boolean {
  return keyProblem(key, queryParam) === undefined;
}

export function slotId(slot: Pick<Slot, 'key'>): string {
  return slot.key ?? DEFAULT_SLOT;
}

export function virtualId(slot: string, name: string | undefined): string {
  return slot === DEFAULT_SLOT && name !== undefined ? `:${name}` : slot;
}

export function virtualIdsOf(owners: ReadonlyArray<{ mode: RoutingMode; slot: string; name: string | undefined }>) {
  return new Set(owners.filter(owner => owner.mode === 'virtual').map(owner => virtualId(owner.slot, owner.name)));
}

const KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

function keyProblem(key: string, queryParam: string): string | undefined {
  if (!KEY_PATTERN.test(key)) {
    return 'it has to start with a letter or digit and hold only letters, digits, ".", "-" and "_"';
  }
  if (isFlowParam(key)) {
    return "it is the name of a param Clerk's own URLs carry";
  }
  if (key === queryParam) {
    return 'it is the query param of the component without a routingKey';
  }
  return undefined;
}

export function resolveSlot({ routing, path, routingKey, modal = false, name }: SlotOptions, queryParam: string): Slot {
  const component = name ?? 'A component';
  if (routing === 'path') {
    if (routingKey !== undefined) {
      logger.warnOnce(
        `[Clerk] ${component} has routingKey "${routingKey}" in path routing, where it does nothing: the pathname under "path" is its own.`,
      );
    }
    return { mode: routing, base: normalizeBase(path ?? '/'), key: undefined, modal, name };
  }
  if (path !== undefined && !modal) {
    logger.warnOnce(
      `[Clerk] ${component} has path "${path}" in ${routing} routing, where it does nothing. Give it a routingKey to keep it apart from another routed component on the page.`,
    );
  }
  const problem = routingKey === undefined ? undefined : keyProblem(routingKey, queryParam);
  if (problem !== undefined) {
    logger.warnOnce(`[Clerk] ${component} ignores routingKey "${routingKey}": ${problem}.`);
  }
  return { mode: routing, base: '', key: problem === undefined ? routingKey : undefined, modal, name };
}

export function mountPath(routing: RoutingMode, path: string | undefined, name: string): string | undefined {
  if (routing === 'path' && path === undefined) {
    throw new Error(
      `[Clerk] ${name} in path routing needs a "path": the path of the page it is on, such as path="/my-page". Its own pages or steps are added after it in the URL, so this tells Clerk which part of the URL is yours and which part is the component's.`,
    );
  }
  return path;
}
