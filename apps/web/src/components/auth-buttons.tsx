import { signInWithDiscord, signOutAction } from '@/app/actions/auth';
import { DiscordIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { isDiscordConfigured } from '@/lib/env';
import { cn } from '@/lib/utils';

/**
 * Si la aplicacion de Discord todavia no esta configurada, mostramos que hace
 * falta en vez de un boton que solo puede fallar.
 */
export function SignInWithDiscord({
  label = 'Continuar con Discord',
  className,
}: {
  label?: string;
  className?: string;
}) {
  if (!isDiscordConfigured()) {
    return <DiscordSetupNotice />;
  }

  return (
    <form action={signInWithDiscord}>
      <Button type="submit" size="lg" className={cn('w-full', className)}>
        <DiscordIcon className="h-[1.125rem] w-[1.125rem]" />
        {label}
      </Button>
    </form>
  );
}

function DiscordSetupNotice() {
  return (
    <div className="space-y-3 rounded-field border border-caution/35 bg-caution/10 p-4 text-left">
      <p className="flex items-center gap-2 text-sm font-medium text-caution">
        <DiscordIcon className="h-4 w-4" />
        Falta conectar la aplicacion de Discord
      </p>
      <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-caution/85">
        <li>
          Crea una aplicacion en{' '}
          <a
            href="https://discord.com/developers/applications"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4"
          >
            discord.com/developers/applications
          </a>
          .
        </li>
        <li>
          En <span className="font-medium">OAuth2 &rarr; Redirects</span>, anade{' '}
          <Code>http://localhost:3000/api/auth/callback/discord</Code>.
        </li>
        <li>
          Copia el Client ID y el Client Secret a <Code>AUTH_DISCORD_ID</Code> y{' '}
          <Code>AUTH_DISCORD_SECRET</Code> en el <Code>.env</Code> de la raiz.
        </li>
        <li>Reinicia el servidor de desarrollo.</li>
      </ol>
    </div>
  );
}

function Code({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded bg-canvas/70 px-1 py-0.5 font-mono text-[0.6875rem] text-caution">
      {children}
    </code>
  );
}

export function SignOutButton() {
  return (
    <form action={signOutAction}>
      <Button type="submit" variant="ghost" size="sm">
        Salir
      </Button>
    </form>
  );
}
