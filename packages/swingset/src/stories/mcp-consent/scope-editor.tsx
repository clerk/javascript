import './scope-editor.css';

import { Badge } from '@clerk/mosaic/components/badge';
import { Banner } from '@clerk/mosaic/components/banner';
import { Button } from '@clerk/mosaic/components/button';
import { Card } from '@clerk/mosaic/components/card';
import { Checkbox } from '@clerk/mosaic/components/checkbox';
import { Icon } from '@clerk/mosaic/components/icon';
import { Radio } from '@clerk/mosaic/components/radio';
import { Text } from '@clerk/mosaic/components/text';
import { ChevronDown } from '@clerk/mosaic/icons/glyphs/chevron-down';
import { ChevronRight } from '@clerk/mosaic/icons/glyphs/chevron-right';
import { Lock } from '@clerk/mosaic/icons/glyphs/lock';
import { useId, useState } from 'react';

import {
  available,
  countScopes,
  description,
  edited,
  type Grant,
  labels,
  type Level,
  levels,
  presets,
  restrictions,
  type Scope,
  type Workspace,
} from './scope-presets';

export function ScopeLabel({ scope, note }: { scope: Scope; note?: string }) {
  return (
    <span className='mcp-scope-label'>
      <Text render={<span />}>{labels[scope]}</Text>
      <span className='mcp-scope-key'>{scope}</span>
      {note && (
        <Text
          render={<span />}
          size='xs'
          color='foreground-secondary'
        >
          {note}
        </Text>
      )}
      {scope === 'applications:manage' && <Badge color='warning'>Includes production</Badge>}
    </span>
  );
}

function ScopeList({ grant, change }: { grant: Grant; change?: (next: Grant) => void }) {
  const groupId = useId();
  const { level, scopes } = grant;
  const visible = change ? presets[level].scopes : scopes;
  return (
    <div
      className='mcp-scope-list'
      role='group'
      aria-label={level + ' scopes'}
    >
      {visible.map(scope => {
        const required = scope === 'user:org:read';
        const checked = scopes.includes(scope);
        const note = required ? 'Required' : undefined;
        if (!change) {
          return (
            <ScopeLabel
              key={scope}
              scope={scope}
            />
          );
        }
        return (
          <label
            key={scope}
            htmlFor={groupId + scope}
            className='mcp-scope-row'
          >
            <Checkbox
              id={groupId + scope}
              size='sm'
              checked={checked}
              aria-label={labels[scope]}
              aria-description={[scope, note, scope === 'applications:manage' && 'Includes production']
                .filter(Boolean)
                .join('. ')}
              disabled={required}
              onChange={e => {
                const next = e.currentTarget.checked;
                change({ level, scopes: visible.filter(id => (id === scope ? next : scopes.includes(id))) });
              }}
            />
            <ScopeLabel
              scope={scope}
              note={note}
            />
          </label>
        );
      })}
      {change && edited(grant) && (
        <div className='mcp-scope-reset'>
          <Text
            size='xs'
            color='foreground-secondary'
          >
            Customized
          </Text>
          <Button
            variant='link'
            size='xs'
            onClick={() => change(presets[level])}
          >
            Reset to preset
          </Button>
        </div>
      )}
    </div>
  );
}

export function AccessEditor({
  name,
  value,
  save,
  back,
}: {
  name: Workspace;
  value: Grant;
  save: (p: Grant) => void;
  back: () => void;
}) {
  const [drafts, setDrafts] = useState({ ...presets, [value.level]: value });
  const [selected, setSelected] = useState(value.level);
  const [expanded, setExpanded] = useState<Level | undefined>(value.level);
  return (
    <>
      <Card.Header>
        <Card.Title>{name} permissions</Card.Title>
        <Card.Description>Choose an access level, then adjust its scopes.</Card.Description>
      </Card.Header>
      <Card.Content>
        {restrictions[name] && (
          <Banner.Root color='neutral'>
            <Banner.Label>{restrictions[name]}</Banner.Label>
          </Banner.Root>
        )}
        <Radio.Group<Level>
          aria-label='Access level'
          value={selected}
          onValueChange={next => {
            setSelected(next);
            setExpanded(next);
          }}
        >
          {levels.map(level => {
            const grant = drafts[level];
            const active = selected === level;
            const open = expanded === level;
            const disabled = !available(name, level);
            const hint = description(grant);
            return (
              <div
                key={level}
                className='mcp-level'
                data-selected={active}
                data-locked={disabled}
              >
                <div className='mcp-level-head'>
                  <label className='mcp-level-choice'>
                    <Radio.Item
                      value={level}
                      disabled={disabled}
                      aria-label={level}
                      aria-description={hint}
                      onClick={() => setExpanded(level)}
                    />
                    <span className='mcp-level-name'>
                      <Text render={<span />}>
                        <strong>{level}</strong>
                      </Text>
                      {disabled && (
                        <Icon
                          glyph={Lock}
                          size='sm'
                        />
                      )}
                    </span>
                    <Text
                      render={<span />}
                      size='xs'
                      color='foreground-secondary'
                    >
                      {hint}
                    </Text>
                  </label>
                  <Button
                    variant='ghost'
                    size='xs'
                    color='neutral'
                    aria-label={`${open ? 'Hide' : 'Show'} ${level} scopes, ${countScopes(grant)}`}
                    aria-expanded={open}
                    onClick={() => setExpanded(open ? undefined : level)}
                  >
                    {active && open ? grant.scopes.length + ' selected' : countScopes(grant)}
                    <Icon
                      size='sm'
                      glyph={open ? ChevronDown : ChevronRight}
                    />
                  </Button>
                </div>
                {open && (
                  <ScopeList
                    grant={grant}
                    change={active ? next => setDrafts({ ...drafts, [level]: next }) : undefined}
                  />
                )}
              </div>
            );
          })}
        </Radio.Group>
      </Card.Content>
      <Card.Actions>
        <Button
          color='neutral'
          variant='outline'
          onClick={back}
        >
          Cancel
        </Button>
        <Button onClick={() => save(drafts[selected])}>Save changes</Button>
      </Card.Actions>
    </>
  );
}
