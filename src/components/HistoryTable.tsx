import { useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  History,
  Search,
} from 'lucide-react'
import {
  type ColumnDef,
  type ColumnFiltersState,
  type SortingState,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  flexRender,
  rowPaginationFeature,
  rowSortingFeature,
  columnFilteringFeature,
  columnVisibilityFeature,
  sortFn_basic,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import { APP_SLUG } from '../../shared/brand'
import { date, type EventItem } from '../../shared/cloud'
import { useCloud } from '@/api'
import { Heading } from './Shell'

// 21st.dev / 7ovr Filterable Invoices Table: controlled filters, sort and pagination.
const features = tableFeatures({
  rowSortingFeature,
  columnFilteringFeature,
  columnVisibilityFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { basic: sortFn_basic },
})
const columns: ColumnDef<typeof features, EventItem>[] = [
  {
    accessorKey: 'title',
    header: 'Операция',
    filterFn: (row, _, value: string) =>
      `${row.original.title} ${row.original.description}`.toLowerCase().includes(value.toLowerCase()),
    cell: ({ row }) => {
      const e = row.original
      return (
        <div className="name-cell">
          <span className="service-icon">
            <History size={18} />
          </span>
          <div className="min-w-0">
            <strong>{e.title}</strong>
            {e.description && <small>{e.description}</small>}
            <small className="mobile-date">{date(e.createdAt, true)}</small>
          </div>
        </div>
      )
    },
  },
  {
    accessorKey: 'createdAt',
    sortFn: 'basic',
    header: 'Дата',
    cell: ({ row }) => date(row.original.createdAt, true),
  },
]

export function HistoryTable({
  events,
  title,
  resourceName,
}: {
  events: EventItem[]
  title: string
  resourceName?: string
}) {
  const data = useMemo(
    () =>
      resourceName
        ? events.map((e) => (e.description === resourceName ? { ...e, description: '' } : e))
        : events,
    [events, resourceName],
  )
  const [sorting, onSortingChange] = useState<SortingState>([])
  const [columnFilters, onColumnFiltersChange] = useState<ColumnFiltersState>([])
  const table = useTable({
    features,
    data,
    columns,
    getRowId: (row) => String(row.id),
    state: { sorting, columnFilters },
    onSortingChange,
    onColumnFiltersChange,
    initialState: { pagination: { pageIndex: 0, pageSize: 8 } },
  })
  const filter = (table.getColumn('title')?.getFilterValue() as string) ?? ''
  const pageCount = table.getPageCount()
  return (
    <section className="history">
      <div className="section-heading">
        <h2>{title}</h2>
        {events.length > (resourceName ? 8 : 1) && (
          <label className="mini-search">
            <Search size={16} />
            <input
              aria-label="Найти операцию"
              placeholder="Найти операцию"
              type="search"
              value={filter}
              onChange={(e) => table.getColumn('title')?.setFilterValue(e.target.value)}
            />
          </label>
        )}
      </div>
      <div className="table-panel panel">
        {events.length > 0 && (
          <table className="history-table" aria-label={title}>
            <thead>
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id}>
                  {group.headers.map((h) => {
                    const column = h.column
                    const heading = flexRender(column.columnDef.header, h.getContext())
                    const order = column.getIsSorted()
                    const Icon = order === 'asc' ? ArrowUp : order === 'desc' ? ArrowDown : ArrowUpDown
                    const sortable = events.length > 1 && column.id !== 'title'
                    return (
                      <th
                        key={h.id}
                        aria-sort={
                          !sortable
                            ? undefined
                            : order === 'asc'
                              ? 'ascending'
                              : order === 'desc'
                                ? 'descending'
                                : 'none'
                        }
                      >
                        {sortable ? (
                          <button onClick={() => column.toggleSorting(order === 'asc')}>
                            {heading} <Icon size={13} />
                          </button>
                        ) : (
                          heading
                        )}
                      </th>
                    )
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <tr key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!table.getRowModel().rows.length && (
          <p className="empty small">{filter ? 'Ничего не найдено' : 'Операций пока нет'}</p>
        )}
        {pageCount > 1 && (
          <div className="pagination">
            <button
              className="icon-btn"
              aria-label="Предыдущая страница"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
            >
              <ChevronLeft />
            </button>
            {table.state.pagination.pageIndex + 1} / {pageCount}
            <button
              className="icon-btn"
              aria-label="Следующая страница"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
    </section>
  )
}

function exportCsv(events: EventItem[]) {
  const csv = [
    'Дата;Операция;Описание',
    ...events.map((e) =>
      [date(e.createdAt, true), e.title, e.description]
        .map((value) => `"${String(value).replaceAll('"', '""')}"`)
        .join(';'),
    ),
  ].join('\r\n')
  const anchor = document.createElement('a')
  anchor.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
  anchor.download = `${APP_SLUG}-activity.csv`
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(anchor.href), 1000)
}

export function HistoryPage() {
  const { events } = useCloud()
  return (
    <>
      <Heading title="История событий">
        {events.length > 0 && (
          <button className="btn outline" onClick={() => exportCsv(events)}>
            <Download size={16} />
            Скачать CSV
          </button>
        )}
      </Heading>
      <HistoryTable title="Все события" events={events} />
    </>
  )
}
