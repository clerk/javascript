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

export interface CanvasTile {
  slug: string;
  name: string;
  columns: 1 | 2 | 3;
  rows: 1 | 2 | 3;
  demo: ReactNode;
}

const noop = () => {};

const people = [
  { initials: 'AC', name: 'Ada Chen' },
  { initials: 'MR', name: 'Mo Rivera' },
  { initials: 'JK', name: 'June Kim' },
];

export const canvasTiles: CanvasTile[] = [
  {
    slug: 'card',
    name: 'Card',
    columns: 2,
    rows: 3,
    demo: (
      <Card.Root renderBranding={false}>
        <Card.Header>
          <Card.Title>Sign in to Acme</Card.Title>
          <Card.Description>Welcome back. Pick a way to continue.</Card.Description>
        </Card.Header>
        <Card.Content>
          <Field.Root>
            <Field.Label>Email address</Field.Label>
            <Input
              type='email'
              defaultValue='ada@acme.dev'
            />
          </Field.Root>
        </Card.Content>
        <Card.Actions>
          <Button>Continue</Button>
        </Card.Actions>
      </Card.Root>
    ),
  },
  {
    slug: 'button',
    name: 'Button',
    columns: 2,
    rows: 1,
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
  {
    slug: 'badge',
    name: 'Badge',
    columns: 2,
    rows: 1,
    demo: (
      <div className='flex flex-wrap justify-center gap-2'>
        <Badge color='positive'>Active</Badge>
        <Badge color='warning'>Pending</Badge>
        <Badge color='negative'>Expired</Badge>
        <Badge color='neutral'>Draft</Badge>
      </div>
    ),
  },
  {
    slug: 'avatar-group',
    name: 'AvatarGroup',
    columns: 1,
    rows: 1,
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
  {
    slug: 'switch',
    name: 'Switch',
    columns: 2,
    rows: 1,
    demo: (
      <Field.Root orientation='horizontal'>
        <Switch defaultChecked />
        <Field.Content>
          <Field.Label>Email notifications</Field.Label>
        </Field.Content>
      </Field.Root>
    ),
  },
  {
    slug: 'otp',
    name: 'Otp',
    columns: 2,
    rows: 1,
    demo: (
      <Otp
        aria-label='Verification code'
        defaultValue='4821'
        size='sm'
      />
    ),
  },
  {
    slug: 'spinner',
    name: 'Spinner',
    columns: 1,
    rows: 1,
    demo: <Spinner />,
  },
  {
    slug: 'empty-state',
    name: 'EmptyState',
    columns: 2,
    rows: 2,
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
  {
    slug: 'banner',
    name: 'Banner',
    columns: 2,
    rows: 1,
    demo: (
      <Banner.Root color='negative'>
        <Banner.Label>Your payment failed</Banner.Label>
        <Banner.Description>Update your card to keep your plan.</Banner.Description>
      </Banner.Root>
    ),
  },
  {
    slug: 'checkbox',
    name: 'Checkbox',
    columns: 2,
    rows: 1,
    demo: (
      <Field.Root orientation='horizontal'>
        <Checkbox defaultChecked />
        <Field.Content>
          <Field.Label>Accept the terms</Field.Label>
        </Field.Content>
      </Field.Root>
    ),
  },
  {
    slug: 'segmented-control',
    name: 'SegmentedControl',
    columns: 2,
    rows: 1,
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
  {
    slug: 'radio',
    name: 'Radio',
    columns: 2,
    rows: 2,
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
  {
    slug: 'icon',
    name: 'Icon',
    columns: 1,
    rows: 1,
    demo: (
      <div className='grid grid-cols-2 gap-4'>
        <Icon glyph={ShieldCheck} />
        <Icon glyph={SecurityLockSquare} />
        <Icon glyph={Key} />
        <Icon glyph={UserCircle} />
      </div>
    ),
  },
  {
    slug: 'entity',
    name: 'Entity',
    columns: 2,
    rows: 1,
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
  {
    slug: 'password-input',
    name: 'PasswordInput',
    columns: 2,
    rows: 1,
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
  {
    slug: 'data-list',
    name: 'DataList',
    columns: 2,
    rows: 2,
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
  {
    slug: 'stepper',
    name: 'Stepper',
    columns: 2,
    rows: 1,
    demo: (
      <Stepper
        value={2}
        max={3}
      />
    ),
  },
  {
    slug: 'input-group',
    name: 'InputGroup',
    columns: 2,
    rows: 1,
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
  {
    slug: 'pagination',
    name: 'Pagination',
    columns: 3,
    rows: 1,
    demo: (
      <Pagination
        page={3}
        totalItems={120}
        pageSize={10}
        onChange={noop}
      />
    ),
  },
  {
    slug: 'provider-button',
    name: 'ProviderButton',
    columns: 2,
    rows: 1,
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
  {
    slug: 'tabs',
    name: 'Tabs',
    columns: 2,
    rows: 1,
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
  {
    slug: 'copy-button',
    name: 'CopyButton',
    columns: 1,
    rows: 1,
    demo: (
      <CopyButton
        value='user_2x9Kq'
        label='Copy ID'
      />
    ),
  },
  {
    slug: 'skeleton',
    name: 'Skeleton',
    columns: 2,
    rows: 1,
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
  {
    slug: 'tag-input',
    name: 'TagInput',
    columns: 2,
    rows: 1,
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
  {
    slug: 'avatar',
    name: 'Avatar',
    columns: 1,
    rows: 1,
    demo: (
      <Avatar.Root size='lg'>
        <Avatar.Fallback variant='initials'>MR</Avatar.Fallback>
      </Avatar.Root>
    ),
  },
  {
    slug: 'link',
    name: 'Link',
    columns: 1,
    rows: 1,
    demo: <Link render={<span />}>Read the docs</Link>,
  },
];
