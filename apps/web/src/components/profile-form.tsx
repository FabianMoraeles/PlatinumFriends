'use client';

import { useActionState, useEffect, useState, useTransition } from 'react';
import { useFormStatus } from 'react-dom';
import { THEME_KEYS, USERNAME_MAX_LENGTH } from '@gc/types';
import { checkUsernameAction } from '@/app/actions/profile';
import { CheckIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { FieldHint, FieldLabel, Input, Textarea } from '@/components/ui/input';
import { initialProfileFormState, type ProfileFormState } from '@/lib/profile-form-state';
import { THEMES, themeStyle, type ThemeKey } from '@/lib/theme';
import { cn } from '@/lib/utils';

type Action = (state: ProfileFormState, formData: FormData) => Promise<ProfileFormState>;

interface ProfileFormProps {
  action: Action;
  submitLabel: string;
  defaultValues: {
    username: string;
    displayName: string;
    bio: string;
    theme: ThemeKey;
  };
}

type UsernameStatus =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'available' }
  | { kind: 'taken'; reason: string };

const BIO_MAX = 280;

export function ProfileForm({ action, submitLabel, defaultValues }: ProfileFormProps) {
  const [state, formAction] = useActionState(action, initialProfileFormState);
  const [username, setUsername] = useState(defaultValues.username);
  const [bioLength, setBioLength] = useState(defaultValues.bio.length);
  const [theme, setTheme] = useState<ThemeKey>(defaultValues.theme);
  const [status, setStatus] = useState<UsernameStatus>({ kind: 'idle' });
  const [, startTransition] = useTransition();

  // Previsualiza el estilo entero al vuelo (color, tipografia, esquinas...);
  // el guardado real llega al enviar el form.
  function pickTheme(key: ThemeKey) {
    setTheme(key);
    const root = document.documentElement;
    for (const [prop, value] of Object.entries(themeStyle(key))) {
      if (prop === 'colorScheme') {
        root.style.colorScheme = value as string;
      } else {
        root.style.setProperty(prop, String(value));
      }
    }
  }

  // Comprobacion en vivo del username, con una pausa para no golpear la API en
  // cada tecla.
  useEffect(() => {
    if (username === defaultValues.username || username.length < 3) {
      setStatus({ kind: 'idle' });
      return;
    }

    setStatus({ kind: 'checking' });
    const timer = setTimeout(() => {
      startTransition(async () => {
        const result = await checkUsernameAction(username);
        setStatus(
          result.available
            ? { kind: 'available' }
            : { kind: 'taken', reason: result.reason ?? 'No disponible' },
        );
      });
    }, 400);

    return () => clearTimeout(timer);
  }, [username, defaultValues.username]);

  const usernameError = state.fieldErrors?.username;
  const usernameInvalid = Boolean(usernameError) || status.kind === 'taken';

  return (
    <form action={formAction} className="space-y-5">
      <div className="space-y-2">
        <FieldLabel htmlFor="username">Username</FieldLabel>

        <div
          className="flex items-center rounded-field border border-line bg-canvas/60 transition-colors focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/25 aria-invalid:border-danger/60"
          aria-invalid={usernameInvalid}
        >
          <span className="shrink-0 select-none border-r border-line py-2 pl-3 pr-2.5 text-sm text-muted">
            /u/
          </span>
          <input
            id="username"
            name="username"
            value={username}
            onChange={(event) => setUsername(event.target.value.toLowerCase())}
            maxLength={USERNAME_MAX_LENGTH}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            required
            aria-describedby="username-help"
            className="h-10 w-full min-w-0 bg-transparent px-3 text-sm text-ink placeholder:text-muted/70 focus:outline-none"
          />
          {status.kind === 'available' && (
            <CheckIcon className="mr-3 h-4 w-4 shrink-0 text-positive" />
          )}
        </div>

        <FieldHint id="username-help">
          {usernameError ? (
            <span className="text-danger">{usernameError}</span>
          ) : status.kind === 'checking' ? (
            <span className="text-muted">Comprobando disponibilidad...</span>
          ) : status.kind === 'available' ? (
            <span className="text-positive">Disponible</span>
          ) : status.kind === 'taken' ? (
            <span className="text-danger">{status.reason}</span>
          ) : (
            'Minusculas, numeros y guion bajo. Es la direccion publica de tu perfil.'
          )}
        </FieldHint>
      </div>

      <div className="space-y-2">
        <FieldLabel htmlFor="displayName">Nombre visible</FieldLabel>
        <Input
          id="displayName"
          name="displayName"
          defaultValue={defaultValues.displayName}
          maxLength={60}
          required
          aria-invalid={Boolean(state.fieldErrors?.displayName)}
        />
        {state.fieldErrors?.displayName && (
          <FieldHint className="text-danger">{state.fieldErrors.displayName}</FieldHint>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-3">
          <FieldLabel htmlFor="bio">
            Bio <span className="font-normal text-muted">(opcional)</span>
          </FieldLabel>
          <span className="numeric text-xs text-muted">
            {bioLength}/{BIO_MAX}
          </span>
        </div>
        <Textarea
          id="bio"
          name="bio"
          defaultValue={defaultValues.bio}
          onChange={(event) => setBioLength(event.target.value.length)}
          maxLength={BIO_MAX}
          placeholder="Completista de souls-like. Sin prisa, pero sin backlog."
          aria-invalid={Boolean(state.fieldErrors?.bio)}
        />
        {state.fieldErrors?.bio && (
          <FieldHint className="text-danger">{state.fieldErrors.bio}</FieldHint>
        )}
      </div>

      <div className="space-y-2">
        <FieldLabel>Estilo de la interfaz</FieldLabel>
        <input type="hidden" name="theme" value={theme} />
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {THEME_KEYS.map((key) => {
            const t = THEMES[key];
            const selected = theme === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => pickTheme(key)}
                aria-pressed={selected}
                className={cn(
                  'flex flex-col items-start gap-2 rounded-field border p-3 text-left transition-colors',
                  selected ? 'border-accent ring-2 ring-accent/30' : 'border-line hover:border-line-strong',
                )}
                style={{ backgroundColor: t.canvas }}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: `hsl(${t.accent.h} ${t.accent.s} ${t.accent.l})` }}
                />
                <span className="text-xs font-medium" style={{ color: t.ink, fontFamily: t.fontVar }}>
                  {t.label}
                </span>
              </button>
            );
          })}
        </div>
        <FieldHint>Se aplica a toda la interfaz al guardar los cambios.</FieldHint>
        {state.fieldErrors?.theme && (
          <FieldHint className="text-danger">{state.fieldErrors.theme}</FieldHint>
        )}
      </div>

      {state.status === 'error' && state.message && (
        <p
          role="alert"
          className="rounded-field border border-danger/35 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
        >
          {state.message}
        </p>
      )}
      {state.status === 'success' && state.message && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-field border border-positive/35 bg-positive/10 px-3.5 py-2.5 text-sm text-positive"
        >
          <CheckIcon className="h-4 w-4 shrink-0" />
          {state.message}
        </p>
      )}

      <SubmitButton label={submitLabel} disabled={status.kind === 'taken'} />
    </form>
  );
}

function SubmitButton({ label, disabled }: { label: string; disabled: boolean }) {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" size="lg" className="w-full" disabled={pending || disabled}>
      {pending ? 'Guardando...' : label}
    </Button>
  );
}
