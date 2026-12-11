import Link from 'next/link';
import type { PlatformSlug, UserGameFilters } from '@gc/types';
import { FilterGroup } from '@/components/filter-group';
import { GameCard } from '@/components/game-card';
import { Pager } from '@/components/pager';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { api } from '@/lib/api';
import { requireUser } from '@/lib/session';

export const metadata = { title: 'Mis juegos' };

const PAGE_SIZE = 40;

const FILTERS = [
  { key: 'todos', label: 'Todos' },
  { key: 'completados', label: 'Completados' },
  { key: 'pendientes', label: 'En curso' },
] as const;

const SORTS = [
  { key: 'recent', label: 'Recientes' },
  { key: 'playtime', label: 'Mas jugados' },
  { key: 'completion', label: 'Mas avanzados' },
  { key: 'name', label: 'A-Z' },
] as const;

interface PageProps {
  searchParams: Promise<{
    filtro?: string;
    plataforma?: string;
    orden?: string;
    q?: string;
    pagina?: string;
  }>;
}

export default async function GamesPage({ searchParams }: PageProps) {
  const { user, accessToken } = await requireUser();
  const params = await searchParams;
  const currentPage = Math.max(Number(params.pagina) || 1, 1);

  const filters: UserGameFilters = {
    completed:
      params.filtro === 'completados' ? true : params.filtro === 'pendientes' ? false : undefined,
    platform: params.plataforma as PlatformSlug | undefined,
    sort: (params.orden as UserGameFilters['sort']) ?? 'recent',
    q: params.q,
    limit: PAGE_SIZE,
    page: currentPage,
  };

  const [page, stats] = await Promise.all([
    api.myGames(accessToken, filters),
    api.publicStats(user.username),
  ]);

  // De toda la biblioteca y no de los juegos a la vista: si no, al filtrar por
  // una plataforma desaparecerian las demas y no habria forma de volver.
  const owned = stats?.byPlatform ?? [];
  const totalPages = Math.max(Math.ceil(page.total / page.pageSize), 1);

  function hrefForPage(target: number): string {
    const next = new URLSearchParams(
      Object.entries(params).filter(([key, value]) => Boolean(value) && key !== 'pagina') as [
        string,
        string,
      ][],
    );
    if (target > 1) {
      next.set('pagina', String(target));
    }
    return `/juegos${next.size ? `?${next}` : ''}`;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-ink-strong">Mis juegos</h1>
          <p className="numeric text-sm text-muted">
            {page.total} {page.total === 1 ? 'juego' : 'juegos'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link href="/settings/integrations">
            <Button variant="ghost" size="sm">
              Sincronizar
            </Button>
          </Link>
          <Link href="/juegos/nuevo">
            <Button size="sm">Anadir juego</Button>
          </Link>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-line pb-4">
        <FilterGroup
          path="/juegos"
          label="Estado"
          options={FILTERS.map((f) => ({ key: f.key, label: f.label }))}
          active={params.filtro ?? 'todos'}
          param="filtro"
          params={params}
        />

        {owned.length > 1 && (
          <FilterGroup
            path="/juegos"
            label="Plataforma"
            options={[
              { key: '', label: 'Todas' },
              ...owned.map(({ platform, name }) => ({ key: platform, label: name })),
            ]}
            active={params.plataforma ?? ''}
            param="plataforma"
            params={params}
          />
        )}

        <FilterGroup
          path="/juegos"
          label="Orden"
          options={SORTS.map((s) => ({ key: s.key, label: s.label }))}
          active={params.orden ?? 'recent'}
          param="orden"
          params={params}
        />
      </div>

      {page.items.length === 0 ? (
        <EmptyState hasFilters={Boolean(params.filtro || params.plataforma || params.q)} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {page.items.map((userGame) => (
              <GameCard key={userGame.id} userGame={userGame} />
            ))}
          </div>

          <Pager page={currentPage} totalPages={totalPages} hrefForPage={hrefForPage} />
        </>
      )}
    </div>
  );
}

function EmptyState({ hasFilters }: { hasFilters: boolean }) {
  return (
    <Card>
      <CardContent className="space-y-4 px-6 py-14 text-center">
        {hasFilters ? (
          <>
            <p className="text-sm text-muted">Ningun juego encaja con esos filtros.</p>
            <Link href="/juegos">
              <Button variant="outline" size="sm">
                Quitar filtros
              </Button>
            </Link>
          </>
        ) : (
          <>
            <Badge tone="accent" className="mx-auto w-fit">
              Tu biblioteca esta vacia
            </Badge>
            <p className="mx-auto max-w-sm text-sm leading-relaxed text-muted">
              Vincula Steam o PlayStation para importar tu biblioteca de golpe, o anade juegos a
              mano.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <Link href="/settings/integrations">
                <Button size="sm">
                  Vincular una cuenta
                </Button>
              </Link>
              <Link href="/juegos/nuevo">
                <Button variant="outline" size="sm">
                  Anadir a mano
                </Button>
              </Link>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
