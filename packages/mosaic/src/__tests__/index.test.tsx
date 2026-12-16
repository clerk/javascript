import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it } from 'vitest';

import { Provider, useContextProps } from '../index';

interface TagProps {
  tone?: 'neutral' | 'danger';
  label?: string;
}

const TagContext = React.createContext<Partial<TagProps> | null>(null);
const LabelContext = React.createContext<string | null>(null);

function Tag(rawProps: TagProps) {
  const { tone = 'neutral', label } = useContextProps(rawProps, TagContext);
  const contextLabel = React.useContext(LabelContext);
  return <span data-tone={tone}>{label ?? contextLabel}</span>;
}

describe('@clerk/mosaic', () => {
  it('lets a custom component read defaults from its own context', () => {
    render(
      <Provider
        values={[
          [TagContext, { tone: 'danger' as const }],
          [LabelContext, 'Expired'],
        ]}
      >
        <Tag />
      </Provider>,
    );

    expect(screen.getByText('Expired')).toHaveAttribute('data-tone', 'danger');
  });
});
