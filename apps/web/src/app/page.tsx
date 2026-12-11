import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SignInWithDiscord } from '@/components/auth-buttons';
import { LayersIcon, MedalIcon, UsersIcon } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { getCurrentUser } from '@/lib/session';

const features = [
  {
    icon: LayersIcon,
    title: 'Todo tu progreso junto',
    body: 'Steam, PlayStation, Xbox y Nintendo en un solo perfil, tanto si los datos llegan por API como si los registras a mano.',
  },
  {
    icon: MedalIcon,
    title: 'Completados de verdad',
    body: 'Platino, 100% de logros o tu propio criterio. Cada plataforma tiene su forma de decir que lo terminaste.',
  },
  {
    icon: UsersIcon,
    title: 'Tu circulo',
    body: 'Compara horas, logros y completados con tus amigos. Sin ruido, sin rankings de desconocidos.',
  },
];

export default async function HomePage() {
  // Se decide con el perfil real, no con la cookie: si la sesion apunta a un
  // usuario que ya no existe, hay que dejar entrar al login en vez de rebotar
  // entre las dos paginas.
  const user = await getCurrentUser();
  if (user) {
    redirect('/dashboard');
  }

  return (
    <div className="space-y-20">
      <section className="mx-auto flex max-w-2xl flex-col items-center gap-6 text-center">
        <Badge tone="accent">Game Completion Circle</Badge>

        <h1 className="text-balance text-4xl font-semibold leading-[1.08] text-ink-strong sm:text-[3.25rem]">
          Tu backlog, tus platinos y tus amigos
          <span className="text-accent"> en el mismo sitio.</span>
        </h1>

        <p className="max-w-xl text-[0.9375rem] leading-relaxed text-soft">
          Crea tu perfil con Discord en un par de clics y lleva la cuenta de lo que completas en cada
          plataforma.
        </p>

        <div className="w-full max-w-xs pt-2">
          <SignInWithDiscord label="Crear mi perfil con Discord" />
        </div>

        <p className="text-xs text-muted">
          Solo pedimos tu nombre, avatar y correo de Discord. Nada mas.
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {features.map(({ icon: Icon, title, body }) => (
          <Card key={title} className="transition-colors hover:border-line-strong">
            <CardContent className="space-y-3 p-6 pt-6">
              <span className="grid h-9 w-9 place-items-center rounded-[0.625rem] bg-accent/12 text-accent ring-1 ring-inset ring-accent/20">
                <Icon className="h-[1.125rem] w-[1.125rem]" />
              </span>
              <h2 className="text-sm font-semibold text-ink-strong">{title}</h2>
              <p className="text-sm leading-relaxed text-muted">{body}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="mx-auto max-w-2xl space-y-5 text-center">
        <p className="text-sm leading-relaxed text-muted">
          Tu cuenta de Game Circle es independiente de tus cuentas de Steam, PlayStation o Xbox. Esas
          se vinculan despues, cuando quieras importar tus juegos.
        </p>
        <p className="text-sm text-muted">
          Ya tienes cuenta?{' '}
          <Link
            href="/login"
            className="text-accent-dim underline decoration-accent/30 underline-offset-4 transition-colors hover:text-accent"
          >
            Inicia sesion
          </Link>
        </p>
      </section>
    </div>
  );
}
