import type { SyncStatus } from '@gc/types';
import { CheckIcon, TrophyIcon } from '@/components/icons';
import type { SyncState } from '@/lib/sync-state';
import { formatDate, formatNumber } from '@/lib/utils';

/** Piezas que comparten los paneles de Steam y PlayStation. */

const SYNC_STATUS_LABEL: Record<SyncStatus, string> = {
  OK: 'Correcta',
  PARTIAL: 'Parcial',
  FAILED: 'Fallida',
  RUNNING: 'En curso',
};

export function SyncFacts({
  importedGames,
  lastSyncAt,
  lastSyncStatus,
}: {
  importedGames: number;
  lastSyncAt: string | null;
  lastSyncStatus: SyncStatus | null;
}) {
  return (
    <dl className="grid grid-cols-3 gap-3 text-sm">
      <Field label="Juegos" value={formatNumber(importedGames)} />
      <Field label="Ultima sync" value={lastSyncAt ? formatDate(lastSyncAt) : 'Nunca'} />
      <Field label="Estado" value={lastSyncStatus ? SYNC_STATUS_LABEL[lastSyncStatus] : '-'} />
    </dl>
  );
}

export function SyncReport({ sync }: { sync: SyncState }) {
  const completed = sync.result?.newlyCompleted ?? [];

  return (
    <div
      role="status"
      className={
        sync.status === 'error'
          ? 'space-y-2 rounded-field border border-caution/35 bg-caution/10 px-3.5 py-3 text-sm text-caution'
          : 'space-y-2 rounded-field border border-positive/35 bg-positive/10 px-3.5 py-3 text-sm text-positive'
      }
    >
      <p className="flex items-start gap-2">
        {sync.status !== 'error' && <CheckIcon className="mt-0.5 h-4 w-4 shrink-0" />}
        <span>{sync.message}</span>
      </p>

      {completed.length > 0 && (
        <ul className="space-y-1 pl-6">
          {completed.map((name) => (
            <li key={name} className="flex items-center gap-1.5 text-platinum">
              <TrophyIcon className="h-3.5 w-3.5 shrink-0" />
              {name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="truncate font-medium text-ink">{value}</dd>
    </div>
  );
}
