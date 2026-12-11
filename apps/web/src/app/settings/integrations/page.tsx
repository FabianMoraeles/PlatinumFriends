import Link from 'next/link';
import { ArrowLeftIcon, PLATFORM_ICONS } from '@/components/icons';
import { PlaystationPanel } from '@/components/playstation-panel';
import { SteamPanel } from '@/components/steam-panel';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
import { requireUser } from '@/lib/session';

export const metadata = { title: 'Plataformas' };

const pending = [
  { key: 'xbox', name: 'Xbox', note: 'Registro manual por ahora' },
  { key: 'nintendo', name: 'Nintendo', note: 'Tu defines que es completarlo' },
] as const;

export default async function IntegrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ steam?: string }>;
}) {
  const { accessToken } = await requireUser();
  const [connection, playstation, { steam }] = await Promise.all([
    api.steamStatus(accessToken),
    api.playstationStatus(accessToken),
    searchParams,
  ]);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-ink"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        Volver al perfil
      </Link>

      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-ink-strong">Plataformas</h1>
        <p className="text-sm leading-relaxed text-muted">
          Tu cuenta de Game Circle es independiente de estas. Vincular una solo sirve para traer
          tus datos.
        </p>
      </div>

      <SteamPanel connection={connection} notice={steam} />

      <PlaystationPanel connection={playstation} />

      <Card>
        <CardHeader>
          <CardTitle>Otras consolas</CardTitle>
          <CardDescription>
            De momento sus juegos se registran a mano.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {pending.map(({ key, name, note }) => {
            const Icon = PLATFORM_ICONS[key];
            return (
              <div
                key={key}
                className="flex items-center justify-between rounded-field border border-dashed border-line px-3.5 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Icon className="h-[1.125rem] w-[1.125rem] shrink-0 text-muted/70" />
                  <div className="min-w-0 text-sm">
                    <p className="truncate font-medium text-soft">{name}</p>
                    <p className="truncate text-xs text-muted">{note}</p>
                  </div>
                </div>
                <Badge tone="outline">Manual</Badge>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
