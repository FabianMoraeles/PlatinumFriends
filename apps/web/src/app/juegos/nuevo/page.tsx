import Link from 'next/link';
import { AddGameForm } from '@/components/add-game-form';
import { ArrowLeftIcon } from '@/components/icons';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
import { requireUser } from '@/lib/session';

export const metadata = { title: 'Anadir juego' };

export default async function NewGamePage() {
  await requireUser();
  const platforms = await api.platforms();

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <Link
        href="/juegos"
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-ink"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        Mis juegos
      </Link>

      <Card>
        <CardHeader className="pt-7">
          <CardTitle className="text-lg">Anadir un juego</CardTitle>
          <CardDescription>
            Para lo de Xbox, Nintendo y otras plataformas. Lo de Steam y PlayStation llega solo al
            sincronizar.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <AddGameForm platforms={platforms} />
        </CardContent>
      </Card>
    </div>
  );
}
