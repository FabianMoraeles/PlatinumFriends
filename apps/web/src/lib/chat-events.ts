/**
 * Puente minimo entre paginas server-rendered (como el detalle de un juego) y
 * el widget de chat, que vive montado aparte en el layout raiz. Sin un store
 * global de por medio: un evento de navegador basta para esto.
 */
export const CHAT_ASK_EVENT = 'gc:chat-ask';

export interface ChatAskDetail {
  prompt: string;
  /** El juego exacto sobre el que se pregunta, para que el chat lo incluya en
   * su contexto aunque no entre en los resumenes generales (ej. uno recien
   * agregado, todavia lejos del 100%). */
  focusUserGameId?: string;
}

export function askChat(prompt: string, focusUserGameId?: string): void {
  window.dispatchEvent(
    new CustomEvent<ChatAskDetail>(CHAT_ASK_EVENT, { detail: { prompt, focusUserGameId } }),
  );
}
