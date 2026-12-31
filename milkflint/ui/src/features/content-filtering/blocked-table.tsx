// The blocked lookups of Blocked Activity: each one with its time, or together by site or by device
// with how often and when last. The columns sort.
import { ArrowDownIcon, ArrowUpIcon } from 'lucide-react';
import { type ReactElement, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatNumber } from '@/lib/format';
import type { BlockedLogItem } from './api';
import { type BlockedKey, type BlockedView, groupBlocked, sortBlocked, sortGroups } from './blocked';
import { describeFilterReason } from './model';

const when = (ms: number): string =>
  Number.isNaN(ms)
    ? ''
    : new Date(ms).toLocaleString(undefined, {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

export function BlockedTable({
  items,
  busy,
  onAllow,
  onShow,
}: {
  items: readonly BlockedLogItem[];
  busy: boolean;
  onAllow: (domain: string, personId?: string) => void;
  /** each lookup of one site or device */
  onShow: (search: string) => void;
}): ReactElement {
  const [view, setView] = useState<BlockedView>('each');
  const [sort, setSort] = useState<{ key: BlockedKey; down: boolean }>({ key: 'time', down: true });
  const rows = useMemo(() => sortBlocked(items, sort.key, sort.down), [items, sort]);
  const groups = useMemo(
    () => (view === 'each' ? [] : sortGroups(groupBlocked(items, view), sort.key, sort.down)),
    [items, view, sort],
  );
  const oldest = Math.min(...items.map((x) => Date.parse(x.time)).filter((t) => !Number.isNaN(t)));

  const head = (key: BlockedKey, label: string, className?: string): ReactElement => (
    <TableHead className={className} aria-sort={sort.key !== key ? undefined : sort.down ? 'descending' : 'ascending'}>
      <button
        type="button"
        className="inline-flex cursor-pointer items-center gap-1 hover:text-foreground"
        onClick={() => {
          setSort((s) => (s.key === key ? { key, down: !s.down } : { key, down: key === 'time' || key === 'count' }));
        }}
      >
        {label}
        {sort.key === key && (sort.down ? <ArrowDownIcon className="size-3.5" /> : <ArrowUpIcon className="size-3.5" />)}
      </button>
    </TableHead>
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented<BlockedView>
          label="Show blocked lookups"
          value={view}
          options={[
            { value: 'each', label: 'Each lookup' },
            { value: 'domain', label: 'By site' },
            { value: 'device', label: 'By device' },
          ]}
          onChange={(v) => {
            setView(v);
            setSort({ key: v === 'each' ? 'time' : 'count', down: true });
          }}
        />
        <p className="text-xs text-muted-foreground tabular">
          {formatNumber(items.length)} blocked{Number.isFinite(oldest) && `, since ${when(oldest)}`}
        </p>
      </div>
      {view === 'each' ? (
        <Table>
          <TableHeader>
            <TableRow>
              {head('time', 'Time')}
              {head('domain', 'Domain')}
              {head('device', 'Device / person')}
              <TableHead>Reason</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((item, idx) => {
              const desc = describeFilterReason(item.reason);
              return (
                <TableRow key={`${item.time}-${item.domain}-${item.client_ip}-${String(idx)}`}>
                  <TableCell className="text-xs whitespace-nowrap text-muted-foreground tabular">
                    {when(Date.parse(item.time))}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{item.domain}</TableCell>
                  <TableCell className="text-xs">
                    <div>{item.client_name}</div>
                    <div className="text-muted-foreground">{item.client_ip}</div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={desc.tone}>{desc.label}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1.5">
                      {item.person_id !== null && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => {
                            onAllow(item.domain, item.person_id ?? undefined);
                          }}
                        >
                          Allow for person
                        </Button>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => {
                          onAllow(item.domain);
                        }}
                      >
                        Allow everywhere
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              {view === 'domain' ? head('domain', 'Domain') : head('device', 'Device / person')}
              {head('count', 'Times')}
              {head('time', 'Last time')}
              <TableHead>{view === 'domain' ? 'Asked by' : 'Most often'}</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map((g) => (
              <TableRow key={g.key}>
                <TableCell className={view === 'domain' ? 'font-mono text-xs' : 'text-xs'}>
                  {g.name}
                  {view === 'device' && g.key !== g.name && <div className="text-muted-foreground">{g.key}</div>}
                </TableCell>
                <TableCell className="tabular">{formatNumber(g.count)}</TableCell>
                <TableCell className="text-xs whitespace-nowrap text-muted-foreground tabular">{when(g.last)}</TableCell>
                <TableCell className="text-xs">
                  {g.others.slice(0, 2).join(', ')}
                  {g.others.length > 2 && ` and ${String(g.others.length - 2)} more`}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label={`Show each lookup of ${g.name}`}
                      onClick={() => {
                        setView('each');
                        setSort({ key: 'time', down: true });
                        onShow(g.key);
                      }}
                    >
                      Show each
                    </Button>
                    {view === 'domain' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => {
                          onAllow(g.key);
                        }}
                      >
                        Allow everywhere
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
