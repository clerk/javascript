import * as stylex from '@stylexjs/stylex';
import { screen, within } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { click, query, render } from '../../__tests__/testing';
import { rtl } from '../../styles/rtl.styles';
import { Pagination } from './pagination';
import { styles } from './pagination.styles';

const atoms = stylex.create({
  spaced: { marginTop: '8px' },
});

function controls(): ReturnType<typeof within> {
  const element = document.querySelector('.cl-pagination-controls');
  if (!(element instanceof HTMLElement)) {
    throw new Error('Pagination controls did not render');
  }
  return within(element);
}

describe('Mosaic Pagination', () => {
  it('renders the item range, page count, and styling contract', async () => {
    await render(
      <Pagination
        page={3}
        totalItems={44}
        pageSize={10}
      />,
    );
    const nav = query.navigation('Pagination');
    expect(nav).toHaveClass('cl-pagination');
    expect(query.text('21–30 of 44')).toHaveClass('cl-pagination-range');
    expect(query.text('3/5')).toHaveClass('cl-pagination-page-label');
  });

  it('uses the label prop as the accessible name', async () => {
    await render(
      <Pagination
        page={1}
        totalItems={100}
        pageSize={10}
        label='Invoices'
      />,
    );
    expect(query.navigation('Invoices')).toBeInTheDocument();
  });

  it('retains the sibling count styling contract', async () => {
    await render(
      <Pagination
        page={1}
        totalItems={100}
        pageSize={10}
        siblingCount={2}
      />,
    );
    expect(query.navigation()).toHaveAttribute('data-sibling-count', '2');
  });

  it('moves with the first, previous, next, and last controls', async () => {
    const onChange = vi.fn();
    await render(
      <Pagination
        page={5}
        totalItems={100}
        pageSize={10}
        onChange={onChange}
      />,
    );
    await click(query.button('First page'));
    expect(onChange).toHaveBeenLastCalledWith(1);
    await click(query.button('Previous page'));
    expect(onChange).toHaveBeenLastCalledWith(4);
    await click(query.button('Next page'));
    expect(onChange).toHaveBeenLastCalledWith(6);
    await click(query.button('Last page'));
    expect(onChange).toHaveBeenLastCalledWith(10);
  });

  it('moves by step and clamps at the ends', async () => {
    const onChange = vi.fn();
    await render(
      <Pagination
        page={9}
        totalItems={100}
        pageSize={10}
        step={5}
        onChange={onChange}
      />,
    );
    await click(query.button('Previous page'));
    expect(onChange).toHaveBeenLastCalledWith(4);
    await click(query.button('Next page'));
    expect(onChange).toHaveBeenLastCalledWith(10);
  });

  it('disables backward controls on the first page and forward controls on the last', async () => {
    const { rerender } = await render(
      <Pagination
        page={1}
        totalItems={100}
        pageSize={10}
      />,
    );
    expect(query.button('First page')).toBeDisabled();
    expect(query.button('Previous page')).toBeDisabled();
    expect(query.button('Next page')).toBeEnabled();

    await rerender(
      <Pagination
        page={10}
        totalItems={100}
        pageSize={10}
      />,
    );
    expect(query.button('Previous page')).toBeEnabled();
    expect(query.button('Next page')).toBeDisabled();
    expect(query.button('Last page')).toBeDisabled();
  });

  it('can omit the first and last controls', async () => {
    await render(
      <Pagination
        page={5}
        totalItems={100}
        pageSize={10}
        hasFirstLast={false}
      />,
    );
    expect(query.button.maybe('First page')).toBeNull();
    expect(query.button.maybe('Last page')).toBeNull();
  });

  it('disables every control when disabled', async () => {
    await render(
      <Pagination
        page={5}
        totalItems={100}
        pageSize={10}
        disabled
        onPageSizeChange={vi.fn()}
      />,
    );
    expect(query.navigation()).toHaveAttribute('data-disabled', '');
    for (const button of query.button.all()) {
      expect(button).toBeDisabled();
    }
    expect(query.combobox()).toBeDisabled();
  });

  it('shows and changes the page size', async () => {
    const onPageSizeChange = vi.fn();
    await render(
      <Pagination
        page={1}
        totalItems={100}
        pageSize={10}
        onPageSizeChange={onPageSizeChange}
      />,
    );
    const trigger = query.combobox(/Results per page/);
    expect(trigger).toHaveTextContent('10');
    await click(trigger);
    await click(query.option('20'));
    expect(onPageSizeChange).toHaveBeenCalledWith(20);
  });

  it('omits the page size control without a page size callback', async () => {
    const { container } = await render(
      <Pagination
        page={1}
        totalItems={100}
        pageSize={10}
      />,
    );
    expect(query.text('1–10 of 100')).toBeInTheDocument();
    expect(query.text.maybe('Results per page')).toBeNull();
    expect(query.combobox.maybe()).toBeNull();
    expect(container.querySelector('.cl-pagination-divider')).toBeNull();
  });

  it('uses custom visible and accessible labels', async () => {
    await render(
      <Pagination
        page={2}
        totalItems={100}
        pageSize={10}
        rangeLabel='{start} à {end} sur {total}'
        pageSizeLabel='Rows per page'
        pageSizeLabelCompact='Rows'
        onPageSizeChange={vi.fn()}
        firstPageLabel='Start'
        previousPageLabel='Back'
        nextPageLabel='Forward'
        lastPageLabel='End'
      />,
    );
    expect(query.text('11 à 20 sur 100')).toHaveClass('cl-pagination-range');
    expect(query.text('Rows per page')).toBeInTheDocument();
    expect(query.text('Rows')).toBeInTheDocument();
    expect(query.combobox(/Rows per page/)).toBeInTheDocument();
    expect(query.button('Start')).toBeInTheDocument();
    expect(query.button('Back')).toBeInTheDocument();
    expect(query.button('Forward')).toBeInTheDocument();
    expect(query.button('End')).toBeInTheDocument();
  });

  it('mirrors the direction-aware control icons under rtl', async () => {
    await render(
      <Pagination
        page={2}
        totalItems={100}
        pageSize={10}
      />,
    );
    const mirror = stylex.props(rtl.mirror).className ?? '';
    for (const name of ['First page', 'Previous page', 'Next page', 'Last page']) {
      expect(screen.getByRole('button', { name }).querySelector('svg')).toHaveClass(mirror);
    }
  });

  it('uses small outlined navigation controls', async () => {
    await render(
      <Pagination
        page={2}
        totalItems={100}
        pageSize={10}
      />,
    );
    for (const button of controls().getAllByRole('button')) {
      expect(button).toHaveAttribute('data-size', 'sm');
      expect(button).toHaveAttribute('data-variant', 'outline');
    }
  });

  it('offers valid given page sizes plus the current one', async () => {
    await render(
      <Pagination
        page={1}
        totalItems={100}
        pageSize={15}
        pageSizeOptions={[20, 20, 0, 12.7, Number.NaN]}
        onPageSizeChange={vi.fn()}
      />,
    );
    await click(query.combobox());
    expect(query.option.all().map(option => option.textContent)).toEqual(['12', '15', '20']);
    expect(query.option('15')).toHaveClass(stylex.props(styles.pageSizeItem).className ?? '');
  });

  it('renders an empty range as a single disabled page', async () => {
    await render(
      <Pagination
        page={1}
        totalItems={0}
        pageSize={10}
      />,
    );
    expect(query.text('0–0 of 0')).toBeInTheDocument();
    expect(query.text('1/1')).toBeInTheDocument();
    expect(query.button('Previous page')).toBeDisabled();
    expect(query.button('Next page')).toBeDisabled();
  });

  it('merges xstyle atoms after the slot atoms', async () => {
    await render(
      <Pagination
        page={1}
        totalItems={100}
        pageSize={10}
        xstyle={atoms.spaced}
      />,
    );
    expect(query.navigation()).toHaveClass('cl-pagination', stylex.props(atoms.spaced).className ?? '');
  });
});
