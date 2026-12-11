'use client';

import { useActionState, useState, useTransition } from 'react';
import { useFormStatus } from 'react-dom';
import type { FriendEdge } from '@gc/types';
import {
  acceptFriendAction,
  addCircleMemberAction,
  createCircleAction,
  removeFriendAction,
  requestFriendAction,
} from '@/app/actions/social';
import { CheckIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { idleState, type ActionState } from '@/lib/action-state';

type FormAction = (state: ActionState, formData: FormData) => Promise<ActionState>;

/**
 * Formulario de una sola linea.
 *
 * Cada variante se exporta como su propio componente en vez de recibir la
 * accion desde una constante: una server action que viaja empaquetada en un
 * objeto exportado desde un modulo cliente pierde su referencia y llega como
 * undefined.
 */
function InlineForm({
  action,
  name,
  placeholder,
  submitLabel,
  prefix,
}: {
  action: FormAction;
  name: string;
  placeholder: string;
  submitLabel: string;
  prefix?: string;
}) {
  const [state, formAction] = useActionState(action, idleState);

  return (
    <form action={formAction} className="space-y-2">
      <div className="flex gap-2">
        <div className="flex min-w-0 flex-1 items-center rounded-field border border-line bg-canvas/60 transition-colors focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25">
          {prefix && (
            <span className="shrink-0 select-none py-2 pl-3 text-sm text-muted">{prefix}</span>
          )}
          <input
            name={name}
            placeholder={placeholder}
            autoComplete="off"
            required
            className="h-10 w-full min-w-0 bg-transparent px-2.5 text-sm text-ink placeholder:text-muted/70 focus:outline-none"
          />
        </div>
        <SubmitButton label={submitLabel} />
      </div>

      {state.message && (
        <p
          role="status"
          className={
            state.status === 'error'
              ? 'text-xs text-danger'
              : 'flex items-center gap-1.5 text-xs text-positive'
          }
        >
          {state.status !== 'error' && <CheckIcon className="h-3 w-3" />}
          {state.message}
        </p>
      )}
    </form>
  );
}

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" disabled={pending} className="shrink-0">
      {pending ? '...' : label}
    </Button>
  );
}

export function AddFriendForm() {
  return (
    <InlineForm
      action={requestFriendAction}
      name="username"
      placeholder="username"
      submitLabel="Invitar"
      prefix="@"
    />
  );
}

export function CreateCircleForm() {
  return (
    <InlineForm
      action={createCircleAction}
      name="name"
      placeholder="Los Pibes"
      submitLabel="Crear"
    />
  );
}

export function AddCircleMemberForm({ circleId }: { circleId: string }) {
  return (
    <InlineForm
      action={addCircleMemberAction.bind(null, circleId)}
      name="username"
      placeholder="username"
      submitLabel="Anadir"
      prefix="@"
    />
  );
}

/** Aceptar, rechazar, cancelar o eliminar segun el estado de la relacion. */
export function FriendActions({ edge }: { edge: FriendEdge }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(action: () => Promise<ActionState>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.status === 'error') setError(result.message ?? 'No se pudo');
    });
  }

  const isIncoming = edge.status === 'PENDING' && !edge.outgoing;

  return (
    <div className="flex shrink-0 items-center gap-1">
      {isIncoming && (
        <Button size="sm" disabled={pending} onClick={() => run(() => acceptFriendAction(edge.id))}>
          Aceptar
        </Button>
      )}

      <Button
        variant="ghost"
        size="sm"
        className="text-muted hover:text-danger"
        disabled={pending}
        onClick={() => run(() => removeFriendAction(edge.id))}
      >
        {isIncoming ? 'Rechazar' : edge.status === 'PENDING' ? 'Cancelar' : 'Quitar'}
      </Button>

      {error && <span className="text-xs text-danger">{error}</span>}
    </div>
  );
}
