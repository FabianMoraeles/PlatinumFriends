import { redirect } from 'next/navigation';
import { completeOnboardingAction } from '@/app/actions/profile';
import { DiscordIcon } from '@/components/icons';
import { ProfileForm } from '@/components/profile-form';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireUser } from '@/lib/session';

export const metadata = { title: 'Crea tu perfil' };

export default async function OnboardingPage() {
  const { user } = await requireUser();

  if (user.onboarded) {
    redirect('/dashboard');
  }

  const discord = user.identities.find((identity) => identity.provider === 'discord');

  return (
    <div className="mx-auto max-w-lg">
      <Card>
        <CardHeader className="pt-7">
          <Badge tone="accent" className="mb-1 w-fit">
            Ultimo paso
          </Badge>
          <CardTitle className="text-lg">Asi te vera tu circulo</CardTitle>
          <CardDescription>
            Hemos rellenado tu perfil con los datos de Discord. Ajusta lo que quieras: todo se puede
            cambiar despues.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          <div className="flex items-center gap-3 rounded-field border border-line bg-raised/60 p-3">
            <Avatar src={user.avatarUrl} name={user.displayName} size={40} />
            <div className="min-w-0 text-sm">
              <p className="truncate font-medium text-ink">{user.displayName}</p>
              <p className="flex items-center gap-1.5 truncate text-xs text-muted">
                <DiscordIcon className="h-3 w-3 shrink-0 text-accent" />
                {discord?.providerUsername
                  ? `Conectado como @${discord.providerUsername}`
                  : 'Conectado con Discord'}
              </p>
            </div>
          </div>

          <ProfileForm
            action={completeOnboardingAction}
            submitLabel="Crear mi perfil"
            defaultValues={{
              username: user.username,
              displayName: user.displayName,
              bio: user.bio ?? '',
              theme: user.theme,
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
