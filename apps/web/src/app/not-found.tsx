import Link from 'next/link';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-20 text-center">
      <p className="numeric text-5xl font-semibold tracking-tight text-line-strong">404</p>
      <h1 className="text-xl font-semibold text-ink-strong">Aqui no hay nada</h1>
      <p className="text-sm leading-relaxed text-muted">
        Puede que el perfil no exista o que haya cambiado de username.
      </p>
      <Link href="/" className="pt-1">
        <Button variant="outline" size="sm">
          Volver al inicio
        </Button>
      </Link>
    </div>
  );
}
