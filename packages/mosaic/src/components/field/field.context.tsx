import { useSafeLayoutEffect } from '@clerk/shared/react';
import React from 'react';

/** `label` for natively labelable controls; `span` for a control a `<label>` would activate on click. */
export type FieldLabelElementType = 'label' | 'span';

export type FieldOrientation = 'vertical' | 'horizontal';

interface RegisteredControl {
  id: string | null;
  labelElementType: FieldLabelElementType;
  checked: boolean | undefined;
}

interface FieldContextValue {
  controlId: string;
  labelElementType: FieldLabelElementType;
  checked: boolean | undefined;
  orientation: FieldOrientation;
  disabled: boolean;
  focusableWhenDisabled: boolean;
  required: boolean;
  invalid: boolean;
  labelIds: string[];
  messageIds: string[];
  registerControlId: (source: symbol, control: RegisteredControl | undefined) => void;
  focusControl: () => void;
  setLabelIds: React.Dispatch<React.SetStateAction<string[]>>;
  setMessageIds: React.Dispatch<React.SetStateAction<string[]>>;
}

const FieldContext = React.createContext<FieldContextValue | null>(null);

export function mergeIds(...values: Array<string | undefined>): string | undefined {
  const ids = Array.from(new Set(values.flatMap(value => value?.split(/\s+/).filter(Boolean) ?? [])));
  return ids.length > 0 ? ids.join(' ') : undefined;
}

interface FieldProviderProps extends React.PropsWithChildren {
  orientation: FieldOrientation;
  disabled: boolean;
  focusableWhenDisabled: boolean;
  required: boolean;
  invalid: boolean;
}

export function FieldProvider({
  children,
  orientation,
  disabled,
  focusableWhenDisabled,
  required,
  invalid,
}: FieldProviderProps) {
  const generatedId = React.useId();
  const defaultControlId = `cl-field-${generatedId}`;
  const [controlId, setControlId] = React.useState(defaultControlId);
  const [labelElementType, setLabelElementType] = React.useState<FieldLabelElementType>('label');
  const [checked, setChecked] = React.useState<boolean | undefined>(undefined);
  const [labelIds, setLabelIds] = React.useState<string[]>([]);
  const [messageIds, setMessageIds] = React.useState<string[]>([]);
  const controlIds = React.useRef(new Map<symbol, RegisteredControl>());
  const warnedAboutMultipleControls = React.useRef(false);
  const registerControlId = React.useCallback(
    (source: symbol, control: RegisteredControl | undefined) => {
      if (control === undefined) {
        controlIds.current.delete(source);
      } else {
        controlIds.current.set(source, control);
      }

      if (
        process.env.NODE_ENV !== 'production' &&
        controlIds.current.size > 1 &&
        !warnedAboutMultipleControls.current
      ) {
        warnedAboutMultipleControls.current = true;
        console.warn(
          '[Clerk] <Field.Root> supports a single form control. Use a separate <Field.Root> for each control or native <fieldset> semantics for grouped controls.',
        );
      }

      const first = controlIds.current.values().next().value;
      setControlId(first?.id ?? defaultControlId);
      setLabelElementType(first?.labelElementType ?? 'label');
      setChecked(first?.checked);
    },
    [defaultControlId],
  );
  const focusControl = React.useCallback(() => document.getElementById(controlId)?.focus(), [controlId]);
  const context = React.useMemo<FieldContextValue>(
    () => ({
      controlId,
      labelElementType,
      checked,
      orientation,
      disabled,
      focusableWhenDisabled,
      required,
      invalid,
      labelIds,
      messageIds,
      registerControlId,
      focusControl,
      setLabelIds,
      setMessageIds,
    }),
    [
      controlId,
      labelElementType,
      checked,
      orientation,
      disabled,
      focusableWhenDisabled,
      required,
      invalid,
      labelIds,
      messageIds,
      registerControlId,
      focusControl,
    ],
  );

  return <FieldContext.Provider value={context}>{children}</FieldContext.Provider>;
}

export function useOptionalFieldContext() {
  return React.useContext(FieldContext);
}

export function FieldReset({ children }: React.PropsWithChildren) {
  return <FieldContext.Provider value={null}>{children}</FieldContext.Provider>;
}

interface CheckedInputProps {
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: React.ChangeEventHandler<HTMLInputElement>;
}

export function useCheckedInput({ checked, defaultChecked, onChange }: CheckedInputProps) {
  const [uncontrolled, setUncontrolled] = React.useState(defaultChecked ?? false);
  const [input, setInput] = React.useState<HTMLInputElement | null>(null);
  const form = input?.form;
  React.useEffect(() => {
    if (!input) {
      return;
    }
    const handleNativeChange = () => setUncontrolled(input.checked);
    input.addEventListener('change', handleNativeChange);
    return () => input.removeEventListener('change', handleNativeChange);
  }, [input]);
  React.useEffect(() => {
    if (!input || !form) {
      return;
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const handleReset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setUncontrolled(input.checked));
    };
    form.addEventListener('reset', handleReset);
    return () => {
      clearTimeout(timer);
      form.removeEventListener('reset', handleReset);
    };
  }, [input, form]);
  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setUncontrolled(event.target.checked);
    onChange?.(event);
  };
  return { checked: checked ?? uncontrolled, onChange: handleChange, ref: setInput };
}

export function useRegisterFieldPartId(
  id: string | undefined,
  setIds: React.Dispatch<React.SetStateAction<string[]>> | undefined,
) {
  useSafeLayoutEffect(() => {
    if (!id || !setIds) {
      return undefined;
    }

    setIds(ids => (ids.includes(id) ? ids : [...ids, id]));
    return () => setIds(ids => ids.filter(value => value !== id));
  }, [id, setIds]);
}

interface FieldMessageContextValue {
  register: (key: symbol, element: HTMLElement | null) => void;
}

const FieldMessageContext = React.createContext<FieldMessageContextValue | null>(null);

export function FieldMessageProvider({ register, children }: React.PropsWithChildren<FieldMessageContextValue>) {
  const context = React.useMemo<FieldMessageContextValue>(() => ({ register }), [register]);
  return <FieldMessageContext.Provider value={context}>{children}</FieldMessageContext.Provider>;
}

export function useRegisterFieldMessage(open: boolean): React.RefCallback<HTMLElement> {
  const register = React.useContext(FieldMessageContext)?.register;
  const key = React.useRef(Symbol('field-message'));

  return React.useCallback(
    (element: HTMLElement | null) => {
      register?.(key.current, open ? element : null);
    },
    [register, open],
  );
}

interface FieldControlProps {
  id?: string;
  disabled?: boolean;
  required?: boolean;
  ariaInvalid?: React.AriaAttributes['aria-invalid'];
  ariaLabelledBy?: string;
  ariaDescribedBy?: string;
  labelElementType?: FieldLabelElementType;
  checked?: boolean;
}

export function useOptionalFieldControlProps({
  id,
  disabled,
  required,
  ariaInvalid,
  ariaLabelledBy,
  ariaDescribedBy,
  labelElementType = 'label',
  checked,
}: FieldControlProps) {
  const context = useOptionalFieldContext();
  const registerControlId = context?.registerControlId;
  const source = React.useRef(Symbol('field-control'));

  useSafeLayoutEffect(() => {
    if (!registerControlId) {
      return undefined;
    }

    registerControlId(source.current, { id: id ?? null, labelElementType, checked });
    return () => registerControlId(source.current, undefined);
  }, [registerControlId, id, labelElementType, checked]);

  if (!context) {
    return null;
  }

  return {
    id: context.controlId,
    disabled: disabled ?? context.disabled,
    focusableWhenDisabled: context.focusableWhenDisabled,
    required: required ?? context.required,
    'aria-invalid': ariaInvalid ?? (context.invalid ? true : undefined),
    'aria-labelledby': mergeIds(ariaLabelledBy, ...context.labelIds),
    'aria-describedby': mergeIds(ariaDescribedBy, ...context.messageIds),
  };
}
