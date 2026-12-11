'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * El servidor no sabe en que zona horaria esta el usuario, y sin ella un logro
 * de las nueve de la noche caeria en el dia siguiente. El navegador la deja en
 * una cookie y, si era otra, se vuelve a pedir la pagina.
 */
export function TimeZoneSync({ current }: { current: string | undefined }) {
  const router = useRouter();

  useEffect(() => {
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
    if (!timeZone || timeZone === current) return;

    document.cookie = `tz=${encodeURIComponent(timeZone)}; path=/; max-age=31536000; samesite=lax`;
    // Con las cookies bloqueadas no serviria de nada volver a pedirla.
    if (document.cookie.includes('tz=')) router.refresh();
  }, [current, router]);

  return null;
}
