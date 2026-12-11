import Link from 'next/link';
import type { ActivityEvent } from '@gc/types';
import { CheckIcon, MedalIcon, SparkIcon, TargetIcon, TrophyIcon, UsersIcon } from '@/components/icons';
import { Avatar } from '@/components/ui/avatar';
import { formatRelative } from '@/lib/utils';

/**
 * El backend guarda eventos estructurados y el texto se compone aqui
 * (seccion 15). Cambiar la redaccion no obliga a migrar nada.
 */
const ICONS = {
  PROFILE_CREATED: SparkIcon,
  GAME_STARTED: SparkIcon,
  GAME_COMPLETED: TrophyIcon,
  ACHIEVEMENT_UNLOCKED: MedalIcon,
  GOAL_CREATED: TargetIcon,
  GOAL_COMPLETED: CheckIcon,
  PLATINUM_EARNED: TrophyIcon,
} as const;

function describe(event: ActivityEvent, isMe: boolean): React.ReactNode {
  const name = isMe ? 'Has' : `${event.user.displayName} ha`;
  const game = typeof event.metadata?.gameName === 'string' ? event.metadata.gameName : null;
  const game100 = event.metadata?.completionType === 'PLATFORM_100_PERCENT';

  switch (event.type) {
    case 'GAME_COMPLETED':
      return (
        <>
          {name} completado <Strong>{game ?? 'un juego'}</Strong>
          {game100 ? ' al 100%' : ''}
        </>
      );
    case 'GAME_STARTED':
      return (
        <>
          {name} anadido <Strong>{game ?? 'un juego'}</Strong>
        </>
      );
    case 'GOAL_CREATED':
      return (
        <>
          {name} puesto una meta con <Strong>{game ?? 'un juego'}</Strong>
        </>
      );
    case 'GOAL_COMPLETED':
      return (
        <>
          {name} cumplido su meta con <Strong>{game ?? 'un juego'}</Strong>
        </>
      );
    case 'ACHIEVEMENT_UNLOCKED':
      return (
        <>
          {name} desbloqueado un logro en <Strong>{game ?? 'un juego'}</Strong>
        </>
      );
    default:
      return <>{isMe ? 'Creaste tu perfil' : `${event.user.displayName} se unio a Game Circle`}</>;
  }
}

function Strong({ children }: { children: React.ReactNode }) {
  return <span className="font-medium text-ink">{children}</span>;
}

export function ActivityFeed({
  events,
  currentUserId,
}: {
  events: ActivityEvent[];
  currentUserId?: string;
}) {
  if (events.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center">
        <UsersIcon className="h-5 w-5 text-muted/60" />
        <p className="max-w-xs text-sm leading-relaxed text-muted">
          Aqui apareceran los completados de tu circulo. Anade a algun amigo para que esto cobre
          vida.
        </p>
        <Link
          href="/circulo"
          className="text-sm text-accent-dim underline decoration-accent/30 underline-offset-4 hover:text-accent"
        >
          Buscar amigos
        </Link>
      </div>
    );
  }

  return (
    <ol className="space-y-1">
      {events.map((event) => {
        const Icon = ICONS[event.type] ?? SparkIcon;
        const isMe = event.user.id === currentUserId;

        return (
          <li key={event.id} className="flex items-start gap-3 rounded-field px-1 py-2.5">
            <span className="relative shrink-0">
              <Avatar src={event.user.avatarUrl} name={event.user.displayName} size={32} />
              <span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-full bg-raised ring-1 ring-line">
                <Icon className="h-2.5 w-2.5 text-accent" />
              </span>
            </span>

            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-sm leading-snug text-muted">{describe(event, isMe)}</p>
              <p className="numeric pt-0.5 text-xs text-muted/70">
                {formatRelative(event.createdAt)}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
