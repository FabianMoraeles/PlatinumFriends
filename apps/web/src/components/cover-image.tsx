'use client';

import { useCallback, useState, type ReactNode } from 'react';

/** Portada de un juego. Si no hay o no carga, muestra `fallback` y no una imagen rota. */
export function CoverImage({
  src,
  className,
  fallback = null,
}: {
  src: string | null;
  className?: string;
  fallback?: ReactNode;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  // La imagen viene en el HTML del servidor y puede fallar antes de que React
  // este escuchando onError, asi que tambien se mira al montarla.
  const checkOnMount = useCallback(
    (image: HTMLImageElement | null) => {
      if (image?.complete && image.naturalWidth === 0) setFailedSrc(src);
    },
    [src],
  );

  if (!src || failedSrc === src) return fallback;

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={checkOnMount}
      src={src}
      alt=""
      loading="lazy"
      className={className}
      onError={() => setFailedSrc(src)}
    />
  );
}
