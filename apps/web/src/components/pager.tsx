import Link from 'next/link';
import { cn } from '@/lib/utils';

/**
 * Paginado numerado, sin JS: cada numero es un Link a `?pagina=N`, el server
 * component vuelve a pedir esa pagina y renderiza de cero. Con muchas
 * paginas, se acorta a un rango alrededor de la actual mas primera/ultima.
 */
export function Pager({
  page,
  totalPages,
  hrefForPage,
}: {
  page: number;
  totalPages: number;
  hrefForPage: (page: number) => string;
}) {
  if (totalPages <= 1) return null;

  const items = pageWindow(page, totalPages);

  return (
    <nav className="flex flex-wrap items-center justify-center gap-1 pt-2" aria-label="Paginacion">
      <PageLink disabled={page <= 1} href={hrefForPage(Math.max(page - 1, 1))}>
        Anterior
      </PageLink>

      {items.map((item, index) =>
        item === 'gap' ? (
          <span key={`gap-${index}`} className="px-2 text-sm text-muted">
            &hellip;
          </span>
        ) : (
          <Link
            key={item}
            href={hrefForPage(item)}
            aria-current={item === page ? 'page' : undefined}
            className={cn(
              'numeric min-w-8 rounded-field px-2.5 py-1.5 text-center text-sm transition-colors',
              item === page
                ? 'bg-accent/16 font-medium text-accent-dim'
                : 'text-muted hover:bg-overlay hover:text-ink',
            )}
          >
            {item}
          </Link>
        ),
      )}

      <PageLink
        disabled={page >= totalPages}
        href={hrefForPage(Math.min(page + 1, totalPages))}
      >
        Siguiente
      </PageLink>
    </nav>
  );
}

function PageLink({
  href,
  disabled,
  children,
}: {
  href: string;
  disabled: boolean;
  children: React.ReactNode;
}) {
  if (disabled) {
    return <span className="rounded-field px-2.5 py-1.5 text-sm text-muted/40">{children}</span>;
  }

  return (
    <Link href={href} className="rounded-field px-2.5 py-1.5 text-sm text-muted transition-colors hover:bg-overlay hover:text-ink">
      {children}
    </Link>
  );
}

/** Primera, ultima, y un par alrededor de la actual; el resto se resume en "...". */
function pageWindow(page: number, totalPages: number): Array<number | 'gap'> {
  const pages = new Set<number>([1, totalPages, page - 1, page, page + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);

  const result: Array<number | 'gap'> = [];
  for (let i = 0; i < sorted.length; i += 1) {
    if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
      result.push('gap');
    }
    result.push(sorted[i]);
  }
  return result;
}
