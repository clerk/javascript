import { Avatar } from '@clerk/mosaic/components/avatar';
import { Button } from '@clerk/mosaic/components/button';
import type { CardProps } from '@clerk/mosaic/components/card';
import { Card } from '@clerk/mosaic/components/card';
import { Dialog } from '@clerk/mosaic/components/dialog';
import { Field } from '@clerk/mosaic/components/field';
import type { FlowDirection } from '@clerk/mosaic/components/flow';
import { Flow } from '@clerk/mosaic/components/flow';
import { Input } from '@clerk/mosaic/components/input';
import { Link } from '@clerk/mosaic/components/link';
import { Otp } from '@clerk/mosaic/components/otp';
import { PhoneInput } from '@clerk/mosaic/components/phone-input';
import { ProviderButton, ProviderButtonGroup } from '@clerk/mosaic/components/provider-button';
import { Select } from '@clerk/mosaic/components/select';
import { Separator } from '@clerk/mosaic/components/separator';
import { TagInput } from '@clerk/mosaic/components/tag-input';
import { Text } from '@clerk/mosaic/components/text';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';
import { useState } from 'react';

import type { StoryMeta } from '@/lib/types';

// Exposes this file's own source (via the `?raw` webpack rule) so each `<Story>` example
// renders a code footer with its function's source. See `StoryModule.__source`.
export { default as __source } from './card.component.stories?raw';

const PROVIDERS = [
  { name: 'Google', iconUrl: 'https://img.clerk.com/static/google.svg' },
  { name: 'GitHub', iconUrl: 'https://img.clerk.com/static/github.svg' },
];

const styles = stylex.create({
  labelRow: {
    alignItems: 'baseline',
    columnGap: 8,
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
});

const CLERK_LOGO_SRC = 'https://avatars.githubusercontent.com/u/49538330?v=4';

export const meta: StoryMeta = {
  group: 'Components',
  status: 'stable',
  title: 'Card',
  source: 'packages/mosaic/src/components/card/card.tsx',
  styles: {
    _variants: {
      elevation: { card: {}, flush: {}, overlay: {} },
      density: { default: {}, relaxed: {} },
      align: { start: {}, center: {} },
      renderBranding: { true: {}, false: {} },
      size: { md: {}, lg: {} },
    },
    _defaultVariants: {
      elevation: 'card',
      density: 'default',
      align: 'start',
      renderBranding: true,
      size: 'md',
    },
  },
};

function knobsAsProps(props: Record<string, unknown>) {
  return props as unknown as CardProps;
}

export function Default(props: Record<string, unknown>) {
  const cardProps = knobsAsProps(props);
  const [identifier, setIdentifier] = useState<'email' | 'phone'>('email');
  return (
    <Card.Root {...cardProps}>
      {cardProps.density === 'relaxed' ? (
        <Card.Media>
          <Avatar.Root size='lg'>
            <Avatar.Image
              src={CLERK_LOGO_SRC}
              alt='Clerk'
            />
            <Avatar.Fallback />
          </Avatar.Root>
        </Card.Media>
      ) : null}
      <Card.Header>
        <Card.Title>Sign in to Clerk</Card.Title>
        <Card.Description>Welcome back! Please sign in to continue</Card.Description>
      </Card.Header>
      <Card.Content>
        <ProviderButtonGroup>
          {PROVIDERS.map(provider => (
            <ProviderButton
              key={provider.name}
              icon={
                <img
                  src={provider.iconUrl}
                  alt=''
                  width={16}
                  height={16}
                />
              }
              longLabel={`Continue with ${provider.name}`}
              shortLabel={provider.name}
            />
          ))}
        </ProviderButtonGroup>
        <Separator>or</Separator>
        <Field.Root>
          <Field.Header>
            <Field.Label>{identifier === 'email' ? 'Email address' : 'Phone number'}</Field.Label>
            <Button
              type='button'
              size='sm'
              variant='link'
              onClick={() => setIdentifier(identifier === 'email' ? 'phone' : 'email')}
            >
              {identifier === 'email' ? 'Use phone' : 'Use email'}
            </Button>
          </Field.Header>
          {identifier === 'email' ? (
            <Input
              type='email'
              placeholder='Enter your email address'
            />
          ) : (
            <PhoneInput
              countryTriggerLabel='Country, {country}'
              countryPopupLabel='Choose a country'
              countrySearchLabel='Search countries'
              name='phoneNumber'
            />
          )}
        </Field.Root>
        <Field.Root>
          <Field.Label>Password</Field.Label>
          <Input type='password' />
        </Field.Root>
      </Card.Content>
      <Card.Actions>
        <Button>Continue</Button>
      </Card.Actions>
      <Card.Footer>
        <Text color='foreground-secondary'>
          Don’t have an account? <Link href='#'>Sign up</Link>
        </Text>
      </Card.Footer>
    </Card.Root>
  );
}

export function WithMedia() {
  return (
    <Card.Root align='center'>
      <Card.Media>
        <Avatar.Root size='lg'>
          <Avatar.Image
            src={CLERK_LOGO_SRC}
            alt='Clerk'
          />
          <Avatar.Fallback />
        </Avatar.Root>
      </Card.Media>
      <Card.Header>
        <Card.Title>Access restricted</Card.Title>
        <Card.Description>
          Sign ups are currently disabled. If you believe you should have access, please contact support.
        </Card.Description>
      </Card.Header>
      <Card.Actions>
        <Button>Email support</Button>
      </Card.Actions>
      <Card.Footer>
        <Text color='foreground-secondary'>
          Already have an account? <Link href='#'>Sign in</Link>
        </Text>
      </Card.Footer>
    </Card.Root>
  );
}

export function WithBanner() {
  const [error, setError] = useState<string | undefined>();
  return (
    <Card.Root>
      <Card.Header>
        <Card.Title>Change password</Card.Title>
      </Card.Header>
      <Card.Banner
        role='alert'
        color='negative'
      >
        {error}
      </Card.Banner>
      <Card.Content>
        <Field.Root>
          <Field.Label>Current password</Field.Label>
          <Input type='password' />
        </Field.Root>
        <Field.Root>
          <Field.Label>New password</Field.Label>
          <Input type='password' />
        </Field.Root>
        <Field.Root>
          <Field.Label>Confirm password</Field.Label>
          <Input type='password' />
        </Field.Root>
      </Card.Content>
      <Card.Actions>
        <Button
          variant='outline'
          color='neutral'
          onClick={() => setError(undefined)}
        >
          Cancel
        </Button>
        <Button onClick={() => setError('Your current password is incorrect.')}>Save changes</Button>
      </Card.Actions>
    </Card.Root>
  );
}

export function HeaderAndActions() {
  return (
    <Card.Root>
      <Card.Header>
        <Card.Title>Remove email address?</Card.Title>
        <Card.Description>
          sam@example.com will be removed from your account. You won’t be able to use it to sign in.
        </Card.Description>
      </Card.Header>
      <Card.Actions>
        <Button
          variant='outline'
          color='neutral'
        >
          Cancel
        </Button>
        <Button color='negative'>Remove</Button>
      </Card.Actions>
    </Card.Root>
  );
}

export function WithFooter() {
  return (
    <Card.Root>
      <Card.Header>
        <Card.Title>Sign in to Clerk</Card.Title>
        <Card.Description>Welcome back! Please sign in to continue</Card.Description>
      </Card.Header>
      <Card.Content>
        <Field.Root>
          <Field.Label>Email address</Field.Label>
          <Input
            type='email'
            placeholder='Enter your email address'
          />
        </Field.Root>
      </Card.Content>
      <Card.Actions>
        <Button>Continue</Button>
      </Card.Actions>
      <Card.Footer>
        <Text color='foreground-secondary'>
          Don’t have an account? <Link href='#'>Sign up</Link>
        </Text>
      </Card.Footer>
    </Card.Root>
  );
}

function ResendDescription() {
  return (
    <Field.Description align='center'>
      Didn’t receive a code?{' '}
      <Button
        type='button'
        size='sm'
        color='neutral'
        variant='link'
      >
        Resend
      </Button>
    </Field.Description>
  );
}

export function ActionsColumn() {
  return (
    <Card.Root align='center'>
      <Card.Media>
        <Avatar.Root size='lg'>
          <Avatar.Image
            src={CLERK_LOGO_SRC}
            alt='Clerk'
          />
          <Avatar.Fallback />
        </Avatar.Root>
      </Card.Media>
      <Card.Header>
        <Card.Title>Check your email</Card.Title>
        <Card.Description>Enter the verification code sent to sam@example.com</Card.Description>
      </Card.Header>
      <Card.Content>
        <Field.Root>
          <Field.Label visuallyHidden>Verification code</Field.Label>
          <Otp name='code' />
          <ResendDescription />
        </Field.Root>
      </Card.Content>
      <Card.Actions layout='column'>
        <Button>Continue</Button>
        <Button
          variant='ghost'
          color='neutral'
        >
          Use another method
        </Button>
      </Card.Actions>
    </Card.Root>
  );
}

export function ActionsRow() {
  return (
    <Card.Root>
      <Card.Header>
        <Card.Title>Leave organization</Card.Title>
        <Card.Description>
          Are you sure you want to leave this organization? You will lose access to this organization and its
          applications.
        </Card.Description>
      </Card.Header>
      <Card.Content>
        <Field.Root>
          <Field.Label>Type “Acme Inc” below to continue</Field.Label>
          <Input
            data-1p-ignore
            placeholder='Acme Inc'
          />
        </Field.Root>
      </Card.Content>
      <Card.Actions>
        <Button
          variant='outline'
          color='neutral'
        >
          Cancel
        </Button>
        <Button color='negative'>Leave organization</Button>
      </Card.Actions>
    </Card.Root>
  );
}

const ROLES = [
  { value: 'member', label: 'Member' },
  { value: 'admin', label: 'Admin' },
];

export function ActionsRowEnd() {
  return (
    <Card.Root
      size='lg'
      renderBranding={false}
    >
      <Card.Header>
        <Card.Title>Invite members</Card.Title>
      </Card.Header>
      <Card.Content>
        <Field.Root required>
          <div {...stylex.props(styles.labelRow)}>
            <Field.Label>Email</Field.Label>
            <Field.Description>
              Enter or paste one or more email addresses, separated by spaces or commas.
            </Field.Description>
          </div>
          <TagInput
            name='emailAddresses'
            delimiters={[',', ' ']}
            defaultValue={['sam@example.com']}
          />
        </Field.Root>
        <Field.Root required>
          <Field.Label>Role</Field.Label>
          <Select.Root
            items={ROLES}
            defaultValue='member'
          >
            <Select.Trigger placeholder='Select a role' />
            <Select.Popup />
          </Select.Root>
        </Field.Root>
      </Card.Content>
      <Card.Actions>
        <Button
          variant='outline'
          color='neutral'
        >
          Cancel
        </Button>
        <Button>Send invites</Button>
      </Card.Actions>
    </Card.Root>
  );
}

export function WithFlow() {
  const [step, setStep] = useState('email');
  const [direction, setDirection] = useState<FlowDirection>(1);

  const navigate = (nextStep: string, nextDirection: FlowDirection) => {
    setDirection(nextDirection);
    setStep(nextStep);
  };

  return (
    <Card.Root align='center'>
      <Card.Media>
        <Avatar.Root size='lg'>
          <Avatar.Image
            src={CLERK_LOGO_SRC}
            alt='Clerk'
          />
          <Avatar.Fallback />
        </Avatar.Root>
      </Card.Media>
      <Flow.Root
        value={step}
        direction={direction}
        state={null}
      >
        {() => (
          <>
            <Flow.Step ids={['email']}>
              <Card.Header>
                <Card.Title>Sign in to Clerk</Card.Title>
                <Card.Description>Welcome back! Please sign in to continue</Card.Description>
              </Card.Header>
              <Card.Content>
                <Field.Root>
                  <Field.Label>Email address</Field.Label>
                  <Input
                    type='email'
                    defaultValue='sam@example.com'
                  />
                </Field.Root>
              </Card.Content>
              <Card.Actions layout='column'>
                <Button onClick={() => navigate('code', 1)}>Continue</Button>
              </Card.Actions>
              <Card.Footer>
                <Text color='foreground-secondary'>
                  Don’t have an account? <Link href='#'>Sign up</Link>
                </Text>
              </Card.Footer>
            </Flow.Step>
            <Flow.Step ids={['code']}>
              <Card.Header>
                <Card.Title>Check your email</Card.Title>
                <Card.Description>Enter the verification code sent to sam@example.com</Card.Description>
              </Card.Header>
              <Card.Content>
                <Field.Root>
                  <Field.Label visuallyHidden>Verification code</Field.Label>
                  <Otp name='code' />
                  <ResendDescription />
                </Field.Root>
              </Card.Content>
              <Card.Actions layout='column'>
                <Button>Continue</Button>
                <Button
                  variant='ghost'
                  color='neutral'
                  onClick={() => navigate('email', -1)}
                >
                  Use another method
                </Button>
              </Card.Actions>
            </Flow.Step>
          </>
        )}
      </Flow.Root>
    </Card.Root>
  );
}

function InDialog({
  label,
  showCloseButton,
  children,
}: {
  label: string;
  showCloseButton?: boolean;
  children: ReactNode;
}) {
  return (
    <Dialog.Root showCloseButton={showCloseButton}>
      <Dialog.Trigger render={props => <Button {...props}>{label}</Button>} />
      <Dialog.Popup>{children}</Dialog.Popup>
    </Dialog.Root>
  );
}

export function DialogLongTitle() {
  return (
    <InDialog label='Open card'>
      <Card.Root>
        <Card.Header>
          <Card.Title>Remove this connected account and every session that was created with it</Card.Title>
          <Card.Description>The title wraps before it reaches the close button.</Card.Description>
        </Card.Header>
        <Card.Actions>
          <Button color='negative'>Remove</Button>
        </Card.Actions>
      </Card.Root>
    </InDialog>
  );
}

export function DialogCentered() {
  return (
    <InDialog label='Open card'>
      <Card.Root align='center'>
        <Card.Header>
          <Card.Title>Verify your email address to keep using your account</Card.Title>
          <Card.Description>A centered header stays centered beside the close button.</Card.Description>
        </Card.Header>
        <Card.Actions>
          <Button>Continue</Button>
        </Card.Actions>
      </Card.Root>
    </InDialog>
  );
}

export function DialogRelaxed() {
  return (
    <InDialog label='Open card'>
      <Card.Root density='relaxed'>
        <Card.Header>
          <Card.Title>Sign in to Acme</Card.Title>
          <Card.Description>Welcome back! Please sign in to continue</Card.Description>
        </Card.Header>
        <Card.Content>
          <Input
            aria-label='Email address'
            placeholder='you@example.com'
          />
        </Card.Content>
        <Card.Actions layout='column'>
          <Button>Continue</Button>
        </Card.Actions>
      </Card.Root>
    </InDialog>
  );
}

export function DialogWithMedia() {
  return (
    <InDialog label='Open card'>
      <Card.Root density='relaxed'>
        <Card.Media>
          <Avatar.Root size='lg'>
            <Avatar.Image
              src={CLERK_LOGO_SRC}
              alt='Clerk'
            />
            <Avatar.Fallback />
          </Avatar.Root>
        </Card.Media>
        <Card.Header>
          <Card.Title>Sign in to Acme</Card.Title>
          <Card.Description>Welcome back! Please sign in to continue</Card.Description>
        </Card.Header>
        <Card.Content>
          <Input
            aria-label='Email address'
            placeholder='you@example.com'
          />
        </Card.Content>
        <Card.Actions layout='column'>
          <Button>Continue</Button>
        </Card.Actions>
      </Card.Root>
    </InDialog>
  );
}

export function DialogWithoutCloseButton() {
  return (
    <InDialog
      label='Open card'
      showCloseButton={false}
    >
      <Card.Root>
        <Card.Header>
          <Card.Title>Choose a plan</Card.Title>
          <Card.Description>The dialog hides its close button, so the card offers its own way out.</Card.Description>
        </Card.Header>
        <Card.Actions>
          <Dialog.Close render={props => <Button {...props}>Done</Button>} />
        </Card.Actions>
      </Card.Root>
    </InDialog>
  );
}

export function DialogNested() {
  return (
    <InDialog label='Open card'>
      <Card.Root>
        <Card.Header>
          <Card.Title>Outer card</Card.Title>
          <Card.Description>The card inside does not add a second close button.</Card.Description>
        </Card.Header>
        <Card.Content>
          <Card.Root>
            <Card.Header>
              <Card.Title>Inner card</Card.Title>
            </Card.Header>
          </Card.Root>
        </Card.Content>
      </Card.Root>
    </InDialog>
  );
}
