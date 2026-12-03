import { isReverificationCancelledError } from '@clerk/shared/error';

import type { LocalizableError } from '../../localization';
import { setup } from '../../machine/setup';
import type { TransitionResult } from '../../machine/types';
import { keysOf, mapKeys } from '../../primitives/utils/object';
import { SaveError } from '../../utils/errors';
import type { FieldFeedback, FormError, FormFieldErrors } from './form-submit-error';
import { FormSubmitError } from './form-submit-error';

export type FieldValidator<TValue, TValues extends object> = (
  value: TValue,
  values: TValues,
) => FieldFeedback | undefined;

export type AsyncFieldValidator<TValue, TValues extends object> = (
  value: TValue,
  values: TValues,
) => Promise<FieldFeedback | undefined>;

export interface FieldConfig<TValue, TValues extends object> {
  validate?: FieldValidator<TValue, TValues>;
  validateAsync?: AsyncFieldValidator<TValue, TValues>;
}

export type FieldsConfig<TValues extends object> = { [K in keyof TValues]?: FieldConfig<TValues[K], TValues> };

export function fieldConfig<TValues extends object, K extends keyof TValues>(
  fields: FieldsConfig<TValues> | undefined,
  name: K,
): FieldConfig<TValues[K], TValues> | undefined {
  return fields?.[name];
}

export interface AsyncFieldState {
  value: unknown;
  feedback: FieldFeedback | undefined;
  pending: boolean;
}

export interface FormDeps<TValues extends object> {
  initialValues: TValues;
  fields: FieldsConfig<TValues> | undefined;
  onSubmit: (values: TValues) => Promise<() => void>;
  canSubmit: (values: TValues) => boolean;
  fallbackMessage: string;
  errorText: (error: LocalizableError) => string;
}

export interface FormContext<TValues extends object> extends FormDeps<TValues> {
  values: TValues;
  baseline: TValues | undefined;
  touched: Partial<Record<keyof TValues, true>>;
  async: Partial<Record<keyof TValues, AsyncFieldState>>;
  error: FormError<TValues> | undefined;
}

export type FormEvent<TValues extends object> =
  | { type: 'CHANGE'; name: keyof TValues; value: TValues[keyof TValues] }
  | { type: 'TOUCH'; name: keyof TValues }
  | { type: 'VALIDATED'; name: keyof TValues; value: unknown; feedback: FieldFeedback | undefined }
  | { type: 'SUBMIT' }
  | { type: 'RESET'; values?: TValues };

export function initialOf<TValues extends object>(context: FormContext<TValues>): TValues {
  return context.baseline ?? context.initialValues;
}

function syncFeedback<TValues extends object>(
  context: FormContext<TValues>,
  name: keyof TValues,
): FieldFeedback | undefined {
  return fieldConfig(context.fields, name)?.validate?.(context.values[name], context.values);
}

function settledAsyncFeedback<TValues extends object>(
  context: FormContext<TValues>,
  name: keyof TValues,
): FieldFeedback | undefined {
  const state = context.async[name];
  return state?.pending === true ? undefined : state?.feedback;
}

export function validatorFeedback<TValues extends object>(
  context: FormContext<TValues>,
  name: keyof TValues,
): FieldFeedback | undefined {
  return syncFeedback(context, name) ?? context.async[name]?.feedback;
}

export function fieldFeedback<TValues extends object>(
  context: FormContext<TValues>,
  name: keyof TValues,
): FieldFeedback | undefined {
  const submitError = context.error?.fields?.[name];
  return submitError === undefined ? validatorFeedback(context, name) : { type: 'error', message: submitError };
}

export function firstInvalid<TValues extends object>(context: FormContext<TValues>): keyof TValues | undefined {
  return keysOf(context.values).find(
    name => (syncFeedback(context, name) ?? settledAsyncFeedback(context, name))?.type === 'error',
  );
}

export function isValid<TValues extends object>(context: FormContext<TValues>): boolean {
  return context.canSubmit(context.values) && firstInvalid(context) === undefined;
}

function isValidating<TValues extends object>(context: FormContext<TValues>): boolean {
  return keysOf(context.values).some(name => context.async[name]?.pending === true);
}

function submitOrStay<TValues extends object>(
  context: FormContext<TValues>,
  patch: Partial<FormContext<TValues>>,
): TransitionResult<FormContext<TValues>, FormState> {
  const next = { ...context, ...patch };
  if (!isValid(next)) {
    return { target: 'editing', context: patch };
  }
  if (isValidating(next)) {
    return { target: 'queued', context: patch };
  }
  return { target: 'submitting', context: patch };
}

function displayableFields<TValues extends object>(
  context: FormContext<TValues>,
  fields: FormFieldErrors<TValues> | undefined,
): FormFieldErrors<TValues> | undefined {
  if (fields === undefined) {
    return undefined;
  }
  const result: FormFieldErrors<TValues> = {};
  for (const name of keysOf(context.values)) {
    const message = fields[name];
    if (message !== undefined && message !== '') {
      result[name] = message;
    }
  }
  return result;
}

function savedFieldErrors<TValues extends object>(
  context: FormContext<TValues>,
  fields: Partial<Record<string, LocalizableError>> | undefined,
): FormFieldErrors<TValues> {
  const result: FormFieldErrors<TValues> = {};
  for (const name of keysOf(context.values)) {
    const error = typeof name === 'string' ? fields?.[name] : undefined;
    if (error !== undefined) {
      result[name] = context.errorText(error);
    }
  }
  return result;
}

function toFormError<TValues extends object>(cause: unknown, context: FormContext<TValues>): FormError<TValues> {
  if (!(cause instanceof FormSubmitError) && !(cause instanceof SaveError)) {
    console.error('[Clerk] Could not localize error', cause);
    return { message: context.fallbackMessage };
  }
  const error: FormError<TValues> =
    cause instanceof FormSubmitError
      ? { message: cause.banner, fields: displayableFields(context, cause.fields) }
      : {
          message: cause.formError.global ? context.errorText(cause.formError.global) : undefined,
          fields: savedFieldErrors(context, cause.formError.fields),
        };
  const visible = (error.message ?? '') !== '' || keysOf(error.fields ?? {}).length > 0;
  return visible ? error : { ...error, message: context.fallbackMessage };
}

function withoutField<TValues extends object>(
  error: FormError<TValues> | undefined,
  name: keyof TValues,
): FormError<TValues> | undefined {
  if (error?.fields === undefined) {
    return error;
  }
  const fields = { ...error.fields };
  delete fields[name];
  return { ...error, fields };
}

function asyncStateFor<TValues extends object>(
  context: FormContext<TValues>,
  name: keyof TValues,
  value: TValues[keyof TValues],
): AsyncFieldState | undefined {
  if (fieldConfig(context.fields, name)?.validateAsync === undefined || value === initialOf(context)[name]) {
    return undefined;
  }
  return { value, feedback: context.async[name]?.feedback, pending: true };
}

type FormState = 'editing' | 'queued' | 'submitting';

export function createFormMachine<TValues extends object>(deps: FormDeps<TValues>) {
  const { createMachine, assign, fromPromise } = setup<FormContext<TValues>, FormEvent<TValues>>();

  return createMachine({
    id: 'form',
    initial: 'editing',
    context: {
      ...deps,
      values: deps.initialValues,
      baseline: undefined,
      touched: {},
      async: {},
      error: undefined,
    },
    states: {
      editing: {
        on: {
          CHANGE: ({ context, event }) => ({ context: changed(context, event) }),
          TOUCH: ({ context, event }) => ({ context: touched(context, event) }),
          VALIDATED: ({ context, event }) => {
            const async = validated(context, event);
            return async === undefined ? undefined : { context: { async } };
          },
          SUBMIT: ({ context }) => submitOrStay(context, { touched: mapKeys(context.values, (): true => true) }),
          RESET: ({ context, event }) => ({ context: resetTo(context, event) }),
        },
      },
      queued: {
        on: {
          CHANGE: ({ context, event }) => ({ target: 'editing', context: changed(context, event) }),
          TOUCH: ({ context, event }) => ({ context: touched(context, event) }),
          VALIDATED: ({ context, event }) => {
            const async = validated(context, event);
            return async === undefined ? undefined : submitOrStay(context, { async });
          },
          RESET: ({ context, event }) => ({ target: 'editing', context: resetTo(context, event) }),
        },
      },
      submitting: {
        on: {
          RESET: ({ context, event }) => ({ context: resetTo(context, event) }),
        },
        invoke: fromPromise(async ctx => ctx.onSubmit(ctx.values), {
          onDone: {
            target: 'editing',
            actions: [assign(() => ({ error: undefined })), (_, event) => event.output()],
          },
          onError: [
            {
              guard: (_, e) => Boolean(e.error) && isReverificationCancelledError(e.error),
              target: 'editing',
              actions: assign(() => ({ error: undefined })),
            },
            {
              target: 'editing',
              actions: assign((ctx, e) => ({ error: toFormError(e.error, ctx) })),
            },
          ],
        }),
      },
    },
  });
}

type EventOf<TValues extends object, TType extends FormEvent<TValues>['type']> = Extract<
  FormEvent<TValues>,
  { type: TType }
>;

function changed<TValues extends object>(
  context: FormContext<TValues>,
  event: EventOf<TValues, 'CHANGE'>,
): Partial<FormContext<TValues>> {
  return {
    values: { ...context.values, [event.name]: event.value },
    async: { ...context.async, [event.name]: asyncStateFor(context, event.name, event.value) },
    error: withoutField(context.error, event.name),
  };
}

function touched<TValues extends object>(
  context: FormContext<TValues>,
  event: EventOf<TValues, 'TOUCH'>,
): Partial<FormContext<TValues>> {
  return { touched: { ...context.touched, [event.name]: true } };
}

function validated<TValues extends object>(
  context: FormContext<TValues>,
  event: EventOf<TValues, 'VALIDATED'>,
): FormContext<TValues>['async'] | undefined {
  if (context.async[event.name]?.value !== event.value) {
    return undefined;
  }
  return { ...context.async, [event.name]: { value: event.value, feedback: event.feedback, pending: false } };
}

function resetTo<TValues extends object>(
  context: FormContext<TValues>,
  event: EventOf<TValues, 'RESET'>,
): Partial<FormContext<TValues>> {
  return {
    values: event.values ?? context.initialValues,
    baseline: event.values,
    touched: {},
    async: {},
    error: undefined,
  };
}
