import { Avatar } from '@clerk/mosaic/components/avatar';
import { Button } from '@clerk/mosaic/components/button';
import { Checkbox } from '@clerk/mosaic/components/checkbox';
import { Icon } from '@clerk/mosaic/components/icon';
import { Menu } from '@clerk/mosaic/components/menu';
import { Popover } from '@clerk/mosaic/components/popover';
import { Radio } from '@clerk/mosaic/components/radio';
import { Building } from '@clerk/mosaic/icons/glyphs/building';
import { LogOut } from '@clerk/mosaic/icons/glyphs/log-out';
import { Plus } from '@clerk/mosaic/icons/glyphs/plus';
import { UserCircle } from '@clerk/mosaic/icons/glyphs/user-circle';
import { X } from '@clerk/mosaic/icons/glyphs/x';
import { useState } from 'react';

import { useChaosFixture } from '@/components/ChaosProvider';
import { chaosCompany, chaosName } from '@/lib/chaos';
import type { StoryMeta } from '@/lib/types';

// Exposes this file's own source (via the `?raw` webpack rule) so each `<Story>` example
// renders a code footer with its function's source. See `StoryModule.__source`.
export { default as __source } from './menu.component.stories?raw';

export const meta: StoryMeta = {
  group: 'Components',
  status: 'stable',
  title: 'Menu',
  source: 'packages/mosaic/src/components/menu/menu.tsx',
};

export function Default() {
  return (
    <Menu.Root>
      <Menu.Trigger />
      <Menu.Popup>
        <Menu.Item label='Add organization'>
          <Menu.Media>
            <Icon glyph={Plus} />
          </Menu.Media>
          <Menu.Label>Add organization</Menu.Label>
        </Menu.Item>
        <Menu.Item label='Sign out'>
          <Menu.Media>
            <Icon glyph={LogOut} />
          </Menu.Media>
          <Menu.Label>Sign out</Menu.Label>
        </Menu.Item>
        <Menu.Item
          label='Delete user'
          color='negative'
        >
          <Menu.Media>
            <Icon glyph={X} />
          </Menu.Media>
          <Menu.Label>Delete user</Menu.Label>
        </Menu.Item>
      </Menu.Popup>
    </Menu.Root>
  );
}

const accounts = [
  { identifier: 'colin@clerk.dev', initial: 'C' },
  { identifier: 'braden.wiggins@a-very-long-domain.example', initial: 'B' },
];

export function Accounts() {
  const [active, setActive] = useState('colin@clerk.dev');

  return (
    <Menu.Root>
      <Menu.Trigger>Switch account</Menu.Trigger>
      <Menu.Popup>
        <Menu.RadioGroup
          aria-label='Accounts'
          value={active}
          onValueChange={setActive}
        >
          {accounts.map(account => (
            <Menu.RadioItem
              key={account.identifier}
              label={account.identifier}
              value={account.identifier}
              closeOnClick
            >
              <Menu.Media>
                <Avatar.Root
                  shape='circle'
                  size='fit'
                >
                  <Avatar.Fallback>{account.initial}</Avatar.Fallback>
                </Avatar.Root>
              </Menu.Media>
              <Menu.Label>{account.identifier}</Menu.Label>
              <Menu.RadioItemIndicator />
            </Menu.RadioItem>
          ))}
        </Menu.RadioGroup>
      </Menu.Popup>
    </Menu.Root>
  );
}

export function CheckboxItems() {
  const [showArchived, setShowArchived] = useState(false);
  const [showPending, setShowPending] = useState(true);

  return (
    <Menu.Root>
      <Menu.Trigger>View</Menu.Trigger>
      <Menu.Popup>
        <Menu.CheckboxItem
          label='Show archived'
          checked={showArchived}
          onCheckedChange={setShowArchived}
        >
          <Menu.Label>Show archived</Menu.Label>
          <Menu.CheckboxItemIndicator />
        </Menu.CheckboxItem>
        <Menu.CheckboxItem
          label='Show pending'
          checked={showPending}
          onCheckedChange={setShowPending}
        >
          <Menu.Label>Show pending</Menu.Label>
          <Menu.CheckboxItemIndicator />
        </Menu.CheckboxItem>
      </Menu.Popup>
    </Menu.Root>
  );
}

export function CheckboxIndicators() {
  const [columns, setColumns] = useState({ email: true, role: true, joined: false });
  const items = [
    { key: 'email', label: 'Email' },
    { key: 'role', label: 'Role' },
    { key: 'joined', label: 'Joined' },
  ] as const;

  return (
    <Menu.Root>
      <Menu.Trigger>Columns</Menu.Trigger>
      <Menu.Popup>
        {items.map(item => (
          <Menu.CheckboxItem
            key={item.key}
            label={item.label}
            checked={columns[item.key]}
            onCheckedChange={checked => setColumns(current => ({ ...current, [item.key]: checked }))}
          >
            <Menu.CheckboxItemIndicator>
              <Checkbox />
            </Menu.CheckboxItemIndicator>
            <Menu.Label>{item.label}</Menu.Label>
          </Menu.CheckboxItem>
        ))}
      </Menu.Popup>
    </Menu.Root>
  );
}

export function RadioIndicators() {
  const [sort, setSort] = useState('newest');
  const options = [
    { value: 'newest', label: 'Newest first' },
    { value: 'oldest', label: 'Oldest first' },
    { value: 'name', label: 'Name' },
  ];

  return (
    <Menu.Root>
      <Menu.Trigger>Sort by</Menu.Trigger>
      <Menu.Popup>
        <Menu.RadioGroup
          aria-label='Sort by'
          value={sort}
          onValueChange={setSort}
        >
          {options.map(option => (
            <Menu.RadioItem
              key={option.value}
              value={option.value}
              label={option.label}
            >
              <Menu.RadioItemIndicator>
                <Radio.Item />
              </Menu.RadioItemIndicator>
              <Menu.Label>{option.label}</Menu.Label>
            </Menu.RadioItem>
          ))}
        </Menu.RadioGroup>
      </Menu.Popup>
    </Menu.Root>
  );
}

const organizations = [
  'Ashgrove',
  'Bramblewood',
  'Cedar Hollow',
  'Dunmore Flats',
  'Elderbrook',
  'Fernwick',
  'Glasswater',
  'Hallowfield',
  'Ironvale',
  'Juniper Reach',
  'Kestrel Point',
  'Larkspur Mill',
  'Marrowden',
  'Northgate',
  'Oakenshire',
  'Pinecrest',
  'Quarryfield',
  'Redhollow',
  'Stonebridge',
  'Thornbury',
  'Underhill',
  'Vellamere',
  'Westmarch',
  'Yarrowdale',
  'Alderwick',
  'Blackthorn',
  'Coldspring',
  'Dovecote',
  'Eastfen',
  'Foxglove',
  'Greyholt',
  'Harrowgate',
  'Inglewood',
  'Jessamine',
  'Kirkstall',
  'Lindenfell',
  'Mossbank',
  'Nettlefold',
  'Oxbow Landing',
  'Peartree Row',
  'Quillhaven',
  'Ravensmoor',
  'Saltmarsh',
  'Tanglewood',
  'Ullswater',
  'Vinequarter',
  'Wrenfield',
  'Yewbarrow',
  'Amberlyn',
  'Brookhaven',
  'Chalkhill',
  'Dryden Cross',
  'Ellerby',
  'Fallowmere',
  'Gorsecliff',
  'Hazelmoor',
  'Ivybridge',
  'Jackdaw Lane',
  'Kilnwood',
  'Longmeadow',
];

/**
 * More rows than the popup can show. The popup caps at the available height and the rows scroll
 * inside it, so this is the story where the ScrollArea treatment is visible: the fade at whichever
 * edge still has content past it, and the thumb that lifts as the pointer enters.
 */
export function Overflowing() {
  return (
    <Menu.Root>
      <Menu.Trigger>Switch organization</Menu.Trigger>
      <Menu.Popup>
        {organizations.map(organization => (
          <Menu.Item
            key={organization}
            label={organization}
          >
            <Menu.Media>
              <Avatar.Root
                shape='square'
                size='fit'
              >
                <Avatar.Fallback>{organization[0]}</Avatar.Fallback>
              </Avatar.Root>
            </Menu.Media>
            <Menu.Label>{organization}</Menu.Label>
          </Menu.Item>
        ))}
      </Menu.Popup>
    </Menu.Root>
  );
}

export function OpenOnHover() {
  return (
    <Menu.Root openOnHover>
      <Menu.Trigger>Settings</Menu.Trigger>
      <Menu.Popup>
        <Menu.Item label='Manage profile'>
          <Menu.Media>
            <Icon glyph={UserCircle} />
          </Menu.Media>
          <Menu.Label>Manage profile</Menu.Label>
        </Menu.Item>
        <Menu.Item label='Manage organization'>
          <Menu.Media>
            <Icon glyph={Building} />
          </Menu.Media>
          <Menu.Label>Manage organization</Menu.Label>
        </Menu.Item>
      </Menu.Popup>
    </Menu.Root>
  );
}

export function OpenOnHoverInPopover() {
  return (
    <Popover.Root>
      <Popover.Trigger render={props => <Button {...props}>Open popover</Button>} />
      <Popover.Popup aria-label='Account'>
        <Menu.Root
          openOnHover
          placement='right-start'
          sideOffset={{ x: 12, y: 8 }}
          fallbackPlacements={['left-start', 'top-start', 'bottom-start']}
        >
          <Menu.Trigger>Settings</Menu.Trigger>
          <Menu.Popup>
            <Menu.Item label='Manage profile'>
              <Menu.Media>
                <Icon glyph={UserCircle} />
              </Menu.Media>
              <Menu.Label>Manage profile</Menu.Label>
            </Menu.Item>
            <Menu.Item label='Manage organization'>
              <Menu.Media>
                <Icon glyph={Building} />
              </Menu.Media>
              <Menu.Label>Manage organization</Menu.Label>
            </Menu.Item>
          </Menu.Popup>
        </Menu.Root>
      </Popover.Popup>
    </Popover.Root>
  );
}

const members = [
  'Colin Sidoti',
  'Braden Wiggins',
  'José Martínez',
  'Zoë Fischer',
  'Nikos Douvlis',
  'Laura Beatris',
  'Alex Carpenter',
  'Mary Zhong',
];

function useMembers() {
  return useChaosFixture(members, () => Array.from({ length: 60 }, (_, index) => chaosName(index)));
}

export function Filtering() {
  const people = useMembers();
  const [assignee, setAssignee] = useState(people[0]);

  return (
    <Menu.Root
      items={people}
      itemToStringLabel={name => name}
    >
      <Menu.Trigger>Assign to {assignee}</Menu.Trigger>
      <Menu.Popup>
        <Menu.InputGroup>
          <Menu.Input
            aria-label='Filter members'
            placeholder='Search'
          />
          <Menu.Clear aria-label='Clear search' />
        </Menu.InputGroup>
        <Menu.Empty>No members found</Menu.Empty>
        <Menu.List>
          <Menu.RadioGroup
            aria-label='Assignee'
            value={assignee}
            onValueChange={setAssignee}
          >
            <Menu.Collection>
              {(name: string) => (
                <Menu.RadioItem
                  key={name}
                  label={name}
                  value={name}
                  closeOnClick
                >
                  <Menu.Media>
                    <Avatar.Root
                      shape='circle'
                      size='fit'
                    >
                      <Avatar.Fallback>{name[0]}</Avatar.Fallback>
                    </Avatar.Root>
                  </Menu.Media>
                  <Menu.Label>{name}</Menu.Label>
                  <Menu.RadioItemIndicator />
                </Menu.RadioItem>
              )}
            </Menu.Collection>
          </Menu.RadioGroup>
        </Menu.List>
      </Menu.Popup>
    </Menu.Root>
  );
}

const actions = [
  { label: 'Add organization', glyph: Plus },
  { label: 'Manage profile', glyph: UserCircle },
  { label: 'Sign out', glyph: LogOut },
];

export function FilteringActions() {
  return (
    <Menu.Root
      items={actions}
      itemToStringLabel={action => action.label}
    >
      <Menu.Trigger>Actions</Menu.Trigger>
      <Menu.Popup>
        <Menu.InputGroup>
          <Menu.Input
            aria-label='Filter actions'
            placeholder='Search'
          />
          <Menu.Clear aria-label='Clear search' />
        </Menu.InputGroup>
        <Menu.Empty>No actions found</Menu.Empty>
        <Menu.List>
          <Menu.Collection>
            {(action: (typeof actions)[number]) => (
              <Menu.Item
                key={action.label}
                label={action.label}
              >
                <Menu.Media>
                  <Icon glyph={action.glyph} />
                </Menu.Media>
                <Menu.Label>{action.label}</Menu.Label>
              </Menu.Item>
            )}
          </Menu.Collection>
        </Menu.List>
      </Menu.Popup>
    </Menu.Root>
  );
}

const teams = ['Design', 'Engineering', 'Marketing', 'Sales', 'Support'];

function useTeams() {
  return useChaosFixture(teams, () => Array.from({ length: 60 }, (_, index) => chaosCompany(index)));
}

export function FilteringSubmenu() {
  const people = useMembers();
  const [assignee, setAssignee] = useState(people[0]);

  return (
    <Menu.Root>
      <Menu.Trigger>Issue</Menu.Trigger>
      <Menu.Popup>
        <Menu.Item label='Rename'>
          <Menu.Label>Rename</Menu.Label>
        </Menu.Item>
        <Menu.Root
          items={people}
          itemToStringLabel={name => name}
        >
          <Menu.Trigger>Assign to {assignee}</Menu.Trigger>
          <Menu.Popup>
            <Menu.InputGroup>
              <Menu.Input
                aria-label='Filter members'
                placeholder='Search'
              />
              <Menu.Clear aria-label='Clear search' />
            </Menu.InputGroup>
            <Menu.Empty>No members found</Menu.Empty>
            <Menu.List>
              <Menu.RadioGroup
                aria-label='Assignee'
                value={assignee}
                onValueChange={setAssignee}
              >
                <Menu.Collection>
                  {(name: string) => (
                    <Menu.RadioItem
                      key={name}
                      label={name}
                      value={name}
                      closeOnClick
                    >
                      <Menu.Label>{name}</Menu.Label>
                      <Menu.RadioItemIndicator />
                    </Menu.RadioItem>
                  )}
                </Menu.Collection>
              </Menu.RadioGroup>
            </Menu.List>
          </Menu.Popup>
        </Menu.Root>
        <Menu.Item label='Delete'>
          <Menu.Label>Delete</Menu.Label>
        </Menu.Item>
      </Menu.Popup>
    </Menu.Root>
  );
}

export function FilteringOnHover() {
  const teamNames = useTeams();

  return (
    <Menu.Root
      openOnHover
      items={teamNames}
      itemToStringLabel={team => team}
    >
      <Menu.Trigger>Move to team</Menu.Trigger>
      <Menu.Popup>
        <Menu.InputGroup>
          <Menu.Input
            aria-label='Filter teams'
            placeholder='Search'
          />
          <Menu.Clear aria-label='Clear search' />
        </Menu.InputGroup>
        <Menu.Empty>No teams found</Menu.Empty>
        <Menu.List>
          <Menu.Collection>
            {(team: string) => (
              <Menu.Item
                key={team}
                label={team}
              >
                <Menu.Label>{team}</Menu.Label>
              </Menu.Item>
            )}
          </Menu.Collection>
        </Menu.List>
      </Menu.Popup>
    </Menu.Root>
  );
}
