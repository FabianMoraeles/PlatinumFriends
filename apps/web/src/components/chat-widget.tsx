'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import type { ChatMessage } from '@gc/types';
import { sendChatMessageAction } from '@/app/actions/chat';
import { ChatIcon, CloseIcon, SendIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { CHAT_ASK_EVENT, type ChatAskDetail } from '@/lib/chat-events';
import { cn } from '@/lib/utils';

const SUGGESTIONS = [
  'Que juego deberia platinar despues?',
  'Cuentame como voy este mes',
  'Cual de mis juegos esta mas cerca del 100%?',
];

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, pending]);

  function send(text: string, focusUserGameId?: string) {
    const content = text.trim();
    if (!content || pending) return;

    const next = [...messages, { role: 'user', content } satisfies ChatMessage];
    setMessages(next);
    setDraft('');
    setError(null);

    startTransition(async () => {
      const result = await sendChatMessageAction(next, focusUserGameId);
      if (result.status === 'error') {
        setError(result.message ?? 'Algo salio mal. Intentalo otra vez.');
        return;
      }
      setMessages((prev) => [...prev, { role: 'assistant', content: result.reply ?? '' }]);
    });
  }

  // Un logro pendiente en /juegos/[id] dispara este evento para preguntarle a
  // Gemini como conseguirlo, sin que esa pagina (server component) necesite
  // conocer el estado del widget.
  const sendRef = useRef(send);
  sendRef.current = send;

  useEffect(() => {
    function handleAsk(event: Event) {
      const { prompt, focusUserGameId } = (event as CustomEvent<ChatAskDetail>).detail ?? {};
      if (!prompt) return;
      setOpen(true);
      sendRef.current(prompt, focusUserGameId);
    }

    window.addEventListener(CHAT_ASK_EVENT, handleAsk);
    return () => window.removeEventListener(CHAT_ASK_EVENT, handleAsk);
  }, []);

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {open && (
        <div className="mb-3 flex h-[30rem] w-[22rem] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl border border-line bg-canvas shadow-2xl">
          <header className="flex items-center justify-between border-b border-line px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink-strong">Asistente de platinos</p>
              <p className="truncate text-xs text-muted">Sabe que juegos tienes y como vas</p>
            </div>
            <button
              onClick={() => setOpen(false)}
              aria-label="Cerrar chat"
              className="shrink-0 rounded-md p-1 text-muted transition-colors hover:bg-overlay hover:text-ink"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </header>

          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {messages.length === 0 && (
              <div className="space-y-3">
                <p className="text-sm leading-relaxed text-muted">
                  Preguntame sobre tus platinos, que te falta, o que deberias jugar despues.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTIONS.map((suggestion) => (
                    <button
                      key={suggestion}
                      onClick={() => send(suggestion)}
                      className="rounded-full border border-line px-2.5 py-1 text-xs text-soft transition-colors hover:border-line-strong hover:text-ink"
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((message, index) => (
              <div
                key={index}
                className={cn(
                  'max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-relaxed',
                  message.role === 'user'
                    ? 'ml-auto bg-accent/16 text-ink'
                    : 'mr-auto bg-overlay text-ink',
                )}
              >
                {message.content}
              </div>
            ))}

            {pending && (
              <div className="mr-auto max-w-[85%] rounded-2xl bg-overlay px-3 py-2 text-sm text-muted">
                Escribiendo...
              </div>
            )}

            {error && <p className="text-xs text-danger">{error}</p>}
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              send(draft);
            }}
            className="flex items-center gap-2 border-t border-line p-3"
          >
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Escribe un mensaje..."
              autoComplete="off"
              className="h-10 w-full min-w-0 rounded-field border border-line bg-canvas/60 px-3 text-sm text-ink placeholder:text-muted/70 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
            />
            <Button type="submit" size="sm" disabled={pending || !draft.trim()} aria-label="Enviar">
              <SendIcon className="h-4 w-4" />
            </Button>
          </form>
        </div>
      )}

      <button
        onClick={() => setOpen((value) => !value)}
        aria-label={open ? 'Cerrar chat' : 'Abrir chat'}
        className="grid h-14 w-14 place-items-center rounded-full bg-accent text-accent-ink shadow-[0_12px_32px_-12px_var(--gc-accent)] transition-transform hover:scale-105 active:scale-95"
      >
        {open ? <CloseIcon className="h-5 w-5" /> : <ChatIcon className="h-5 w-5" />}
      </button>
    </div>
  );
}
