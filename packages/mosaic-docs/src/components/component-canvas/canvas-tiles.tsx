'use client';

import { Avatar } from '@clerk/mosaic/components/avatar';
import { AvatarGroup } from '@clerk/mosaic/components/avatar-group';
import { Badge } from '@clerk/mosaic/components/badge';
import { Banner } from '@clerk/mosaic/components/banner';
import { Button } from '@clerk/mosaic/components/button';
import { Card } from '@clerk/mosaic/components/card';
import { Checkbox } from '@clerk/mosaic/components/checkbox';
import { CopyButton } from '@clerk/mosaic/components/copy-button';
import { DataList } from '@clerk/mosaic/components/data-list';
import { EmptyState } from '@clerk/mosaic/components/empty-state';
import { Entity } from '@clerk/mosaic/components/entity';
import { Field } from '@clerk/mosaic/components/field';
import { Icon } from '@clerk/mosaic/components/icon';
import { Input } from '@clerk/mosaic/components/input';
import { InputGroup } from '@clerk/mosaic/components/input-group';
import { Link } from '@clerk/mosaic/components/link';
import { Otp } from '@clerk/mosaic/components/otp';
import { Pagination } from '@clerk/mosaic/components/pagination';
import { PasswordInput } from '@clerk/mosaic/components/password-input';
import { ProviderButton, ProviderButtonGroup } from '@clerk/mosaic/components/provider-button';
import { Radio } from '@clerk/mosaic/components/radio';
import { SegmentedControl } from '@clerk/mosaic/components/segmented-control';
import { Skeleton } from '@clerk/mosaic/components/skeleton';
import { Spinner } from '@clerk/mosaic/components/spinner';
import { Stepper } from '@clerk/mosaic/components/stepper';
import { Switch } from '@clerk/mosaic/components/switch';
import { Tabs } from '@clerk/mosaic/components/tabs';
import { TagInput } from '@clerk/mosaic/components/tag-input';
import { Building } from '@clerk/mosaic/icons/glyphs/building';
import { Key } from '@clerk/mosaic/icons/glyphs/key';
import { SecurityLockSquare } from '@clerk/mosaic/icons/glyphs/security-lock-square';
import { ShieldCheck } from '@clerk/mosaic/icons/glyphs/shield-check';
import { UserCircle } from '@clerk/mosaic/icons/glyphs/user-circle';
import type { ReactNode } from 'react';

import type { CanvasSlug } from './canvas-layout';

export interface CanvasTile {
  name: string;
  demo: ReactNode;
}

const noop = () => {};

const people = [
  { initials: 'AC', name: 'Ada Chen' },
  { initials: 'MR', name: 'Mo Rivera' },
  { initials: 'JK', name: 'June Kim' },
];

export const canvasTiles: Record<CanvasSlug, CanvasTile> = {
  card: {
    name: 'Card',
    demo: (
      <Card.Root renderBranding={false}>
        <Card.Header>
          <Card.Title>Sign in to Acme</Card.Title>
          <Card.Description>Welcome back. Pick a way to continue.</Card.Description>
        </Card.Header>
        <Card.Content>
          <div className='flex flex-col gap-4'>
            <Field.Root>
              <Field.Label>Email address</Field.Label>
              <Input
                type='email'
                defaultValue='ada@acme.dev'
              />
            </Field.Root>
            <Field.Root>
              <Field.Label>Password</Field.Label>
              <PasswordInput
                defaultValue='correct-horse'
                showPasswordLabel='Show password'
                hidePasswordLabel='Hide password'
              />
            </Field.Root>
            <Field.Root orientation='horizontal'>
              <Checkbox defaultChecked />
              <Field.Content>
                <Field.Label>Remember me</Field.Label>
              </Field.Content>
            </Field.Root>
          </div>
        </Card.Content>
        <Card.Actions>
          <Button>Continue</Button>
        </Card.Actions>
      </Card.Root>
    ),
  },
  button: {
    name: 'Button',
    demo: (
      <div className='flex gap-2'>
        <Button>Save changes</Button>
        <Button
          variant='outline'
          color='neutral'
        >
          Cancel
        </Button>
      </div>
    ),
  },
  badge: {
    name: 'Badge',
    demo: (
      <div className='flex flex-wrap justify-center gap-2'>
        <Badge color='positive'>Active</Badge>
        <Badge color='warning'>Pending</Badge>
        <Badge color='negative'>Expired</Badge>
        <Badge color='neutral'>Draft</Badge>
      </div>
    ),
  },
  'avatar-group': {
    name: 'AvatarGroup',
    demo: (
      <AvatarGroup.Root
        aria-label='Members'
        size='md'
      >
        {people.map(person => (
          <Avatar.Root key={person.initials}>
            <Avatar.Fallback variant='initials'>{person.initials}</Avatar.Fallback>
          </Avatar.Root>
        ))}
        <AvatarGroup.Overflow count={9} />
      </AvatarGroup.Root>
    ),
  },
  switch: {
    name: 'Switch',
    demo: (
      <Field.Root orientation='horizontal'>
        <Switch defaultChecked />
        <Field.Content>
          <Field.Label>Email notifications</Field.Label>
        </Field.Content>
      </Field.Root>
    ),
  },
  otp: {
    name: 'Otp',
    demo: (
      <Otp
        aria-label='Verification code'
        defaultValue='4821'
        size='sm'
      />
    ),
  },
  spinner: {
    name: 'Spinner',
    demo: <Spinner />,
  },
  'empty-state': {
    name: 'EmptyState',
    demo: (
      <EmptyState.Root>
        <EmptyState.Icon glyph={Key} />
        <EmptyState.Label>No API keys</EmptyState.Label>
        <EmptyState.Description>Create a key to call the API.</EmptyState.Description>
        <EmptyState.Actions>
          <Button>Create key</Button>
        </EmptyState.Actions>
      </EmptyState.Root>
    ),
  },
  banner: {
    name: 'Banner',
    demo: (
      <Banner.Root color='negative'>
        <Banner.Label>Your payment failed</Banner.Label>
        <Banner.Description>Update your card to keep your plan.</Banner.Description>
      </Banner.Root>
    ),
  },
  checkbox: {
    name: 'Checkbox',
    demo: (
      <Field.Root orientation='horizontal'>
        <Checkbox defaultChecked />
        <Field.Content>
          <Field.Label>Accept the terms</Field.Label>
        </Field.Content>
      </Field.Root>
    ),
  },
  'segmented-control': {
    name: 'SegmentedControl',
    demo: (
      <SegmentedControl.Root
        aria-label='Billing period'
        defaultValue='annual'
      >
        <SegmentedControl.Item value='month'>Monthly</SegmentedControl.Item>
        <SegmentedControl.Item value='annual'>Yearly</SegmentedControl.Item>
      </SegmentedControl.Root>
    ),
  },
  radio: {
    name: 'Radio',
    demo: (
      <Radio.Group
        name='provider'
        defaultValue='okta'
      >
        <Radio.Card value='okta'>
          <Radio.Content>
            <Radio.Label>Okta Workforce</Radio.Label>
            <Radio.Description>SAML single sign-on</Radio.Description>
          </Radio.Content>
        </Radio.Card>
        <Radio.Card value='entra'>
          <Radio.Content>
            <Radio.Label>Microsoft Entra ID</Radio.Label>
            <Radio.Description>OIDC single sign-on</Radio.Description>
          </Radio.Content>
        </Radio.Card>
      </Radio.Group>
    ),
  },
  icon: {
    name: 'Icon',
    demo: (
      <div className='grid grid-cols-2 gap-4'>
        <Icon glyph={ShieldCheck} />
        <Icon glyph={SecurityLockSquare} />
        <Icon glyph={Key} />
        <Icon glyph={UserCircle} />
      </div>
    ),
  },
  entity: {
    name: 'Entity',
    demo: (
      <Entity.Root>
        <Entity.Media>
          <Avatar.Root size='fit'>
            <Avatar.Fallback variant='initials'>AC</Avatar.Fallback>
          </Avatar.Root>
        </Entity.Media>
        <Entity.Content>
          <Entity.Label>Ada Chen</Entity.Label>
          <Entity.Description>ada@acme.dev</Entity.Description>
        </Entity.Content>
      </Entity.Root>
    ),
  },
  'password-input': {
    name: 'PasswordInput',
    demo: (
      <div className='w-full'>
        <Field.Root>
          <Field.Label>Password</Field.Label>
          <PasswordInput
            defaultValue='correct-horse'
            showPasswordLabel='Show password'
            hidePasswordLabel='Hide password'
          />
        </Field.Root>
      </div>
    ),
  },
  'data-list': {
    name: 'DataList',
    demo: (
      <DataList.Root divided>
        <DataList.Item>
          <DataList.Label>Browser</DataList.Label>
          <DataList.Value>Safari 18</DataList.Value>
        </DataList.Item>
        <DataList.Item>
          <DataList.Label>IP address</DataList.Label>
          <DataList.Value>203.0.113.42</DataList.Value>
        </DataList.Item>
        <DataList.Item>
          <DataList.Label>Location</DataList.Label>
          <DataList.Value>Lisbon, PT</DataList.Value>
        </DataList.Item>
      </DataList.Root>
    ),
  },
  stepper: {
    name: 'Stepper',
    demo: (
      <Stepper
        value={2}
        max={3}
      />
    ),
  },
  'input-group': {
    name: 'InputGroup',
    demo: (
      <div className='w-full'>
        <InputGroup.Root>
          <InputGroup.Start>
            <Icon glyph={Building} />
          </InputGroup.Start>
          <InputGroup.Input
            aria-label='Organization'
            defaultValue='acme-inc'
          />
        </InputGroup.Root>
      </div>
    ),
  },
  pagination: {
    name: 'Pagination',
    demo: (
      <Pagination
        page={3}
        totalItems={120}
        pageSize={10}
        onChange={noop}
      />
    ),
  },
  'provider-button': {
    name: 'ProviderButton',
    demo: (
      <ProviderButtonGroup>
        <ProviderButton
          icon={<Icon glyph={Key} />}
          longLabel='Continue with a passkey'
          shortLabel='Passkey'
        />
        <ProviderButton
          icon={<Icon glyph={Building} />}
          longLabel='Continue with SSO'
          shortLabel='SSO'
        />
      </ProviderButtonGroup>
    ),
  },
  tabs: {
    name: 'Tabs',
    demo: (
      <Tabs.Root defaultValue='members'>
        <Tabs.List>
          <Tabs.Tab value='members'>Members</Tabs.Tab>
          <Tabs.Tab value='invitations'>Invitations</Tabs.Tab>
          <Tabs.Tab value='requests'>Requests</Tabs.Tab>
        </Tabs.List>
      </Tabs.Root>
    ),
  },
  'copy-button': {
    name: 'CopyButton',
    demo: (
      <CopyButton
        value='user_2x9Kq'
        label='Copy ID'
      />
    ),
  },
  skeleton: {
    name: 'Skeleton',
    demo: (
      <div className='flex w-full items-center gap-3'>
        <Skeleton
          shape='pill'
          width={40}
          height={40}
        />
        <div className='flex flex-1 flex-col gap-1.5 text-sm'>
          <Skeleton>Ada Chen, Engineering</Skeleton>
          <Skeleton>ada@acme.dev</Skeleton>
        </div>
      </div>
    ),
  },
  'tag-input': {
    name: 'TagInput',
    demo: (
      <div className='w-full'>
        <Field.Root>
          <Field.Label>Invite by email</Field.Label>
          <TagInput
            aria-label='Invite by email'
            defaultValue={['ada@acme.dev', 'mo@acme.dev']}
          />
        </Field.Root>
      </div>
    ),
  },
  avatar: {
    name: 'Avatar',
    demo: (
      <Avatar.Root size='lg'>
        <Avatar.Fallback variant='initials'>MR</Avatar.Fallback>
      </Avatar.Root>
    ),
  },
  link: {
    name: 'Link',
    demo: <Link render={<span />}>Read the docs</Link>,
  },
};
