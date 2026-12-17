import { PortalProvider } from '@clerk/mosaic';
import { ActionBar } from '@clerk/mosaic/components/action-bar';
import { Button } from '@clerk/mosaic/components/button';
import { Dialog } from '@clerk/mosaic/components/dialog';
import { Icon } from '@clerk/mosaic/components/icon';
import { Menu } from '@clerk/mosaic/components/menu';
import { Panel } from '@clerk/mosaic/components/panel';
import { Profile } from '@clerk/mosaic/components/profile';
import { Section } from '@clerk/mosaic/components/section';
import { Switch } from '@clerk/mosaic/components/switch';
import { Table } from '@clerk/mosaic/components/table';
import { ChevronDown } from '@clerk/mosaic/icons/glyphs/chevron-down';
import { Trash } from '@clerk/mosaic/icons/glyphs/trash';
import { Users } from '@clerk/mosaic/icons/glyphs/users';
import type { ComponentProps } from 'react';
import { useId, useRef, useState } from 'react';

import type { StoryMeta } from '@/lib/types';

export { default as __source } from './action-bar.stories?raw';

export const meta: StoryMeta = {
  group: 'Components',
  title: 'ActionBar',
  status: 'wip',
  layout: 'wide',
  source: 'packages/mosaic/src/components/action-bar/action-bar.tsx',
};

const members = [
  { id: 'kyle', name: 'Kyle Mac', role: 'Member' },
  { id: 'austin', name: 'Austin Calvelage', role: 'Member' },
  { id: 'colin', name: 'Colin Sidoti', role: 'Admin' },
  { id: 'max', name: 'Max Yinger', role: 'Member' },
  { id: 'preston', name: 'Preston Booth', role: 'Member' },
  { id: 'richard', name: 'Richard Hendricks', role: 'Member' },
  { id: 'monica', name: 'Monica Hall', role: 'Admin' },
  { id: 'jared', name: 'Jared Dunn', role: 'Member' },
  { id: 'dinesh', name: 'Dinesh Chugtai', role: 'Member' },
  { id: 'steve', name: 'Steve Hayes', role: 'Admin' },
  { id: 'gavin', name: 'Gavin Belson', role: 'Admin' },
  { id: 'laurie', name: 'Laurie Bream', role: 'Member' },
  { id: 'erlich', name: 'Erlich Bachman', role: 'Member' },
  { id: 'big-head', name: 'Nelson Bighetti', role: 'Member' },
  { id: 'carla', name: 'Carla Walton', role: 'Member' },
  { id: 'russ', name: 'Russ Hanneman', role: 'Admin' },
  { id: 'peter', name: 'Peter Gregory', role: 'Member' },
  { id: 'ron', name: 'Ron LaFlamme', role: 'Member' },
];

function MembersTable({ rows = 10, portalRoot }: { rows?: number; portalRoot?: HTMLElement | null }) {
  const tableId = useId();
  const tableRef = useRef<HTMLTableElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const [selection, setSelection] = useState<string[]>([]);
  const count = selection.length;
  const clearSelection = () => setSelection([]);

  return (
    <>
      <Table.Root
        ref={tableRef}
        id={tableId}
        aria-label='Members'
        selectionMode='multiple'
        selection={selection}
        onSelectionChange={setSelection}
      >
        <Table.Header>
          <Table.SelectionColumn
            ref={selectAllRef}
            aria-label='Select all members'
          />
          <Table.Column rowHeader>Name</Table.Column>
          <Table.Column>Role</Table.Column>
        </Table.Header>
        <Table.Body
          items={members.slice(0, rows)}
          itemToStringValue={member => member.id}
        >
          {member => (
            <Table.Row>
              <Table.SelectionCell aria-label='Select' />
              <Table.Cell>{member.name}</Table.Cell>
              <Table.Cell>{member.role}</Table.Cell>
            </Table.Row>
          )}
        </Table.Body>
      </Table.Root>
      <ActionBar.Root
        open={count > 0}
        anchor={tableRef}
        portalRoot={portalRoot}
        aria-label='Bulk actions'
        aria-controls={tableId}
        finalFocus={selectAllRef}
        announcement={`${count} selected`}
        openAnnouncement={`${count} selected, bulk actions follow the table`}
      >
        <ActionBar.Count>{count} selected</ActionBar.Count>
        <ActionBar.Separator />
        <Menu.Root placement='top'>
          <Menu.Trigger render={<ActionBar.Action />}>
            Change role
            <Icon glyph={ChevronDown} />
          </Menu.Trigger>
          <Menu.Popup>
            <Menu.Item
              label='Admin'
              onClick={clearSelection}
            >
              <Menu.Label>Admin</Menu.Label>
            </Menu.Item>
            <Menu.Item
              label='Member'
              onClick={clearSelection}
            >
              <Menu.Label>Member</Menu.Label>
            </Menu.Item>
          </Menu.Popup>
        </Menu.Root>
        <ActionBar.Separator />
        <ActionBar.Action
          color='negative'
          shape='square'
          aria-label='Remove selected'
          onClick={clearSelection}
        >
          <Icon glyph={Trash} />
        </ActionBar.Action>
        <ActionBar.Separator />
        <ActionBar.Dismiss onClick={clearSelection} />
      </ActionBar.Root>
    </>
  );
}

export function Default() {
  return (
    <div style={{ height: 420, width: '100%', overflowY: 'auto', padding: 16 }}>
      <MembersTable />
      <p style={{ marginBlock: 32 }}>1–10 of 10</p>
    </div>
  );
}

const preferences = [
  {
    id: 'product',
    label: 'Product updates',
    description: 'News about features and improvements.',
  },
  {
    id: 'security',
    label: 'Security alerts',
    description: 'Sign-ins from new devices and password changes.',
  },
  {
    id: 'marketing',
    label: 'Marketing',
    description: 'Offers and events from us and our partners.',
  },
];

type Preferences = Record<string, boolean>;

const savedPreferences: Preferences = { product: true, security: true, marketing: false };

function PreferenceRow({
  label,
  description,
  checked,
  onCheckedChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean, target: HTMLElement) => void;
}) {
  const labelId = useId();
  return (
    <Section.Row>
      <Section.Item>
        <Section.Content>
          <Section.Label id={labelId}>{label}</Section.Label>
          <Section.Description>{description}</Section.Description>
        </Section.Content>
        <Section.Actions>
          <Switch
            aria-labelledby={labelId}
            checked={checked}
            onChange={event => onCheckedChange(event.target.checked, event.currentTarget)}
          />
        </Section.Actions>
      </Section.Item>
    </Section.Row>
  );
}

function PreferencesSection({ portalRoot }: { portalRoot?: HTMLElement | null }) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const lastChangedRef = useRef<HTMLElement | null>(null);
  const [saved, setSaved] = useState(savedPreferences);
  const [draft, setDraft] = useState(savedPreferences);
  const [saving, setSaving] = useState(false);
  const dirty = preferences.some(({ id }) => draft[id] !== saved[id]);

  const save = () => {
    setSaving(true);
    setTimeout(() => {
      setSaved(draft);
      setSaving(false);
    }, 1500);
  };

  return (
    <>
      <Section.Root ref={sectionRef}>
        <Section.Group>
          <Section.Header>
            <Section.Content>
              <Section.Title>Email preferences</Section.Title>
            </Section.Content>
          </Section.Header>
          <Section.Body>
            {preferences.map(preference => (
              <PreferenceRow
                key={preference.id}
                label={preference.label}
                description={preference.description}
                checked={draft[preference.id] ?? false}
                onCheckedChange={(checked, target) => {
                  lastChangedRef.current = target;
                  setDraft(current => ({ ...current, [preference.id]: checked }));
                }}
              />
            ))}
          </Section.Body>
        </Section.Group>
      </Section.Root>
      <ActionBar.Root
        open={dirty || saving}
        anchor={sectionRef}
        portalRoot={portalRoot}
        finalFocus={lastChangedRef}
        aria-label='Unsaved changes'
        announcement='Unsaved changes'
      >
        <ActionBar.Count>Unsaved changes</ActionBar.Count>
        <ActionBar.Action
          color='primary'
          isPending={saving}
          pendingLabel='Saving'
          onClick={save}
        >
          Save
        </ActionBar.Action>
        <ActionBar.Separator />
        <ActionBar.Dismiss
          aria-label='Discard changes'
          disabled={saving}
          onClick={() => setDraft(saved)}
        />
      </ActionBar.Root>
    </>
  );
}

export function UnsavedChanges() {
  return (
    <div style={{ width: '100%', padding: 16 }}>
      <PreferencesSection />
    </div>
  );
}

function MembersPanel({ portalRoot }: { portalRoot?: HTMLElement | null }) {
  return (
    <Panel.Root>
      <Panel.Body>
        <Panel.Title>Members</Panel.Title>
        <MembersTable
          rows={members.length}
          portalRoot={portalRoot}
        />
        <p>1–18 of 18</p>
        <Panel.Sections>
          <PreferencesSection portalRoot={portalRoot} />
        </Panel.Sections>
      </Panel.Body>
    </Panel.Root>
  );
}

export function InPanel() {
  return (
    <div style={{ height: 560, width: '100%', overflowY: 'auto', padding: 16 }}>
      <MembersPanel />
    </div>
  );
}

function MembersProfile({
  portalRoot,
  ...props
}: Partial<ComponentProps<typeof Profile.Root>> & { portalRoot?: HTMLElement | null }) {
  return (
    <Profile.Root
      value='members'
      {...props}
    >
      <Profile.Title>Organization</Profile.Title>
      <Profile.Nav>
        <Profile.NavItem
          value='members'
          icon={<Icon glyph={Users} />}
        >
          Members
        </Profile.NavItem>
      </Profile.Nav>
      <Profile.Content>
        <Profile.ContentPanel value='members'>
          <MembersPanel portalRoot={portalRoot} />
        </Profile.ContentPanel>
      </Profile.Content>
    </Profile.Root>
  );
}

export function InDialog() {
  const [popup, setPopup] = useState<HTMLDivElement | null>(null);
  return (
    <Dialog.Root>
      <Dialog.Trigger render={<Button />}>Manage organization</Dialog.Trigger>
      <Dialog.Popup
        ref={setPopup}
        variant='profile'
      >
        <MembersProfile portalRoot={popup} />
      </Dialog.Popup>
    </Dialog.Root>
  );
}

export function InDrawer() {
  const [open, setOpen] = useState(false);
  const [overlays, setOverlays] = useState<HTMLDivElement | null>(null);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open navigation</Button>
      {open && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 10, isolation: 'isolate', display: 'flex', padding: 12 }}>
          <div
            role='dialog'
            aria-label='Navigation'
            style={{
              width: 320,
              height: '100%',
              position: 'relative',
              isolation: 'isolate',
              overflow: 'hidden',
              borderRadius: 12,
              background: 'var(--cl-color-surface, white)',
              boxShadow: '0 8px 32px rgb(0 0 0 / 0.2)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              padding: 12,
            }}
          >
            <PortalProvider container={overlays}>
              <Dialog.Root>
                <Dialog.Trigger render={<Button />}>Manage organization</Dialog.Trigger>
                <Dialog.Popup variant='profile'>
                  <MembersProfile />
                </Dialog.Popup>
              </Dialog.Root>
            </PortalProvider>
            <Button onClick={() => setOpen(false)}>Close navigation</Button>
            <div ref={setOverlays} />
          </div>
        </div>
      )}
    </>
  );
}

export function Inline() {
  return <MembersProfile elevation='flush' />;
}
