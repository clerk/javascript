import { useCallback, useId, useRef } from 'react';

import { useErrorText, useMessages } from '../../localization';
import type { StateMachine } from '../../machine/types';
import { useMachine } from '../../machine/use-machine';
import { keysOf, mapKeys } from '../../primitives/utils/object';
import type { FieldsConfig, FormContext, FormEvent } from './form.machine';
import { createFormMachine, fieldConfig, fieldFeedback, firstInvalid, initialOf, isValid } from './form.machine';
import type { FieldFeedback } from './form-submit-error';

export interface UseFormOptions<TValues extends object, TResult = unknown> {
  initialValues: TValues;
  fields?: FieldsConfig<TValues>;
  onSubmit: (values: TValues) => Promise<TResult>;
  onSuccess?: (result: TResult, submittedValues: TValues) => void;
  canSubmit?: (values: TValues) => boolean;
  errorFallback?: string;
}

export interface FormField {
  feedback: FieldFeedback | undefined;
  isValidating: boolean;
  touched: boolean;
  isDirty: boolean;
}

export type TextFieldName<TValues extends object> = {
  [K in keyof TValues]: string extends TValues[K] ? K : never;
}[keyof TValues] &
  string;

export interface RegisteredField<TValues extends object, K extends keyof TValues> {
  name: K;
  value: TValues[K];
  onChange: (event: { target: { value: TValues[K] } }) => void;
  onBlur: () => void;
  ref: (element: HTMLElement | null) => void;
}

export interface RegisteredValueField<TValues extends object, K extends keyof TValues> {
  name: K;
  value: TValues[K];
  onValueChange: (value: TValues[K]) => void;
  onBlur: () => void;
  ref: (element: HTMLElement | null) => void;
}

export interface UseFormResult<TValues extends object> {
  id: string;
  values: TValues;
  fields: Record<keyof TValues, FormField>;
  error: string | undefined;
  isSubmitting: boolean;
  isDirty: boolean;
  canSubmit: boolean;
  /**
   * Props for a control that takes `onChange(event)`, such as `<input>` or `<textarea>`.
   * Wires `value`, `onChange`, `onBlur` and `ref`. Accepts only string fields. For a
   * control that takes `onValueChange(value)`, use `registerValue`.
   *
   * @example
   * <InputGroup.Input {...form.register('username')} />
   */
  register: <K extends TextFieldName<TValues>>(name: K) => RegisteredField<TValues, K>;
  /**
   * Props for a control that takes `onValueChange(value)`, such as `PhoneInput` or `OTP`.
   * Wires `value`, `onValueChange`, `onBlur` and `ref`. Passes the value through unchanged,
   * so it accepts a field of any type. For a control that takes `onChange(event)`, use
   * `register`.
   *
   * @example
   * <PhoneInput
   *   {...form.registerValue('phoneNumber')}
   *   countryTriggerLabel='Country, {country}'
   *   countryPopupLabel='Choose a country'
   *   countrySearchLabel='Search countries'
   * />
   */
  registerValue: <K extends keyof TValues>(name: K) => RegisteredValueField<TValues, K>;
  setValue: <K extends keyof TValues>(name: K, value: TValues[K]) => void;
  touch: (name: keyof TValues) => void;
  submit: () => void;
  handleSubmit: (event: { preventDefault: () => void }) => void;
  reset: (values?: TValues | ((current: TValues) => TValues)) => void;
}

type ElementRef = (element: HTMLElement | null) => void;

const always = () => true;

export function useForm<TValues extends object, TResult = unknown>(
  options: UseFormOptions<TValues, TResult>,
): UseFormResult<TValues> {
  const id = useId();
  const m = useMessages('form');
  const errorText = useErrorText();
  const elements = useRef(new Map<keyof TValues, HTMLElement>());
  const refs = useRef(new Map<keyof TValues, ElementRef>());

  const deps = {
    initialValues: options.initialValues,
    fields: options.fields,
    onSubmit: async (submittedValues: TValues) => {
      const { onSubmit, onSuccess } = options;
      const result = await onSubmit(submittedValues);
      return () => onSuccess?.(result, submittedValues);
    },
    canSubmit: options.canSubmit ?? always,
    fallbackMessage: options.errorFallback ?? m.error,
    errorText,
  };
  const machineRef = useRef<StateMachine<FormContext<TValues>, FormEvent<TValues>> | null>(null);
  if (machineRef.current === null) {
    machineRef.current = createFormMachine(deps);
  }
  // eslint-disable-next-line react/refs -- This ref holds an imperative resource or the latest callback outside React state.
  const [snapshot, send, actor] = useMachine(machineRef.current, { context: deps });
  const context = { ...snapshot.context, ...deps };
  const { values } = context;

  const focusFirstInvalid = useCallback(() => {
    const invalid = firstInvalid(actor.getSnapshot().context);
    if (invalid !== undefined) {
      elements.current.get(invalid)?.focus();
    }
  }, [actor]);
  const setValue = useCallback(
    <K extends keyof TValues>(name: K, value: TValues[K]) => {
      send({ type: 'CHANGE', name, value });
      const { async, fields, values: next } = actor.getSnapshot().context;
      const validateAsync = fieldConfig(fields, name)?.validateAsync;
      if (validateAsync === undefined || async[name]?.pending !== true || async[name].value !== value) {
        return;
      }
      const settle = (feedback: FieldFeedback | undefined) => {
        const wasQueued = actor.getSnapshot().value === 'queued';
        send({ type: 'VALIDATED', name, value, feedback });
        if (wasQueued) {
          focusFirstInvalid();
        }
      };
      void new Promise<FieldFeedback | undefined>(resolve => resolve(validateAsync(value, next))).then(settle, () =>
        settle(undefined),
      );
    },
    [actor, focusFirstInvalid, send],
  );
  const touch = useCallback((name: keyof TValues) => send({ type: 'TOUCH', name }), [send]);
  const refFor = useCallback((name: keyof TValues): ElementRef => {
    const existing = refs.current.get(name);
    if (existing !== undefined) {
      return existing;
    }
    const ref: ElementRef = element => {
      if (element === null) {
        elements.current.delete(name);
      } else {
        elements.current.set(name, element);
      }
    };
    refs.current.set(name, ref);
    return ref;
  }, []);
  const submit = useCallback(() => {
    send({ type: 'SUBMIT' });
    focusFirstInvalid();
  }, [focusFirstInvalid, send]);
  const handleSubmit = useCallback(
    (event: { preventDefault: () => void }) => {
      event.preventDefault();
      submit();
    },
    [submit],
  );
  const reset = useCallback(
    (nextValues?: TValues | ((current: TValues) => TValues)) =>
      send({
        type: 'RESET',
        values: typeof nextValues === 'function' ? nextValues(actor.getSnapshot().context.values) : nextValues,
      }),
    [actor, send],
  );

  const register = <K extends TextFieldName<TValues>>(name: K): RegisteredField<TValues, K> => ({
    name,
    value: values[name],
    onChange: event => setValue(name, event.target.value),
    onBlur: () => touch(name),
    ref: refFor(name),
  });
  const registerValue = <K extends keyof TValues>(name: K): RegisteredValueField<TValues, K> => ({
    name,
    value: values[name],
    onValueChange: value => setValue(name, value),
    onBlur: () => touch(name),
    ref: refFor(name),
  });

  const initial = initialOf(context);
  const fields = mapKeys(values, (name): FormField => {
    const feedback = fieldFeedback(context, name);
    const touched = context.touched[name] === true;
    return {
      feedback: feedback?.type === 'error' && !touched ? undefined : feedback,
      isValidating: context.async[name]?.pending === true,
      touched,
      isDirty: !Object.is(values[name], initial[name]),
    };
  });

  return {
    id,
    values,
    fields,
    error: context.error?.message,
    get isSubmitting() {
      const current = actor.getSnapshot();
      return current.value !== 'editing';
    },
    isDirty: keysOf(values).some(name => fields[name].isDirty),
    canSubmit: isValid(context),
    register,
    registerValue,
    setValue,
    touch,
    submit,
    handleSubmit,
    reset,
  };
}
