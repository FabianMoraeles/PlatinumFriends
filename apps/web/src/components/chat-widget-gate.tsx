import { ChatWidget } from '@/components/chat-widget';
import { getCurrentUser } from '@/lib/session';

/** Solo tiene sentido con un perfil real detras: necesita datos y un token. */
export async function ChatWidgetGate() {
  const user = await getCurrentUser();
  if (!user?.onboarded) return null;

  return <ChatWidget />;
}
