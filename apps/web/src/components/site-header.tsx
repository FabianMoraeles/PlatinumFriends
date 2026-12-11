import Link from 'next/link';
import { Avatar } from '@/components/ui/avatar';
import { getCurrentUser } from '@/lib/session';

const NAV = [
  { href: '/dashboard', label: 'Perfil' },
  { href: '/juegos', label: 'Juegos' },
  { href: '/estadisticas', label: 'Estadisticas' },
  { href: '/metas', label: 'Metas' },
  { href: '/circulo', label: 'Circulo' },
  { href: '/adivina', label: 'Adivina' },
];

export async function SiteHeader() {
  const user = await getCurrentUser();
  const signedIn = Boolean(user?.onboarded);

  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-canvas/70 backdrop-blur-xl">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-6 px-6">
        <Link
          href={signedIn ? '/dashboard' : '/'}
          className="group flex shrink-0 items-center gap-2.5 rounded-md text-sm font-semibold tracking-tight text-ink"
        >
          <Mark />
          <span className="hidden sm:inline">Game Circle</span>
        </Link>

        {signedIn && (
          <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="shrink-0 rounded-md px-2.5 py-1.5 text-sm text-muted transition-colors hover:bg-overlay hover:text-ink"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-2">
          {signedIn && user ? (
            <Link href="/settings/profile" aria-label="Ajustes de perfil">
              <Avatar src={user.avatarUrl} name={user.displayName} size={30} />
            </Link>
          ) : (
            <Link
              href="/login"
              className="rounded-md px-2 py-1 text-sm text-muted transition-colors hover:text-ink"
            >
              Entrar
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

/** Marca: un anillo partido, el "circulo" del nombre. */
function Mark() {
  return (
    <span className="grid h-7 w-7 place-items-center rounded-[0.5rem] bg-accent/14 ring-1 ring-inset ring-accent/25 transition-colors group-hover:bg-accent/20">
      <svg viewBox="0 0 24 24" className="h-4 w-4 text-accent" aria-hidden="true">
        <path
          d="M12 3.5a8.5 8.5 0 1 1-6.01 2.49"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="12" cy="12" r="2.6" fill="currentColor" />
      </svg>
    </span>
  );
}
