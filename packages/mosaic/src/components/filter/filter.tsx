'use client';

import { useMergeRefs } from '@floating-ui/react';
import * as stylex from '@stylexjs/stylex';
import React from 'react';

import { useListRemovalFocus } from '../../hooks/use-list-removal-focus';
import { ChevronRight } from '../../icons/glyphs/chevron-right';
import { Plus } from '../../icons/glyphs/plus';
import { X } from '../../icons/glyphs/x';
import type { MosaicMessages } from '../../localization';
import { fill, plural, useLocale, useMessages } from '../../localization';
import { Form } from '../../primitives/form';
import { useControllableState } from '../../primitives/hooks/use-controllable-state';
import { Menu as MenuPrimitive } from '../../primitives/menu';
import { useRender } from '../../primitives/utils';
import type { MosaicComponentProps } from '../../props';
import { mergeStyleProps, themeProps } from '../../props';
import { focusOutline } from '../../styles/focus-outline.styles';
import { reset } from '../../styles/reset.styles';
import { rtl } from '../../styles/rtl.styles';
import { truncationStyles } from '../../styles/typography.styles';
import { formatDate } from '../../utils/format-date';
import { Button } from '../button';
import { Checkbox } from '../checkbox';
import { Icon } from '../icon';
import { Input } from '../input';
import { Menu } from '../menu';
import { item as menuItem } from '../menu/menu.styles';
import { Popover } from '../popover';
import { Radio } from '../radio';
import { VisuallyHidden } from '../visually-hidden';
import type { FilterContextValue, FilterUpdateOptions } from './filter.context';
import {
  FilterChipContext,
  FilterContext,
  useFilterChip,
  useFilterChipContext,
  useFilterContext,
} from './filter.context';
import type { FilterCondition, FilterField, FilterOptionField, FilterValue } from './filter.state';
import {
  arity,
  defaultOperator,
  emptyValue,
  isConditionComplete,
  normalizeCondition,
  operatorsFor,
  toNumbers,
  toStrings,
} from './filter.state';
import { styles } from './filter.styles';

const EMPTY: FilterCondition[] = [];

type Messages = MosaicMessages['filter'];

type FocusRequest = { kind: 'removal' | 'add' | null; tick: number };

export interface FilterRootProps {
  fields: readonly FilterField[];
  value?: FilterCondition[];
  defaultValue?: FilterCondition[];
  onValueChange?: (value: FilterCondition[]) => void;
  disabled?: boolean;
  children: React.ReactNode;
}

function FilterRoot({
  fields,
  value: valueProp,
  defaultValue,
  onValueChange,
  disabled = false,
  children,
}: FilterRootProps) {
  const m = useMessages('filter');
  const [value, setValue] = useControllableState(valueProp, defaultValue ?? EMPTY, onValueChange);
  const [working, setWorking] = React.useState<Record<string, FilterCondition>>({});
  const [editing, setEditing] = React.useState<string | null>(null);
  const [announcement, setAnnouncement] = React.useState('');
  const [focusRequest, setFocusRequest] = React.useState<FocusRequest>({ kind: null, tick: 0 });
  const idPrefix = React.useId();
  const counter = React.useRef(0);
  const addTriggerRef = React.useRef<HTMLButtonElement | null>(null);

  const valueRef = React.useRef(value);
  const workingRef = React.useRef(working);
  React.useLayoutEffect(() => {
    valueRef.current = value;
    workingRef.current = working;
  }, [value, working]);

  const fieldsById = React.useMemo(() => new Map(fields.map(field => [field.id, field])), [fields]);
  const getField = React.useCallback((id: string) => fieldsById.get(id), [fieldsById]);

  const items = React.useMemo(() => {
    const applied = value.map(condition => working[condition.id] ?? condition);
    const drafts = Object.values(working).filter(condition => !value.some(item => item.id === condition.id));
    return [...applied, ...drafts].filter(condition => fieldsById.has(condition.field));
  }, [value, working, fieldsById]);

  const apply = (next: FilterCondition[]) => {
    valueRef.current = next;
    setValue(next);
  };

  const setWorkingEntry = (id: string, condition: FilterCondition | null) => {
    const next = { ...workingRef.current };
    if (condition) {
      next[id] = condition;
    } else {
      delete next[id];
    }
    workingRef.current = next;
    setWorking(next);
  };

  const find = (id: string) => workingRef.current[id] ?? valueRef.current.find(item => item.id === id);
  const isApplied = (id: string) => valueRef.current.some(item => item.id === id);

  const commit = (condition: FilterCondition) => {
    const list = valueRef.current;
    const applied = isApplied(condition.id);
    setWorkingEntry(condition.id, null);
    apply(applied ? list.map(item => (item.id === condition.id ? condition : item)) : [...list, condition]);
    const field = getField(condition.field);
    if (field) {
      setAnnouncement(fill(applied ? m.announcements.changed : m.announcements.added, { field: field.label }));
    }
  };

  const removeNow = (id: string) => {
    const condition = find(id);
    if (!condition) {
      return;
    }
    const applied = isApplied(id);
    setWorkingEntry(id, null);
    setEditing(current => (current === id ? null : current));
    const field = getField(condition.field);
    if (applied) {
      apply(valueRef.current.filter(item => item.id !== id));
      if (field) {
        setAnnouncement(fill(m.announcements.removed, { field: field.label }));
      }
    }
  };

  const removal = useListRemovalFocus({
    ids: items.map(item => item.id),
    onRemove: removeNow,
    fallback: () => addTriggerRef.current,
  });
  const finalFocus = removal.finalFocus;

  React.useEffect(() => {
    if (focusRequest.kind === 'removal') {
      finalFocus()?.focus();
    } else if (focusRequest.kind === 'add') {
      addTriggerRef.current?.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one focus move per request, not per render
  }, [focusRequest]);

  const requestFocus = (kind: FocusRequest['kind']) => setFocusRequest(current => ({ kind, tick: current.tick + 1 }));

  const remove = (id: string) => {
    if (disabled) {
      return;
    }
    const applied = isApplied(id);
    void removal.remove(id).then(() => requestFocus(applied ? 'removal' : 'add'));
  };

  const update: FilterContextValue['update'] = (id, patch, options) => {
    const current = find(id);
    const field = current ? getField(current.field) : undefined;
    if (!current || !field || disabled) {
      return null;
    }
    const next = normalizeCondition(field, { ...current, ...patch });
    if (options?.commit && isConditionComplete(field, next)) {
      commit(next);
    } else {
      setWorkingEntry(id, next);
    }
    return next;
  };

  const finish = (id: string) => {
    const condition = workingRef.current[id];
    if (!condition) {
      return;
    }
    const field = getField(condition.field);
    if (field && isConditionComplete(field, condition)) {
      commit(condition);
    } else {
      remove(id);
    }
  };

  const add: FilterContextValue['add'] = (fieldId, patch) => {
    const field = getField(fieldId);
    if (!field || disabled) {
      return null;
    }
    const existing = field.allowMultiple
      ? undefined
      : [...valueRef.current, ...Object.values(workingRef.current)].find(item => item.field === fieldId);
    if (existing) {
      if (patch) {
        update(existing.id, patch, { commit: true });
      } else {
        setEditing(existing.id);
      }
      return existing.id;
    }
    counter.current += 1;
    const id = `${idPrefix}-${counter.current}`;
    const condition = normalizeCondition(field, {
      id,
      field: fieldId,
      operator: patch?.operator ?? defaultOperator(field),
      value: patch?.value ?? emptyValue(field),
    });
    if (patch && isConditionComplete(field, condition)) {
      commit(condition);
    } else {
      setWorkingEntry(id, condition);
      setEditing(id);
    }
    return id;
  };

  const clear = () => {
    if (disabled) {
      return;
    }
    workingRef.current = {};
    setWorking({});
    setEditing(null);
    apply([]);
    setAnnouncement(m.announcements.cleared);
    requestFocus('add');
  };

  const context: FilterContextValue = {
    fields,
    getField,
    value,
    items,
    disabled,
    editing,
    setEditing,
    isDraft: id => !value.some(item => item.id === id),
    add,
    update,
    finish,
    remove,
    clear,
    registerRemove: removal.registerTrigger,
    addTriggerRef,
  };

  return (
    <FilterContext.Provider value={context}>
      {children}
      <VisuallyHidden
        role='status'
        aria-live='polite'
      >
        {announcement}
      </VisuallyHidden>
    </FilterContext.Provider>
  );
}

function formatOption(field: FilterOptionField, value: FilterValue, m: Messages, locale: string) {
  const labels = toStrings(value).map(v => field.options.find(option => option.value === v)?.label ?? v);
  return labels.length > 2
    ? plural(m.selected, labels.length, locale)
    : new Intl.ListFormat(locale, { type: 'unit', style: 'short' }).format(labels);
}

function formatRange(texts: string[], range: boolean, m: Messages) {
  const [from = '', to = ''] = texts;
  return range ? fill(m.range, { from, to }) : from;
}

function formatValue(field: FilterField, condition: FilterCondition, m: Messages, locale: string): string | null {
  if (!isConditionComplete(field, condition)) {
    return null;
  }
  const { operator, value } = condition;
  const range = operator === 'between';
  switch (field.type) {
    case 'option':
      return formatOption(field, value, m, locale);
    case 'text':
      return typeof value === 'string' ? value : null;
    case 'number': {
      const format = new Intl.NumberFormat(locale);
      return formatRange(
        toNumbers(value).map(n => format.format(n)),
        range,
        m,
      );
    }
    case 'date':
      return formatRange(
        toStrings(value).map(iso => formatDate(new Date(`${iso}T00:00:00`), locale)),
        range,
        m,
      );
    case 'boolean':
      return value === true ? m.yes : m.no;
  }
}

function useChipText() {
  const { condition, field } = useFilterChipContext('Filter.Chip');
  const m = useMessages('filter');
  const locale = useLocale();
  const operator = m.operators[condition.operator];
  const value = formatValue(field, condition, m, locale);
  return { operator, value, summary: fill(m.summary, { field: field.label, operator, value: value ?? m.emptyValue }) };
}

export type FilterAddProps = MosaicComponentProps<'button'>;

const Add = React.forwardRef<HTMLButtonElement, FilterAddProps>(function MosaicFilterAdd(
  { children, xstyle, disabled, ...rest },
  ref,
) {
  const context = useFilterContext('Filter.Add');
  const m = useMessages('filter');
  const [open, setOpen] = React.useState(false);
  const pending = React.useRef<string | null>(null);
  const touched = React.useRef(new Set<string>());
  const mergedRef = useMergeRefs([ref, context.addTriggerRef]);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      return;
    }
    for (const id of touched.current) {
      context.finish(id);
    }
    touched.current.clear();
    requestAnimationFrame(() => {
      const fieldId = pending.current;
      pending.current = null;
      if (fieldId) {
        context.add(fieldId);
      }
    });
  };

  return (
    <Menu.Root
      open={open}
      onOpenChange={onOpenChange}
    >
      <Menu.Trigger
        ref={mergedRef}
        disabled={context.disabled || disabled}
        render={props => (
          <Button
            color='neutral'
            variant='outline'
            size='md'
            {...props}
          />
        )}
        {...mergeStyleProps(themeProps('filter-add'), stylex.props(xstyle), rest)}
      >
        <Icon glyph={Plus} />
        {children ?? m.add}
      </Menu.Trigger>
      <Menu.Popup>
        {context.fields.map(field =>
          field.type === 'option' ? (
            <AddOptionSubmenu
              key={field.id}
              field={field}
              onTouch={id => touched.current.add(id)}
            />
          ) : (
            <Menu.Item
              key={field.id}
              label={field.label}
              onClick={() => {
                pending.current = field.id;
              }}
            >
              {field.icon ? (
                <Menu.Media>
                  <Icon glyph={field.icon} />
                </Menu.Media>
              ) : null}
              <Menu.Label>{field.label}</Menu.Label>
            </Menu.Item>
          ),
        )}
      </Menu.Popup>
    </Menu.Root>
  );
});

function AddOptionSubmenu({ field, onTouch }: { field: FilterOptionField; onTouch: (id: string) => void }) {
  const context = useFilterContext('Filter.Add');
  const [created, setCreated] = React.useState<string | null>(null);
  const target = field.allowMultiple
    ? context.items.find(item => item.id === created)
    : context.items.find(item => item.field === field.id);
  const picked = target ? toStrings(target.value) : [];

  const toggle = (optionValue: string, checked: boolean) => {
    const next = checked ? [...picked, optionValue] : picked.filter(item => item !== optionValue);
    if (target) {
      context.update(target.id, { value: next }, { commit: true });
      onTouch(target.id);
      return;
    }
    if (next.length === 0) {
      return;
    }
    const id = context.add(field.id, { value: next });
    if (id) {
      setCreated(id);
      onTouch(id);
    }
  };

  return (
    <MenuPrimitive.Root>
      <MenuPrimitive.Trigger
        render={props => (
          <button
            type='button'
            {...mergeStyleProps(
              themeProps('menu-item'),
              stylex.props(reset.base, focusOutline.visible, menuItem.base),
              props,
            )}
          />
        )}
      >
        {field.icon ? (
          <Menu.Media>
            <Icon glyph={field.icon} />
          </Menu.Media>
        ) : null}
        <Menu.Label>{field.label}</Menu.Label>
        <Menu.Media>
          <Icon
            glyph={ChevronRight}
            xstyle={rtl.mirror}
          />
        </Menu.Media>
      </MenuPrimitive.Trigger>
      <Menu.Popup>
        <OptionItems
          field={field}
          picked={picked}
          onToggle={toggle}
        />
      </Menu.Popup>
    </MenuPrimitive.Root>
  );
}

function OptionItems({
  field,
  picked,
  onToggle,
}: {
  field: FilterOptionField;
  picked: string[];
  onToggle: (value: string, checked: boolean) => void;
}) {
  return (
    <>
      {field.options.map(option => (
        <Menu.CheckboxItem
          key={option.value}
          label={option.label}
          checked={picked.includes(option.value)}
          onCheckedChange={checked => onToggle(option.value, checked)}
        >
          <Menu.CheckboxItemIndicator>
            <Checkbox />
          </Menu.CheckboxItemIndicator>
          {option.icon ? (
            <Menu.Media>
              <Icon glyph={option.icon} />
            </Menu.Media>
          ) : null}
          <Menu.Label>{option.label}</Menu.Label>
        </Menu.CheckboxItem>
      ))}
    </>
  );
}

export interface FilterListProps extends Omit<MosaicComponentProps<'div'>, 'children'> {
  children?: (condition: FilterCondition) => React.ReactNode;
}

const List = React.forwardRef<HTMLDivElement, FilterListProps>(function MosaicFilterList(
  { children, render, xstyle, ...rest },
  ref,
) {
  const context = useFilterContext('Filter.List');
  const m = useMessages('filter');
  const element = useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {
      role: 'group',
      'aria-label': m.applied,
      ...mergeStyleProps(themeProps('filter-list'), stylex.props(reset.base, styles.list, xstyle), rest),
      children: context.items.map(condition => {
        const field = context.getField(condition.field);
        if (!field) {
          return null;
        }
        return (
          <FilterChipContext.Provider
            key={condition.id}
            value={{ condition, field }}
          >
            {children ? children(condition) : <Chip />}
          </FilterChipContext.Provider>
        );
      }),
    },
  });
  return context.items.length === 0 ? null : element;
});

export type FilterChipProps = MosaicComponentProps<'div'>;

const Chip = React.forwardRef<HTMLDivElement, FilterChipProps>(function MosaicFilterChip(
  { children, render, xstyle, onKeyDown, ...rest },
  ref,
) {
  const { condition, field } = useFilterChipContext('Filter.Chip');
  const context = useFilterContext('Filter.Chip');
  const { summary } = useChipText();

  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {
      role: 'group',
      'aria-label': summary,
      onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => {
        onKeyDown?.(event);
        const target = event.target;
        if (
          !event.defaultPrevented &&
          (event.key === 'Backspace' || event.key === 'Delete') &&
          target instanceof HTMLButtonElement &&
          event.currentTarget.contains(target)
        ) {
          event.preventDefault();
          context.remove(condition.id);
        }
      },
      ...mergeStyleProps(
        themeProps('filter-chip', { field: field.id, draft: context.isDraft(condition.id) }),
        stylex.props(reset.base, styles.chip, focusOutline.within, xstyle),
        rest,
      ),
      children: children ?? (
        <>
          <ChipField />
          <ChipOperator />
          <ChipValue />
          <ChipRemove />
        </>
      ),
    },
  });
});

export type FilterChipFieldProps = MosaicComponentProps<'span'>;

const ChipField = React.forwardRef<HTMLSpanElement, FilterChipFieldProps>(function MosaicFilterChipField(
  { children, render, xstyle, ...rest },
  ref,
) {
  const { field } = useFilterChipContext('Filter.ChipField');
  return useRender({
    defaultTagName: 'span',
    render,
    ref,
    props: {
      ...mergeStyleProps(
        themeProps('filter-chip-field'),
        stylex.props(reset.base, styles.segment, styles.field, xstyle),
        rest,
      ),
      children: children ?? (
        <>
          {field.icon ? (
            <Icon
              glyph={field.icon}
              size='sm'
            />
          ) : null}
          {field.label}
        </>
      ),
    },
  });
});

export type FilterChipOperatorProps = MosaicComponentProps<'button'>;

const ChipOperator = React.forwardRef<HTMLButtonElement, FilterChipOperatorProps>(function MosaicFilterChipOperator(
  { xstyle, children, ...rest },
  ref,
) {
  const chip = useFilterChip();
  const context = useFilterContext('Filter.ChipOperator');
  const m = useMessages('filter');
  const { condition, field } = chip;
  const choices = operatorsFor(field, condition.value);
  const label = m.operators[condition.operator];

  if (choices.length < 2) {
    return (
      <span
        {...mergeStyleProps(
          themeProps('filter-chip-operator'),
          stylex.props(reset.base, styles.segment, styles.operator, xstyle),
        )}
      >
        {children ?? label}
      </span>
    );
  }

  const name = fill(m.operatorLabel, { field: field.label });
  return (
    <MenuPrimitive.Root>
      <MenuPrimitive.Trigger
        ref={ref}
        disabled={context.disabled}
        aria-label={`${name}: ${label}`}
        {...mergeStyleProps(
          themeProps('filter-chip-operator'),
          stylex.props(reset.base, styles.segment, styles.interactive, styles.operator, xstyle),
          rest,
        )}
      >
        {children ?? label}
      </MenuPrimitive.Trigger>
      <Menu.Popup>
        <Menu.RadioGroup
          aria-label={name}
          value={condition.operator}
          onValueChange={next => {
            const operator = choices.find(choice => choice === next);
            if (operator) {
              chip.setOperator(operator);
            }
          }}
        >
          {choices.map(operator => (
            <Menu.RadioItem
              key={operator}
              value={operator}
              label={m.operators[operator]}
              closeOnClick
            >
              <Menu.RadioItemIndicator>
                <Radio.Item />
              </Menu.RadioItemIndicator>
              <Menu.Label>{m.operators[operator]}</Menu.Label>
            </Menu.RadioItem>
          ))}
        </Menu.RadioGroup>
      </Menu.Popup>
    </MenuPrimitive.Root>
  );
});

export type FilterChipValueProps = MosaicComponentProps<'button'>;

const ChipValue = React.forwardRef<HTMLButtonElement, FilterChipValueProps>(function MosaicFilterChipValue(
  { xstyle, children, ...rest },
  ref,
) {
  const chip = useFilterChip();
  const context = useFilterContext('Filter.ChipValue');
  const m = useMessages('filter');
  const { value } = useChipText();
  const { field, condition } = chip;
  const name = fill(m.valueLabel, { field: field.label });

  const onOpenChange = (open: boolean) => {
    if (open) {
      chip.setEditing(true);
    } else if (context.editing === condition.id) {
      chip.finish();
    }
  };

  const triggerProps = {
    ref,
    disabled: context.disabled,
    'aria-label': `${name}: ${value ?? m.emptyValue}`,
    ...mergeStyleProps(
      themeProps('filter-chip-value', { empty: value === null }),
      stylex.props(
        reset.base,
        styles.segment,
        styles.interactive,
        styles.value,
        value === null && styles.placeholder,
        xstyle,
      ),
      rest,
    ),
    children: <span {...stylex.props(truncationStyles.singleLine)}>{children ?? value ?? m.emptyValue}</span>,
  };

  if (field.type === 'option') {
    const picked = toStrings(condition.value);
    return (
      <MenuPrimitive.Root
        open={chip.isEditing}
        onOpenChange={onOpenChange}
      >
        <MenuPrimitive.Trigger {...triggerProps} />
        <Menu.Popup>
          <OptionItems
            field={field}
            picked={picked}
            onToggle={(option, checked) =>
              chip.setValue(checked ? [...picked, option] : picked.filter(item => item !== option), { commit: true })
            }
          />
        </Menu.Popup>
      </MenuPrimitive.Root>
    );
  }

  if (field.type === 'boolean') {
    return (
      <MenuPrimitive.Root
        open={chip.isEditing}
        onOpenChange={onOpenChange}
      >
        <MenuPrimitive.Trigger {...triggerProps} />
        <Menu.Popup>
          <Menu.RadioGroup
            aria-label={name}
            value={String(condition.value)}
            onValueChange={next => chip.setValue(next === 'true', { commit: true })}
          >
            <Menu.RadioItem
              value='true'
              label={m.yes}
              closeOnClick
            >
              <Menu.RadioItemIndicator>
                <Radio.Item />
              </Menu.RadioItemIndicator>
              <Menu.Label>{m.yes}</Menu.Label>
            </Menu.RadioItem>
            <Menu.RadioItem
              value='false'
              label={m.no}
              closeOnClick
            >
              <Menu.RadioItemIndicator>
                <Radio.Item />
              </Menu.RadioItemIndicator>
              <Menu.Label>{m.no}</Menu.Label>
            </Menu.RadioItem>
          </Menu.RadioGroup>
        </Menu.Popup>
      </MenuPrimitive.Root>
    );
  }

  return (
    <Popover.Root
      open={chip.isEditing}
      onOpenChange={onOpenChange}
      placement='bottom-start'
      initialFocus='first'
    >
      <Popover.Trigger {...triggerProps} />
      <Popover.Popup
        aria-label={name}
        size='sm'
      >
        <Editor />
      </Popover.Popup>
    </Popover.Root>
  );
});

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

const Editor = React.forwardRef<HTMLFormElement, FilterEditorProps>(function MosaicFilterEditor(
  { xstyle, render, ...rest },
  ref,
) {
  const chip = useFilterChip();
  const m = useMessages('filter');
  const { field, condition } = chip;
  const range = arity(condition.operator) === 2;
  const initial = toStrings(Array.isArray(condition.value) ? condition.value.map(String) : condition.value);
  const [start, setStart] = React.useState(initial[0] ?? '');
  const [end, setEnd] = React.useState(initial[1] ?? '');

  const change = (nextStart: string, nextEnd: string) => {
    setStart(nextStart);
    setEnd(nextEnd);
    chip.setValue(toValue(field, range ? [nextStart, nextEnd] : [nextStart]));
  };

  const shared = { size: 'sm' as const, xstyle: styles.panelInput, ...inputProps(field) };

  return (
    <Form
      ref={ref}
      render={render}
      onSubmit={event => {
        event.preventDefault();
        chip.finish();
      }}
      {...mergeStyleProps(themeProps('filter-editor'), stylex.props(reset.base, styles.panel, xstyle), rest)}
    >
      <div {...stylex.props(reset.base, styles.panelRow)}>
        <Input
          {...shared}
          aria-label={range ? m.from : field.label}
          value={start}
          onChange={event => change(event.currentTarget.value, end)}
        />
        {range ? (
          <Input
            {...shared}
            aria-label={m.to}
            value={end}
            onChange={event => change(start, event.currentTarget.value)}
          />
        ) : null}
      </div>
      <div {...stylex.props(reset.base, styles.panelActions)}>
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

export interface FilterChipRemoveProps extends MosaicComponentProps<'button'> {
  'aria-label'?: string;
}

const ChipRemove = React.forwardRef<HTMLButtonElement, FilterChipRemoveProps>(function MosaicFilterChipRemove(
  { xstyle, render, onClick, children, ...rest },
  ref,
) {
  const { condition, field } = useFilterChipContext('Filter.ChipRemove');
  const context = useFilterContext('Filter.ChipRemove');
  const m = useMessages('filter');
  return useRender({
    defaultTagName: 'button',
    render,
    ref: [ref, context.registerRemove(condition.id)],
    props: {
      type: 'button',
      disabled: context.disabled,
      'aria-label': fill(m.remove, { field: field.label }),
      onClick: (event: React.MouseEvent<HTMLButtonElement>) => {
        onClick?.(event);
        if (!event.defaultPrevented) {
          context.remove(condition.id);
        }
      },
      ...mergeStyleProps(
        themeProps('filter-chip-remove'),
        stylex.props(reset.base, styles.segment, styles.interactive, styles.remove, xstyle),
        rest,
      ),
      children: children ?? (
        <Icon
          glyph={X}
          size='sm'
        />
      ),
    },
  });
});

export type FilterClearProps = MosaicComponentProps<'button'>;

const Clear = React.forwardRef<HTMLButtonElement, FilterClearProps>(function MosaicFilterClear(
  { children, onClick, xstyle, ...rest },
  ref,
) {
  const context = useFilterContext('Filter.Clear');
  const m = useMessages('filter');
  if (context.items.length === 0) {
    return null;
  }
  return (
    <Button
      ref={ref}
      color='neutral'
      variant='ghost'
      size='md'
      disabled={context.disabled}
      onClick={event => {
        onClick?.(event);
        if (!event.defaultPrevented) {
          context.clear();
        }
      }}
      {...mergeStyleProps(themeProps('filter-clear'), stylex.props(xstyle), rest)}
    >
      {children ?? m.clear}
    </Button>
  );
});

export type FilterBarProps = MosaicComponentProps<'div'>;

const Bar = React.forwardRef<HTMLDivElement, FilterBarProps>(function MosaicFilterBar(
  { children, render, xstyle, ...rest },
  ref,
) {
  const context = useFilterContext('Filter.Bar');
  const element = useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: {
      ...mergeStyleProps(themeProps('filter-bar'), stylex.props(reset.base, styles.bar, xstyle), rest),
      children: children ?? (
        <>
          <List />
          <Clear />
        </>
      ),
    },
  });
  return context.items.length === 0 ? null : element;
});

export type { FilterUpdateOptions };

export {
  FilterRoot,
  Add as FilterAdd,
  Bar as FilterBar,
  List as FilterList,
  Chip as FilterChip,
  ChipField as FilterChipField,
  ChipOperator as FilterChipOperator,
  ChipValue as FilterChipValue,
  ChipRemove as FilterChipRemove,
  Editor as FilterEditor,
  Clear as FilterClear,
};
