import { useClerk } from '@clerk/shared/react';
import React, { forwardRef, memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { mergeRefs } from '@/ui/utils/mergeRefs';
import { extractDigits } from '@/ui/utils/phoneUtils';
import type { FeedbackType } from '@/ui/utils/useFormControl';

import { descriptors, Flex, Icon, Input, Text } from '../../customizables';
import { Checkmark, ChevronUpDown } from '../../icons';
import { common, type PropsOfComponent } from '../../styledSystem';
import { Select, SelectButton, SelectOptionList } from '../Select';
import type { CountryEntry, CountryIso } from './countryCodeData';
import { IsoToCountryMap } from './countryCodeData';
import type { PendingCaret } from './getCaretPosition';
import { getCaretPosition } from './getCaretPosition';
import { useFormattedPhoneNumber } from './useFormattedPhoneNumber';

const createSelectOption = (country: CountryEntry) => {
  return {
    searchTerm: `${country.iso} ${country.name} ${country.code}`,
    value: `${country.iso} ${country.name} ${country.code}`,
    country,
    // nativeOption: createNativeSelectOption(country),
  };
};

const countryOptions = [...IsoToCountryMap.values()].map(createSelectOption);

type PhoneInputProps = PropsOfComponent<typeof Input> & { locationBasedCountryIso?: CountryIso };

const PhoneInputBase = forwardRef<HTMLInputElement, PhoneInputProps & { feedbackType?: FeedbackType }>((props, ref) => {
  const { onChange: onChangeProp, value, locationBasedCountryIso, feedbackType, sx, ...rest } = props;
  const phoneInputRef = useRef<HTMLInputElement>(null);
  const phoneInputBox = useRef<HTMLDivElement>(null);
  const [pendingCaret, setPendingCaret] = useState<PendingCaret | null>(null);
  const { setNumber, setIso, setNumberAndIso, numberWithCode, iso, formattedNumber } = useFormattedPhoneNumber({
    initPhoneWithCode: value as string,
    locationBasedCountryIso,
  });

  const callOnChangeProp = () => {
    // Quick and dirty way to match this component's public API
    // with every other Input component, so we can use the same helpers
    // without worrying about the underlying implementation details
    onChangeProp?.({ target: { value: numberWithCode } } as any);
  };

  const selectedCountryOption = useMemo(() => {
    return countryOptions.find(o => o.country.iso === iso) || countryOptions[0];
  }, [iso]);

  useEffect(callOnChangeProp, [numberWithCode]);

  useLayoutEffect(() => {
    const input = phoneInputRef.current;
    if (!pendingCaret || !input?.matches(':focus')) {
      return;
    }
    const caret = getCaretPosition(input.value, pendingCaret);
    input.setSelectionRange(caret, caret);
  }, [pendingCaret]);

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const inputValue = e.clipboardData?.getData('text');
    if (inputValue === undefined) {
      return;
    }

    e.preventDefault();
    if (inputValue.includes('+')) {
      setNumberAndIso(inputValue);
    } else {
      setNumber(inputValue);
    }
  };

  const handlePhoneNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { value: inputValue, selectionStart } = e.target;
    if (inputValue.includes('+')) {
      setNumberAndIso(inputValue);
      return;
    }
    setNumber(extractDigits(inputValue));
    setPendingCaret({
      digitsBeforeCaret: extractDigits(inputValue.slice(0, selectionStart ?? inputValue.length)).length,
      isForwardDelete: (e.nativeEvent as InputEvent).inputType === 'deleteContentForward',
    });
  };

  return (
    <Flex
      elementDescriptor={descriptors.phoneInputBox}
      direction='row'
      hasError={rest.hasError}
      data-feedback={feedbackType}
      ref={phoneInputBox}
      sx={theme => ({
        ...common.borderVariants(theme, { hasError: rest.hasError }).normal,
        position: 'relative',
        borderRadius: theme.radii.$md,
        zIndex: 1,
        '&:has(:focus-visible),&:focus-within': {
          ...common.borderVariants(theme, { hasError: rest.hasError }).normal['&:focus-visible'],
        },
      })}
    >
      <Select
        elementId='countryCode'
        value={selectedCountryOption.value}
        options={countryOptions}
        portal
        referenceElement={phoneInputBox}
        renderOption={(option, _index, isSelected) => (
          <CountryCodeListItem
            sx={theme => ({
              '&:hover': {
                backgroundColor: theme.colors.$neutralAlpha50,
              },
              '&[data-focused="true"]': {
                backgroundColor: theme.colors.$neutralAlpha50,
              },
            })}
            isSelected={isSelected}
            country={option.country}
          />
        )}
        onChange={option => {
          setIso(option.country.iso);
          phoneInputRef.current?.focus();
        }}
        noResultsMessage='No countries found'
        searchPlaceholder='Search country or code'
        comparator={(term, option) => option.searchTerm.toLowerCase().includes(term.toLowerCase())}
      >
        <SelectButton
          variant='ghost'
          sx={t => ({
            borderWidth: '0',
            borderRadius: t.radii.$md, // needs to be specified as we can't use overflow: hidden on the parent, hides the popover
            borderEndEndRadius: '0',
            borderStartEndRadius: '0',
            paddingInlineEnd: t.space.$2,
            '&:focus-visible': {
              zIndex: 2,
              boxShadow: 'none',
            },
            ':active': {
              zIndex: 2,
            },
          })}
          hoverAsFocus
          isDisabled={rest.isDisabled}
          icon={ChevronUpDown}
          iconSx={t => ({
            color: rest.isDisabled ? t.colors.$neutralAlpha300 : t.colors.$neutralAlpha500,
          })}
        >
          <Text
            colorScheme='body'
            as='span'
            sx={{
              textTransform: 'uppercase',
            }}
          >
            {iso}
          </Text>
        </SelectButton>
        <SelectOptionList
          sx={{ padding: 0 }}
          containerSx={theme => ({
            overflowX: 'clip',
            gap: theme.space.$0x5,
            paddingBlock: theme.space.$1,
            paddingInline: theme.space.$0x5,
            scrollPaddingBlock: theme.space.$1,
          })}
        />
      </Select>

      <Flex
        sx={{
          position: 'relative',
          width: '100%',
        }}
      >
        <Text
          sx={t => ({
            display: 'flex',
            alignItems: 'center',
            pointerEvents: 'none',
            paddingInlineStart: t.space.$0x5,
            opacity: props.isDisabled ? t.opacity.$disabled : 1,
          })}
        >
          +{selectedCountryOption.country.code}
        </Text>
        <Input
          value={formattedNumber}
          variant='unstyled'
          onPaste={handlePaste}
          onChange={handlePhoneNumberChange}
          maxLength={25}
          type='tel'
          sx={[
            t => ({
              boxShadow: 'none',
              height: '100%',
              transitionProperty: t.transitionProperty.$common,
              transitionTimingFunction: t.transitionTiming.$common,
              transitionDuration: t.transitionDuration.$focusRing,
              // This ensures that this input will never have any border or boxShadow styles.
              '&[type=tel]': {
                borderRadius: t.radii.$md,
                borderWidth: 0,
                borderStartStartRadius: 0,
                borderEndStartRadius: 0,
                paddingInlineStart: t.space.$1,
                '&:focus-visible': {
                  borderColor: 'unset',
                  boxShadow: 'unset',
                },
              },
            }),
            sx,
          ]}
          //use our internal ref while forwarding
          //@ts-expect-error
          ref={mergeRefs(phoneInputRef, ref)}
          {...rest}
        />
      </Flex>
    </Flex>
  );
});

type CountryCodeListItemProps = PropsOfComponent<typeof Flex> & {
  isSelected?: boolean;
  country: CountryEntry;
};
const CountryCodeListItem = memo((props: CountryCodeListItemProps) => {
  const { country, isSelected, sx, ...rest } = props;
  return (
    <Flex
      center
      sx={[
        theme => ({
          position: 'relative',
          width: '100%',
          gap: theme.space.$2,
          padding: `${theme.space.$1x5} ${theme.space.$4}`,
          color: theme.colors.$colorForeground,
          borderRadius: theme.radii.$sm,
          '&::after': {
            content: '""',
            position: 'absolute',
            inset: `calc(${theme.space.$0x25} * -1) calc(${theme.space.$1} * -1)`,
          },
        }),
        sx,
      ]}
      {...rest}
    >
      <Icon
        icon={Checkmark}
        sx={{ visibility: isSelected ? 'visible' : 'hidden' }}
      />
      <Text
        as='div'
        sx={{ width: '100%', textAlign: 'start' }}
      >
        {country.name}
      </Text>
      <Text colorScheme='secondary'>+{country.code}</Text>
    </Flex>
  );
});

export const PhoneInput = forwardRef<HTMLInputElement, PhoneInputProps & { feedbackType?: FeedbackType }>(
  (props, ref) => {
    const { __internal_country } = useClerk();

    return (
      <PhoneInputBase
        {...props}
        locationBasedCountryIso={__internal_country as CountryIso}
        ref={ref}
      />
    );
  },
);
