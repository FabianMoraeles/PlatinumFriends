import Link from 'next/link';
import type { CircleSummary, FriendEdge } from '@gc/types';
import { AddFriendForm, CreateCircleForm, FriendActions } from '@/components/social-forms';
import { UsersIcon } from '@/components/icons';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, SectionLabel } from '@/components/ui/card';
import { api } from '@/lib/api';
import { requireUser } from '@/lib/session';

export const metadata = { title: 'Mi circulo' };

export default async function CirclePage() {
  const { accessToken } = await requireUser();
  const [friends, circles] = await Promise.all([
    api.friends(accessToken),
    api.circles(accessToken),
  ]);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-ink-strong">Mi circulo</h1>
        <p className="text-sm text-muted">
          Amigos y grupos privados. Nada de esto es publico.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Amigos</CardTitle>
            <CardDescription>Busca por su username de Game Circle.</CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            <AddFriendForm />

            {friends.incoming.length > 0 && (
              <section className="space-y-2">
                <SectionLabel>Te han invitado</SectionLabel>
                {friends.incoming.map((edge) => (
                  <FriendRow key={edge.id} edge={edge} />
                ))}
              </section>
            )}

            {friends.outgoing.length > 0 && (
              <section className="space-y-2">
                <SectionLabel>Enviadas</SectionLabel>
                {friends.outgoing.map((edge) => (
                  <FriendRow key={edge.id} edge={edge} />
                ))}
              </section>
            )}

            <section className="space-y-2">
              <SectionLabel>
                Amigos <span className="numeric ml-1 text-muted/70">{friends.friends.length}</span>
              </SectionLabel>

              {friends.friends.length === 0 ? (
                <p className="text-sm leading-relaxed text-muted">
                  Todavia no tienes a nadie. Pidele su username a un amigo que ya haya entrado.
                </p>
              ) : (
                friends.friends.map((edge) => <FriendRow key={edge.id} edge={edge} />)
              )}
            </section>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Circulos</CardTitle>
            <CardDescription>
              Grupos privados con su propio ranking. Solo los miembros los ven.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            <CreateCircleForm />

            {circles.length === 0 ? (
              <p className="text-sm leading-relaxed text-muted">
                Crea uno para tu grupo de siempre y compara vuestros completados.
              </p>
            ) : (
              <div className="space-y-2">
                {circles.map((circle) => (
                  <CircleRow key={circle.id} circle={circle} />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function FriendRow({ edge }: { edge: FriendEdge }) {
  return (
    <div className="flex items-center gap-3 rounded-field border border-line px-3 py-2.5">
      <Avatar src={edge.user.avatarUrl} name={edge.user.displayName} size={34} />

      <Link href={`/u/${edge.user.username}`} className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">{edge.user.displayName}</p>
        <p className="truncate text-xs text-muted">@{edge.user.username}</p>
      </Link>

      {edge.status === 'ACCEPTED' && (
        <Link href={`/comparar/${edge.user.username}`} className="shrink-0">
          <Button variant="ghost" size="sm">
            Comparar
          </Button>
        </Link>
      )}

      <FriendActions edge={edge} />
    </div>
  );
}

function CircleRow({ circle }: { circle: CircleSummary }) {
  return (
    <Link
      href={`/circulo/${circle.id}`}
      className="flex items-center gap-3 rounded-field border border-line px-3 py-2.5 transition-colors hover:border-line-strong"
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-field bg-accent/12 text-accent">
        <UsersIcon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ink">{circle.name}</p>
        <p className="numeric truncate text-xs text-muted">
          {circle.memberCount} {circle.memberCount === 1 ? 'miembro' : 'miembros'}
        </p>
      </div>
      {circle.role === 'OWNER' && <Badge tone="outline">Tuyo</Badge>}
    </Link>
  );
}
