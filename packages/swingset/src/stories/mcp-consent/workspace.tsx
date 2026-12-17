import { Avatar } from '@clerk/mosaic/components/avatar';
import { Banner } from '@clerk/mosaic/components/banner';
import { Button } from '@clerk/mosaic/components/button';
import { Card } from '@clerk/mosaic/components/card';
import { Checkbox } from '@clerk/mosaic/components/checkbox';
import { DataList } from '@clerk/mosaic/components/data-list';
import { Icon } from '@clerk/mosaic/components/icon';
import { Item } from '@clerk/mosaic/components/item';
import { Select } from '@clerk/mosaic/components/select';
import { Text } from '@clerk/mosaic/components/text';
import { ConsentLogos } from '@clerk/mosaic/features/oauth-consent/oauth-consent.view';
import { ChevronRight } from '@clerk/mosaic/icons/glyphs/chevron-right';
import { Lock } from '@clerk/mosaic/icons/glyphs/lock';
import { useState } from 'react';

import { AccessEditor, ScopeLabel } from './scope-editor';
import {
  canEdit,
  type Choices,
  countScopes,
  edited,
  presets,
  readSummary,
  refusal,
  restrictions,
  roles,
  type Task,
  tasks,
  type Workspace,
  workspaces,
} from './scope-presets';

const mark = (fill: string) =>
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><path fill="${fill}" d="M0 0h160v160H0z"/><g fill="white" transform="translate(26 26) scale(.84375)"><circle cx="64" cy="64" r="20"/><path d="M100 111.35Q103 114 99.57 117.21A64 64 0 0 1 28.43 117.21Q25 114 28 111.35L42.58 96.74Q44.8 94.6 47.6 96.06A36 36 0 0 0 80.4 96.06Q83.2 94.6 85.42 96.74Z"/><path opacity=".45" d="M99.57 10.79Q103 14 100 16.65L85.42 31.26Q83.2 33.4 80.4 31.94A36 36 0 0 0 31.94 80.4Q33.4 83.2 31.26 85.42L16.65 100Q14 103 10.79 99.57A64 64 0 0 1 99.57 10.79Z"/></g></svg>`,
  );
const logo = mark('#6c47ff');
const workspaceLogo = mark('#17171c');
const initial: Choices = { Clerk: presets['Read only'], Personal: presets.Developer };

function TestRequest({ choices }: { choices: Choices }) {
  const [task, setTask] = useState<Task>('Configure sign-in');
  const [workspace, setWorkspace] = useState<Workspace>('Clerk');
  const reason = refusal(choices, task, workspace);
  const allowed = !reason;
  return (
    <Card.Content>
      <Select.Root<Task>
        items={tasks.map(value => ({ value, label: value }))}
        value={task}
        onValueChange={v => v && setTask(v)}
      >
        <Select.Trigger aria-label='Test action' />
        <Select.Popup />
      </Select.Root>
      <Select.Root<Workspace>
        items={workspaces.map(value => ({ value, label: value }))}
        value={workspace}
        onValueChange={v => v && setWorkspace(v)}
      >
        <Select.Trigger aria-label='Test workspace' />
        <Select.Popup />
      </Select.Root>
      <Banner.Root
        color={allowed ? 'positive' : 'warning'}
        role='status'
      >
        <Banner.Content>
          <Banner.Label>{allowed ? 'Allowed' : 'Blocked'}</Banner.Label>
          <Banner.Description>{allowed ? 'Your selection allows this action.' : reason}</Banner.Description>
        </Banner.Content>
      </Banner.Root>
    </Card.Content>
  );
}

export function WorkspaceConsent({ email }: { email: string }) {
  const [choices, setChoices] = useState<Choices>(initial);
  const [editing, setEditing] = useState<Workspace>();
  const [page, setPage] = useState<'select' | 'review' | 'test' | 'denied'>('select');
  const selected = workspaces.flatMap(name => {
    const grant = choices[name];
    return grant ? [{ name, grant }] : [];
  });
  const writes = selected.filter(({ grant }) => canEdit(grant)).map(({ name }) => name);
  const warning = writes.length > 0 && (
    <Banner.Root color='warning'>
      <Banner.Label>Claude can change production settings in {writes.join(', ')}.</Banner.Label>
    </Banner.Root>
  );
  const back = () => setEditing(undefined);
  function reset() {
    setChoices(initial);
    setPage('select');
  }

  return (
    <Card.Root
      align='center'
      renderBranding={false}
    >
      {!editing && (
        <ConsentLogos
          applicationName='Clerk'
          oauthApplicationName='Claude'
          knownClient='claude'
          applicationLogomarkUrl={logo}
        />
      )}
      {editing && (
        <AccessEditor
          name={editing}
          value={choices[editing] ?? presets['Read only']}
          back={back}
          save={p => {
            setChoices({ ...choices, [editing]: p });
            back();
          }}
        />
      )}
      {!editing && page === 'select' && (
        <>
          <Card.Header>
            <Card.Title>Connect Claude to Clerk</Card.Title>
            <Card.Description>Choose what Claude can do in each workspace.</Card.Description>
          </Card.Header>
          <Card.Content>
            <div className='mcp-workspace-list'>
              <Item.Group>
                {workspaces.map(name => {
                  const choice = choices[name];
                  return (
                    <Item.Root key={name}>
                      <Checkbox
                        aria-label={name}
                        checked={!!choice}
                        onChange={event =>
                          setChoices({
                            ...choices,
                            [name]: event.currentTarget.checked ? presets['Read only'] : undefined,
                          })
                        }
                      />
                      <Item.Media>
                        <Avatar.Root
                          shape={name === 'Personal' ? 'circle' : 'square'}
                          size='sm'
                        >
                          {name === 'Clerk' && (
                            <Avatar.Image
                              src={workspaceLogo}
                              alt=''
                            />
                          )}
                          <Avatar.Fallback
                            variant='initials'
                            aria-hidden
                          >
                            {name === 'Personal' ? 'AL' : name === 'Clerk' ? 'C' : 'AI'}
                          </Avatar.Fallback>
                        </Avatar.Root>
                      </Item.Media>
                      <Item.Content>
                        <Item.Label>{name}</Item.Label>
                        <Item.Description>
                          <span className='mcp-workspace-role'>{roles[name]}</span>
                          {choice && <span className='mcp-workspace-count'>{' · ' + countScopes(choice)}</span>}
                          {choice && edited(choice) && (
                            <span className='mcp-workspace-edited'>
                              <span> · </span>Edited
                            </span>
                          )}
                        </Item.Description>
                      </Item.Content>
                      <Item.Actions>
                        {choice ? (
                          <Button
                            color='neutral'
                            variant='outline'
                            size='sm'
                            aria-label={`Edit ${name} access, ${choice.level}`}
                            onClick={() => setEditing(name)}
                          >
                            {restrictions[name] && (
                              <Icon
                                size='sm'
                                glyph={Lock}
                              />
                            )}
                            {choice.level}
                            <Icon
                              size='sm'
                              glyph={ChevronRight}
                            />
                          </Button>
                        ) : (
                          <Text
                            color='foreground-secondary'
                            size='xs'
                          >
                            No access
                          </Text>
                        )}
                      </Item.Actions>
                    </Item.Root>
                  );
                })}
              </Item.Group>
            </div>
            {warning}
            {!selected.length && (
              <Text
                size='xs'
                color='foreground-secondary'
              >
                Select a workspace to continue.
              </Text>
            )}
          </Card.Content>
          <Card.Actions>
            <Button
              color='neutral'
              variant='outline'
              onClick={() => setPage('denied')}
            >
              Deny
            </Button>
            <Button
              disabled={!selected.length}
              onClick={() => setPage('review')}
            >
              Review access
            </Button>
          </Card.Actions>
        </>
      )}
      {page === 'review' && (
        <>
          <Card.Header>
            <Card.Title>Review access</Card.Title>
            <Card.Description>Confirm what Claude can do in each workspace.</Card.Description>
          </Card.Header>
          <Card.Content>
            {selected.map(({ name, grant }) => (
              <div
                key={name}
                className='grid gap-2'
              >
                <div className='flex items-center justify-between'>
                  <Text>
                    <strong>{name}</strong>
                  </Text>
                  <Text
                    size='xs'
                    color='foreground-secondary'
                  >
                    {grant.level}
                    {edited(grant) && ' · Edited'}
                  </Text>
                </div>
                <DataList.Root>
                  <DataList.Item>
                    <DataList.Label>View</DataList.Label>
                    <DataList.Value>{readSummary(grant)}</DataList.Value>
                  </DataList.Item>
                  <DataList.Item>
                    <DataList.Label>Make changes</DataList.Label>
                    <DataList.Value>{canEdit(grant) ? 'Apps and sign-in settings' : 'No changes'}</DataList.Value>
                  </DataList.Item>
                </DataList.Root>
                <details>
                  <summary
                    className='cursor-pointer text-xs'
                    aria-label={name + ' · ' + countScopes(grant)}
                  >
                    {countScopes(grant)}
                  </summary>
                  <div className='grid gap-2 ps-4 pt-2'>
                    {grant.scopes.map(scope => (
                      <ScopeLabel
                        key={scope}
                        scope={scope}
                      />
                    ))}
                  </div>
                </details>
              </div>
            ))}
            {warning}
          </Card.Content>
          <Card.Actions>
            <Button
              color='neutral'
              variant='outline'
              onClick={() => setPage('select')}
            >
              Back
            </Button>
            <Button onClick={() => setPage('test')}>Allow access</Button>
          </Card.Actions>
        </>
      )}
      {page === 'test' && (
        <>
          <Card.Header>
            <Card.Title>Test a request</Card.Title>
            <Card.Description>Preview the permissions you selected. No real access was granted.</Card.Description>
          </Card.Header>
          <TestRequest choices={choices} />
          <Card.Actions>
            <Button
              color='neutral'
              variant='outline'
              onClick={() => setPage('review')}
            >
              Review access
            </Button>
            <Button onClick={reset}>Start over</Button>
          </Card.Actions>
        </>
      )}
      {page === 'denied' && (
        <>
          <Card.Header>
            <Card.Title>Connection declined</Card.Title>
            <Card.Description>Claude received no access to your workspaces.</Card.Description>
          </Card.Header>
          <Card.Actions>
            <Button onClick={reset}>Start over</Button>
          </Card.Actions>
        </>
      )}
      {!editing && (
        <Card.Footer>
          <Text>Signed in as {email}</Text>
        </Card.Footer>
      )}
    </Card.Root>
  );
}
