import { describe, expect, it } from 'vitest';

import type { AuthSessionOverride, AuthSessionOverrideFacts } from '../auth-flow.types';
import { sessionOverride } from '../auth-flow.utils';

const task = { type: 'task', key: 'choose-organization' } as const;
const noOverride: AuthSessionOverride = { type: 'none' };
const facts: AuthSessionOverrideFacts = {
  session: { type: 'none' },
  sessionOnArrival: 'none',
  arrivedForResult: false,
  isShowingResult: false,
  finalizeStatus: 'idle',
  isSingleSession: false,
  task: 'ready',
  isSignedOutOnly: true,
};

describe('session override', () => {
  it.each<[string, Partial<AuthSessionOverrideFacts>, AuthSessionOverride]>([
    ['follows the resource while signed out', {}, noOverride],
    ['holds the screen while the session activates', { session: { type: 'activating' } }, { type: 'hold' }],
    ['holds the screen while the flow finishes', { finalizeStatus: 'running' }, { type: 'hold' }],
    [
      'is done when the session goes away after the flow finished',
      { session: { type: 'activating' }, finalizeStatus: 'succeeded' },
      { type: 'done' },
    ],
    ['follows the resource again after the activation failed', { finalizeStatus: 'failed' }, noOverride],
    ['shows a task the visitor arrived with', { session: task, sessionOnArrival: 'task', task: 'loading' }, task],
    [
      'holds the screen until the task after the flow has loaded',
      { session: task, finalizeStatus: 'succeeded', task: 'loading' },
      { type: 'hold' },
    ],
    ['shows the task after the flow once it has loaded', { session: task, finalizeStatus: 'succeeded' }, task],
    [
      'holds the task while an action on it runs, after the session goes away',
      { session: { type: 'activating' }, finalizeStatus: 'succeeded', task: 'busy' },
      { type: 'hold' },
    ],
    [
      'is done once the flow it finished is signed in',
      { session: { type: 'active' }, finalizeStatus: 'succeeded' },
      { type: 'done' },
    ],
    [
      'is done once a second account is signed in',
      { session: { type: 'active' }, sessionOnArrival: 'active', finalizeStatus: 'succeeded' },
      { type: 'done' },
    ],
    [
      'is done once the task the visitor arrived with is',
      { session: { type: 'active' }, sessionOnArrival: 'task' },
      { type: 'done' },
    ],
    [
      'leaves when the visitor arrived signed in, in single-session mode',
      { session: { type: 'active' }, sessionOnArrival: 'active', isSingleSession: true },
      { type: 'leave' },
    ],
    [
      'hides the flow without leaving when the visitor arrived signed in for a result, in single-session mode',
      { session: { type: 'active' }, sessionOnArrival: 'active', arrivedForResult: true, isSingleSession: true },
      { type: 'done' },
    ],
    [
      'is not done for a task the visitor arrived with for a result',
      { session: { type: 'active' }, sessionOnArrival: 'task', arrivedForResult: true, isSignedOutOnly: false },
      noOverride,
    ],
    [
      'lets the result show over a signed-in session, in single-session mode',
      { session: { type: 'active' }, sessionOnArrival: 'active', isShowingResult: true, isSingleSession: true },
      noOverride,
    ],
    [
      'follows the resource to add an account, in multi-session mode',
      { session: { type: 'active' }, sessionOnArrival: 'active' },
      noOverride,
    ],
    [
      'is done when another tab signs in on a screen for signed-out visitors, in single-session mode',
      { session: { type: 'active' }, sessionOnArrival: 'none', isSingleSession: true },
      { type: 'done' },
    ],
    [
      'follows the resource when another tab signs in on any other screen, in single-session mode',
      { session: { type: 'active' }, sessionOnArrival: 'none', isSingleSession: true, isSignedOutOnly: false },
      noOverride,
    ],
    [
      'follows the resource when another tab signs in, in multi-session mode',
      { session: { type: 'active' }, sessionOnArrival: 'none' },
      noOverride,
    ],
  ])('%s', (_, changed, expected) => {
    expect(sessionOverride({ ...facts, ...changed })).toEqual(expected);
  });
});
