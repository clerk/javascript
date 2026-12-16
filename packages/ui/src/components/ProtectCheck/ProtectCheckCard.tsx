import { Card } from '@/ui/elements/Card';
import { Header } from '@/ui/elements/Header';

import {
  Box,
  Button,
  Col,
  descriptors,
  Flex,
  Flow,
  localizationKeys,
  Spinner,
  Text,
  useLocalizations,
} from '../../customizables';
import { useSpinDelay } from '../../hooks';
import type { ProtectCheckRunnerState } from '../../hooks/useProtectCheckRunner';

const localizationKeysByFlow = {
  signIn: {
    title: localizationKeys('signIn.protectCheck.title'),
    subtitle: localizationKeys('signIn.protectCheck.subtitle'),
    loading: localizationKeys('signIn.protectCheck.loading'),
    retryButton: localizationKeys('signIn.protectCheck.retryButton'),
    restartButton: localizationKeys('signIn.protectCheck.restartButton'),
    referenceLabel: localizationKeys('signIn.protectCheck.referenceLabel'),
  },
  signUp: {
    title: localizationKeys('signUp.protectCheck.title'),
    subtitle: localizationKeys('signUp.protectCheck.subtitle'),
    loading: localizationKeys('signUp.protectCheck.loading'),
    retryButton: localizationKeys('signUp.protectCheck.retryButton'),
    restartButton: localizationKeys('signUp.protectCheck.restartButton'),
    referenceLabel: localizationKeys('signUp.protectCheck.referenceLabel'),
  },
};

type ProtectCheckCardProps = {
  flow: 'signIn' | 'signUp';
  runner: ProtectCheckRunnerState;
};

export const ProtectCheckCard = ({ flow, runner }: ProtectCheckCardProps) => {
  const { containerRef, isRunning, isWidgetVisible, error, errorCode, referenceId, willRestart, retry } = runner;
  // What the user quotes to support: the attempt id identifies the attempt, the code the failure.
  const reference = [referenceId, errorCode].filter(Boolean).join(' · ');
  const { t } = useLocalizations();
  const keys = localizationKeysByFlow[flow];

  // Debounce the spinner's entrance so a near-instant check (or a script that signals its
  // widget immediately) never flashes it — the card header alone carries the first ~300ms.
  // The error and widget-visibility gates stay OUTSIDE the delay hook below: its minimum
  // visible duration must never outrank the handshake's "spinner is gone when the promise
  // resolves" guarantee, nor keep a spinner next to the retry button.
  const showSpinner = useSpinDelay(isRunning, { delay: 300 });

  return (
    <Flow.Part part='protectCheck'>
      <Card.Root>
        <Card.Content>
          <Header.Root showLogo>
            <Header.Title localizationKey={keys.title} />
            <Header.Subtitle localizationKey={keys.subtitle} />
          </Header.Root>
          <Card.Alert>{error}</Card.Alert>
          <Col
            elementDescriptor={descriptors.main}
            gap={6}
          >
            <Box
              ref={containerRef}
              id='clerk-protect-check'
              aria-busy={isRunning}
              // Out of flow while empty so the collapsed container adds no reserved height or flex-gap
              // gutter above the spinner (same idiom as CaptchaElement's `gapless` mode).
              style={{ display: 'block', alignSelf: 'center', position: isWidgetVisible ? 'static' : 'absolute' }}
            />
            {showSpinner && !error && !isWidgetVisible ? (
              <Flex center>
                <Spinner
                  size='lg'
                  colorScheme='primary'
                  elementDescriptor={descriptors.spinner}
                  aria-label={t(keys.loading)}
                />
              </Flex>
            ) : null}
            {error ? (
              <Button
                onClick={retry}
                localizationKey={willRestart ? keys.restartButton : keys.retryButton}
              />
            ) : null}
            {error && reference ? (
              <Col
                elementDescriptor={descriptors.protectCheckReferenceBox}
                gap={1}
                sx={{ alignItems: 'center' }}
              >
                <Text
                  elementDescriptor={descriptors.protectCheckReferenceLabel}
                  variant='caption'
                  colorScheme='secondary'
                  localizationKey={keys.referenceLabel}
                />
                <Text
                  elementDescriptor={descriptors.protectCheckReference}
                  variant='caption'
                  colorScheme='secondary'
                  sx={theme => ({
                    fontFamily: theme.fonts.$buttons,
                    userSelect: 'all',
                    wordBreak: 'break-all',
                    textAlign: 'center',
                  })}
                >
                  {reference}
                </Text>
              </Col>
            ) : null}
          </Col>
        </Card.Content>
        <Card.Footer />
      </Card.Root>
    </Flow.Part>
  );
};
