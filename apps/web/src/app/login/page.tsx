import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { SignInWithDiscord } from '@/components/auth-buttons';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getCurrentUser } from '@/lib/session';

export const metadata = { title: 'Entrar' };

/** Codigos de error que Auth.js devuelve en la query string. */
const errorMessages: Record<string, string> = {
  Configuration:
    'La aplicacion no esta bien configurada. Revisa las credenciales de Discord en el archivo .env.',
  AccessDenied: 'Cancelaste la autorizacion en Discord.',
  Verification: 'El enlace de acceso ya no es valido. Intentalo de nuevo.',
  Callback:
    'No pudimos crear tu perfil. Comprueba que el backend este levantado e intentalo otra vez.',
  OAuthAccountNotLinked: 'Esa cuenta de Discord ya esta vinculada a otro perfil.',
  OAuthCallbackError:
    'Discord rechazo la redireccion. Revisa que la URL de callback este registrada en tu aplicacion.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  // Igual que la landing: manda el perfil real, no la cookie.
  const user = await getCurrentUser();
  if (user) {
    redirect('/dashboard');
  }

  // Hay cookie pero no hay perfil detras: la sesion quedo huerfana.
  const session = await auth();
  const staleSession = Boolean(session?.userId);

  const { error } = await searchParams;
  const message = error ? (errorMessages[error] ?? 'No se pudo iniciar sesion.') : null;

  return (
    <div className="mx-auto max-w-md pt-4 sm:pt-10">
      <Card>
        <CardHeader className="pt-7">
          <CardTitle className="text-lg">Entrar en Game Circle</CardTitle>
          <CardDescription>
            Usamos Discord como forma de acceso. Si es tu primera vez, creamos tu perfil
            automaticamente.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {!message && staleSession && (
            <p
              role="status"
              className="rounded-field border border-caution/35 bg-caution/10 px-3.5 py-2.5 text-sm leading-relaxed text-caution"
            >
              Tu sesion anterior ya no es valida. Vuelve a entrar con Discord.
            </p>
          )}

          {message && (
            <p
              role="alert"
              className="rounded-field border border-danger/35 bg-danger/10 px-3.5 py-2.5 text-sm leading-relaxed text-danger"
            >
              {message}
            </p>
          )}

          <SignInWithDiscord />

          <div className="border-t border-line pt-4">
            <p className="text-xs leading-relaxed text-muted">
              Tu cuenta de Game Circle es independiente de tus cuentas de Steam, PlayStation o Xbox.
              Esas se vinculan despues, cuando quieras importar tus juegos.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
