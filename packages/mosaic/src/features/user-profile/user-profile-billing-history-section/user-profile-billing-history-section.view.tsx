import * as stylex from '@stylexjs/stylex';

import type { BadgeProps } from '../../../components/badge';
import { Badge } from '../../../components/badge';
import { Button } from '../../../components/button';
import { Icon } from '../../../components/icon';
import { Section } from '../../../components/section';
import { ChevronLeft } from '../../../icons/glyphs/chevron-left';
import { ChevronRight } from '../../../icons/glyphs/chevron-right';
import { fill, useMessages } from '../../../localization';
import { rtl } from '../../../styles/rtl.styles';
import { styles } from './user-profile-billing-history-section.styles';

export interface UserProfileBillingHistoryItem {
  id: string;
  dateLabel: string;
  invoiceLabel: string;
  amountLabel: string;
  statusLabel: string;
  statusColor?: BadgeProps['color'];
}

export interface UserProfileBillingHistoryPagination {
  page: number;
  pageCount: number;
  pageSize: number;
  pageSizeOptions?: readonly number[];
}

export interface UserProfileBillingHistorySectionViewProps {
  items: UserProfileBillingHistoryItem[];
  pagination?: UserProfileBillingHistoryPagination;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  onView?: (id: string) => void;
}

export function UserProfileBillingHistorySectionView({
  items,
  pagination,
  onPageChange,
  onPageSizeChange,
  onView,
}: UserProfileBillingHistorySectionViewProps) {
  const m = useMessages('userProfile').billingHistory;
  return (
    <Section.Root>
      <Section.Group>
        <Section.Header>
          <Section.Content>
            <Section.Title>{m.title}</Section.Title>
          </Section.Content>
        </Section.Header>
        <Section.Body xstyle={styles.body}>
          {/* TODO: Replace this inline implementation with the Mosaic Table component. */}
          <div {...stylex.props(styles.tableScroller)}>
            <table {...stylex.props(styles.table)}>
              <thead {...stylex.props(styles.header)}>
                <tr>
                  <th
                    scope='col'
                    {...stylex.props(styles.headerCell, styles.invoiceColumn)}
                  >
                    {m.invoice}
                  </th>
                  <th
                    scope='col'
                    {...stylex.props(styles.headerCell)}
                  >
                    {m.amount}
                  </th>
                  <th
                    scope='col'
                    {...stylex.props(styles.headerCell, styles.statusColumn)}
                  >
                    {m.status}
                  </th>
                  <th
                    aria-label={m.actions}
                    scope='col'
                    {...stylex.props(styles.headerCell, styles.viewColumn)}
                  />
                </tr>
              </thead>
              <tbody>
                {items.length > 0 ? (
                  items.map(item => (
                    <tr
                      key={item.id}
                      {...stylex.props(styles.row)}
                    >
                      <td {...stylex.props(styles.cell)}>
                        <div {...stylex.props(styles.invoiceLabel)}>{item.dateLabel}</div>
                        <div {...stylex.props(styles.invoiceId)}>{item.invoiceLabel}</div>
                      </td>
                      <td {...stylex.props(styles.cell, styles.amountCell)}>{item.amountLabel}</td>
                      <td {...stylex.props(styles.cell)}>
                        <Badge color={item.statusColor ?? 'positive'}>{item.statusLabel}</Badge>
                      </td>
                      <td {...stylex.props(styles.cell, styles.actionCell)}>
                        {onView ? (
                          <Button
                            color='neutral'
                            size='sm'
                            variant='link'
                            onClick={() => onView(item.id)}
                          >
                            {m.view}
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr {...stylex.props(styles.row)}>
                    <td
                      colSpan={4}
                      {...stylex.props(styles.emptyCell)}
                    >
                      {m.empty}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {pagination ? (
            // TODO: Replace this inline implementation with the Mosaic Pagination component.
            <div {...stylex.props(styles.pagination)}>
              <div {...stylex.props(styles.paginationControls)}>
                <Button
                  aria-label={m.previousPage}
                  color='neutral'
                  disabled={pagination.page <= 1}
                  shape='square'
                  size='sm'
                  touchTarget={false}
                  variant='ghost'
                  onClick={() => onPageChange?.(pagination.page - 1)}
                >
                  <Icon
                    glyph={ChevronLeft}
                    xstyle={rtl.mirror}
                  />
                </Button>
                <Button
                  aria-current='page'
                  aria-label={fill(m.page, { page: pagination.page })}
                  color='neutral'
                  shape='square'
                  size='sm'
                  touchTarget={false}
                  variant='ghost'
                >
                  {pagination.page}
                </Button>
                <Button
                  aria-label={m.nextPage}
                  color='neutral'
                  disabled={pagination.page >= pagination.pageCount}
                  shape='square'
                  size='sm'
                  touchTarget={false}
                  variant='ghost'
                  onClick={() => onPageChange?.(pagination.page + 1)}
                >
                  <Icon
                    glyph={ChevronRight}
                    xstyle={rtl.mirror}
                  />
                </Button>
              </div>
              <label {...stylex.props(styles.pageSizeLabel)}>
                <span>{m.pageSize}</span>
                {/* TODO: Replace this inline implementation with the Mosaic Select component. */}
                <select
                  aria-label={m.pageSize}
                  value={pagination.pageSize}
                  {...stylex.props(styles.pageSizeSelect)}
                  onChange={event => onPageSizeChange?.(Number(event.currentTarget.value))}
                >
                  {(pagination.pageSizeOptions ?? [10, 25, 50]).map(pageSize => (
                    <option
                      key={pageSize}
                      value={pageSize}
                    >
                      {pageSize}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
        </Section.Body>
      </Section.Group>
    </Section.Root>
  );
}
