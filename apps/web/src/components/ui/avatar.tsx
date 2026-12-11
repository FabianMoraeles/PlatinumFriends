import { cn, initialsOf } from '@/lib/utils';

interface AvatarProps {
  src?: string | null;
  name: string;
  size?: number;
  className?: string;
  /** Aro de acento alrededor del avatar, para el perfil propio. */
  ring?: boolean;
}

/**
 * No usa next/image a proposito: el CDN de Discord ya sirve el tamano pedido
 * y asi evitamos pasar por el optimizador para una imagen de 72px.
 */
export function Avatar({ src, name, size = 44, className, ring = false }: AvatarProps) {
  const box = { width: size, height: size };
  const shell = cn(
    'shrink-0 rounded-full bg-overlay object-cover',
    ring
      ? 'outline outline-2 outline-offset-2 outline-accent/45'
      : 'ring-1 ring-inset ring-white/10',
    className,
  );

  if (!src) {
    return (
      <div
        style={{ ...box, fontSize: Math.max(11, size * 0.36) }}
        className={cn(shell, 'flex items-center justify-center font-semibold text-soft')}
      >
        {initialsOf(name) || '?'}
      </div>
    );
  }

  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" style={box} className={shell} />;
}
