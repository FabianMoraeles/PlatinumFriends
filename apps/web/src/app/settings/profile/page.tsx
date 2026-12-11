import Link from 'next/link';
import { updateProfileAction } from '@/app/actions/profile';
import { ArrowLeftIcon } from '@/components/icons';
import { ProfileForm } from '@/components/profile-form';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireUser } from '@/lib/session';

export const metadata = { title: 'Editar perfil' };

export default async function ProfileSettingsPage() {
  const { user } = await requireUser();

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-ink"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        Volver al perfil
      </Link>

      <Card>
        <CardHeader className="pt-7">
          <CardTitle className="text-lg">Editar perfil</CardTitle>
          <CardDescription>
            Cambiar tu username tambien cambia la direccion publica de tu perfil.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <ProfileForm
            action={updateProfileAction}
            submitLabel="Guardar cambios"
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
