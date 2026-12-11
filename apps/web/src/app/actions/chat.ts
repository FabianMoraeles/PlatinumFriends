'use server';

import type { ChatMessage } from '@gc/types';
import { auth } from '@/auth';
import { api, ApiError } from '@/lib/api';
import type { ActionState } from '@/lib/action-state';

export interface ChatState extends ActionState {
  reply?: string;
}

/**
 * El historial vive solo en el estado del cliente (sin persistir en la base
 * de datos): el navegador manda la conversacion completa en cada mensaje.
 */
export async function sendChatMessageAction(
  messages: ChatMessage[],
  focusUserGameId?: string,
): Promise<ChatState> {
  const session = await auth();
  if (!session?.accessToken) {
    return { status: 'error', message: 'Tu sesion expiro. Recarga la pagina.' };
  }

  try {
    const { reply } = await api.chatSend(session.accessToken, messages, focusUserGameId);
    return { status: 'success', reply };
  } catch (error) {
    if (error instanceof ApiError) {
      return { status: 'error', message: error.message };
    }
    throw error;
  }
}
