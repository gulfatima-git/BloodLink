import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { PageHeader } from '@/components/common/PageHeader'
import { PaginationBar } from '@/components/common/PaginationBar'
import { EmptyState, QueryState } from '@/components/common/StateViews'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useLoad } from '@/hooks/useLoad'
import { isNotAvailable, stripNotAvailable } from '@/services/adminService'
import { getErrorMessage } from '@/utils/errors'
import { paginate } from '@/utils/pagination'

/**
 * One reusable admin list: search + status filter + paging + confirm-before-action.
 * config: { title, description, load, columns:[{key,label,render?}], searchLabel, filterKey,
 *           filterLabel, action:(row)=>action object, array of actions, or null }
 */
export function AdminListPage({ title, description, load, columns, filterKey, filterLabel = 'Status', action }) {
  const { status, data, error, reload } = useLoad(load, [])
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState({ key: '', dir: 'asc' })
  const [pending, setPending] = useState(null)
  const [busy, setBusy] = useState(false)

  const rows = useMemo(() => data || [], [data])
  const options = useMemo(() => (filterKey ? [...new Set(rows.map((r) => r[filterKey]))] : []), [rows, filterKey])
  const filtered = rows.filter(
    (r) => (filter === 'all' || r[filterKey] === filter) && JSON.stringify(Object.values(r)).toLowerCase().includes(search.toLowerCase()),
  )
  const sorted = sort.key
    ? [...filtered].sort((a, b) => String(a[sort.key] ?? '').localeCompare(String(b[sort.key] ?? ''), undefined, { numeric: true }) * (sort.dir === 'asc' ? 1 : -1))
    : filtered
  const paged = paginate(sorted, { page, limit: 8 })
  const toggleSort = (key) => setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }))

  async function confirm() {
    setBusy(true)
    try {
      await pending.run()
      toast.success(`${pending.label} done.`)
      setPending(null)
      reload()
    } catch (e) {
      toast.error(getErrorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  if (status === 'error' && isNotAvailable(error)) {
    return (
      <div>
        <PageHeader eyebrow="Admin" title={title} description={description} />
        <EmptyState title="Waiting for the backend" description={stripNotAvailable(error)} />
      </div>
    )
  }

  return (
    <div>
      <PageHeader eyebrow="Admin" title={title} description={description} />
      <QueryState status={status} error={error} onRetry={reload}>
        <div className="mb-4 flex flex-wrap gap-3">
          <Input className="max-w-xs" aria-label={`Search ${title}`} placeholder="Search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} />
          {filterKey ? (
            <Select value={filter} onValueChange={(v) => { setFilter(v); setPage(1) }}>
              <SelectTrigger className="w-44" aria-label={filterLabel}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All {filterLabel.toLowerCase()}</SelectItem>
                {options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
              </SelectContent>
            </Select>
          ) : null}
        </div>
        {paged.data.length === 0 ? (
          <EmptyState title="Nothing to show" description="No records match. Clear the search or filter." />
        ) : (
          <Card className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {columns.map((c) => {
                    const active = sort.key === c.key
                    const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown
                    return (
                      <TableHead key={c.key} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        <button type="button" className="inline-flex items-center gap-1 font-medium" onClick={() => toggleSort(c.key)}>
                          {c.label}<Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </TableHead>
                    )
                  })}
                  {action ? <TableHead>Action</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {paged.data.map((row) => {
                  const rowActions = [action?.(row)].flat().filter(Boolean)
                  return (
                    <TableRow key={row.id}>
                      {columns.map((c) => <TableCell key={c.key}>{c.render ? c.render(row) : row[c.key] ?? '—'}</TableCell>)}
                      {action ? (
                        <TableCell>
                          <div className="flex flex-wrap gap-2">
                            {rowActions.map((a) => (
                              <Button key={a.label} size="sm" variant={a.destructive ? 'outline' : 'default'} onClick={() => setPending(a)}>{a.label}</Button>
                            ))}
                          </div>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </Card>
        )}
        <PaginationBar meta={paged.meta} onPage={setPage} />
      </QueryState>
      <ConfirmDialog
        open={!!pending}
        onOpenChange={(o) => !o && setPending(null)}
        title={pending?.title}
        description={pending?.description}
        confirmLabel={pending?.label}
        destructive={pending?.destructive}
        pending={busy}
        onConfirm={confirm}
      />
    </div>
  )
}
