import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { CopyButton } from '../../components/copy-button';
import { Pagination } from '../../components/pagination';
import { Stepper } from '../../components/stepper';
import { TagInput } from '../../components/tag-input';
import { MosaicProvider } from '../../mosaic-provider';

describe('localized component defaults', () => {
  it('resolves default copy and interpolation through the provider', () => {
    render(
      <MosaicProvider
        localization={{
          overrides: {
            'copyButton.label': 'Copier',
            'pagination.label': 'Pages de résultats',
            'pagination.nextPageLabel': 'Suivant',
            'stepper.countLabel': '{total} étapes, étape {step}',
            'tagInput.remove': 'Retirer {value}',
          },
        }}
      >
        <CopyButton value='sample' />
        <Pagination
          page={1}
          pageSize={10}
          totalItems={40}
          onChange={() => {}}
        />
        <Stepper
          value={2}
          max={3}
        />
        <TagInput
          defaultValue={['sample']}
          aria-label='Tags'
        />
      </MosaicProvider>,
    );

    expect(screen.getByRole('button', { name: 'Copier' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Pages de résultats' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Suivant' })).toBeInTheDocument();
    expect(screen.getByText('3 étapes, étape 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retirer sample' })).toBeInTheDocument();
  });

  it('keeps explicit caller copy ahead of provider defaults', () => {
    render(
      <MosaicProvider
        localization={{ overrides: { 'copyButton.label': 'Copier', 'tagInput.remove': 'Retirer {value}' } }}
      >
        <CopyButton
          value='sample'
          label='Copy code'
        />
        <TagInput
          defaultValue={['sample']}
          removeLabel={value => `Discard ${value}`}
          aria-label='Tags'
        />
      </MosaicProvider>,
    );

    expect(screen.getByRole('button', { name: 'Copy code' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Discard sample' })).toBeInTheDocument();
  });
});
