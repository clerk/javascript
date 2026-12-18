'use client';

import * as stylex from '@stylexjs/stylex';
import React from 'react';

import type { MosaicMessages } from '../../localization';
import { fill, useLocale, useMessages } from '../../localization';
import { Form } from '../../primitives/form';
import type { MosaicComponentProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { reset } from '../../styles/reset.styles';
import { formatDate } from '../../utils/format-date';
import { Button } from '../button';
import { Field } from '../field';
import { Input } from '../input';
import { useFilterChip } from './filter.context';
import type { FilterConditionError, FilterField, FilterValue } from './filter.state';
import { arity, toStrings, valueError } from './filter.state';
import { styles } from './filter.styles';

type Messages = MosaicMessages['filter'];

function toValue(field: FilterField, texts: string[]): FilterValue {
  switch (field.type) {
    case 'number':
      return texts.map(text => (text.trim() === '' ? Number.NaN : Number(text)));
    case 'date':
      return texts;
    case 'text':
    case 'option':
    case 'boolean':
      return texts[0] ?? '';
  }
}

function errorMessage(field: FilterField, error: FilterConditionError, m: Messages, locale: string) {
  if (field.type === 'date') {
    const day = (iso: string | undefined) => (iso ? formatDate(new Date(`${iso}T00:00:00`), locale) : '');
    return error === 'rangeUnderflow'
      ? fill(m.errors.dateUnderflow, { min: day(field.min) })
      : fill(m.errors.dateOverflow, { max: day(field.max) });
  }
  if (field.type !== 'number') {
    return '';
  }
  const number = (value: number | undefined) =>
    value === undefined ? '' : new Intl.NumberFormat(locale).format(value);
  switch (error) {
    case 'rangeUnderflow':
      return fill(m.errors.rangeUnderflow, { min: number(field.min) });
    case 'rangeOverflow':
      return fill(m.errors.rangeOverflow, { max: number(field.max) });
    case 'stepMismatch':
      return fill(m.errors.stepMismatch, { step: number(field.step) });
  }
}

function inputProps(field: FilterField) {
  switch (field.type) {
    case 'number':
      return { type: 'number', min: field.min, max: field.max, step: field.step };
    case 'date':
      return { type: 'date', min: field.min, max: field.max };
    case 'text':
      return { type: 'text', placeholder: field.placeholder };
    case 'option':
    case 'boolean':
      return { type: 'text' };
  }
}

export type FilterEditorProps = MosaicComponentProps<'form'>;

export const Editor = React.forwardRef<HTMLFormElement, FilterEditorProps>(function MosaicFilterEditor(
  { xstyle, render, ...rest },
  ref,
) {
  const chip = useFilterChip();
  const m = useMessages('filter');
  const locale = useLocale();
  const { field, condition } = chip;
  const range = arity(condition.operator) === 2;
  const [validating, setValidating] = React.useState(false);
  const inputs = React.useRef<Array<HTMLInputElement | null>>([]);
  const errorId = React.useId();
  const initial = toStrings(Array.isArray(condition.value) ? condition.value.map(String) : condition.value);
  const [start, setStart] = React.useState(initial[0] ?? '');
  const [end, setEnd] = React.useState(initial[1] ?? '');

  const change = (nextStart: string, nextEnd: string) => {
    setStart(nextStart);
    setEnd(nextEnd);
    chip.setValue(toValue(field, range ? [nextStart, nextEnd] : [nextStart]));
  };

  const shared = { size: 'sm' as const, xstyle: styles.panelInput, ...inputProps(field) };
  const values = toValue(field, range ? [start, end] : [start]);
  const errors = (Array.isArray(values) ? values : []).map(item => valueError(field, item));
  const invalidIndex = validating ? errors.findIndex(error => error !== null) : -1;
  const error = errors[invalidIndex] ?? null;
  const invalidProps = (index: number) =>
    index === invalidIndex ? { 'aria-invalid': true, 'aria-describedby': errorId } : {};

  return (
    <Form
      ref={ref}
      render={render}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          chip.cancel();
        }
      }}
      onSubmit={event => {
        event.preventDefault();
        const firstInvalid = errors.findIndex(item => item !== null);
        if (firstInvalid !== -1) {
          setValidating(true);
          inputs.current[firstInvalid]?.focus();
          return;
        }
        chip.finish();
      }}
      {...mergeStyleProps(themeProps('filter-editor'), stylex.props(reset.base, styles.panel, xstyle), rest)}
    >
      <div {...mergeStyleProps(themeProps('filter-editor-inputs'), stylex.props(reset.base, styles.panelRow))}>
        <Input
          {...shared}
          ref={element => {
            inputs.current[0] = element;
          }}
          aria-label={range ? m.from : field.label}
          {...invalidProps(0)}
          value={start}
          onChange={event => change(event.currentTarget.value, end)}
        />
        {range ? (
          <Input
            {...shared}
            ref={element => {
              inputs.current[1] = element;
            }}
            aria-label={m.to}
            {...invalidProps(1)}
            value={end}
            onChange={event => change(start, event.currentTarget.value)}
          />
        ) : null}
      </div>
      <Field.Message>
        <Field.Error id={errorId}>{error ? errorMessage(field, error, m, locale) : null}</Field.Error>
      </Field.Message>
      <div {...mergeStyleProps(themeProps('filter-editor-actions'), stylex.props(reset.base, styles.panelActions))}>
        <Button
          type='submit'
          size='sm'
        >
          {m.apply}
        </Button>
      </div>
    </Form>
  );
});
