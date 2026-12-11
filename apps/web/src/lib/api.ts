import type {
  ActivityEvent,
  ChatMessage,
  CircleDetail,
  CircleSummary,
  ComparisonResult,
  CreateGoalPayload,
  CreateUserGamePayload,
  CurrentUser,
  FriendEdge,
  FriendsOverview,
  GamedleGuessResult,
  GamedleState,
  GameSummary,
  Goal,
  InsightsFilters,
  OAuthProfilePayload,
  Paginated,
  Platform,
  PublicUser,
  Rankings,
  RankingMetric,
  SessionGrant,
  PlaystationChallenge,
  PlaystationConnection,
  SteamConnection,
  SteamTrackGameResult,
  SyncablePlatform,
  SyncProgress,
  UpdateGoalPayload,
  UpdateProfilePayload,
  UpdateUserGamePayload,
  UserGameDetail,
  UserGameFilters,
  UserGameSummary,
  UserInsights,
  UsernameAvailability,
  UserStats,
} from '@gc/types';
import { serverEnv } from './env';

/**
 * Unico punto por el que Next.js habla con el backend NestJS.
 * Se ejecuta siempre en el servidor: el token y el secreto interno no salen
 * nunca hacia el navegador.
 */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Access token del usuario (endpoints publicos de la API). */
  token?: string;
  /** Marca las llamadas server-to-server protegidas por el secreto interno. */
  internal?: boolean;
  searchParams?: Record<string, string | number | boolean | undefined>;
  /** Para lo que se sabe que tarda mas o menos de lo normal. */
  timeoutMs?: number;
};

const READ_TIMEOUT_MS = 15_000;
/**
 * Las paginas no llegan hasta aqui con la API dormida (ver `proxy.ts`), pero una
 * accion si: alguien vuelve a una pestana que dejo abierta y pulsa un boton.
 * Despertar le cuesta cerca de un minuto.
 */
const WRITE_TIMEOUT_MS = 75_000;

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const env = serverEnv();
  const method = options.method ?? 'GET';
  const url = new URL(`${env.API_URL}${path}`);

  for (const [key, value] of Object.entries(options.searchParams ?? {})) {
    if (value !== undefined && value !== '') {
      url.searchParams.set(key, String(value));
    }
  }

  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (options.token) {
    headers.authorization = `Bearer ${options.token}`;
  }
  if (options.internal) {
    headers['x-internal-secret'] = env.INTERNAL_API_SECRET;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: 'no-store',
      signal: AbortSignal.timeout(options.timeoutMs ?? (method === 'GET' ? READ_TIMEOUT_MS : WRITE_TIMEOUT_MS)),
    });
  } catch (error) {
    // La direccion es para quien mira los registros, no para la pantalla.
    console.error(`La API no contesto en ${method} ${env.API_URL}${path}: ${String(error)}`);
    throw new ApiError(503, 'El servidor no contesta. Espera un minuto y vuelve a intentarlo.');
  }

  if (!response.ok) {
    throw new ApiError(response.status, await readErrorMessage(response));
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: string | string[] };
    if (Array.isArray(body.message)) return body.message.join(', ');
    if (body.message) return body.message;
  } catch {
    // cuerpo no-JSON: caemos al texto generico
  }
  return `La API respondio ${response.status}`;
}

async function orNull<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return null;
    }
    throw error;
  }
}

export const api = {
  // -------------------------------------------------------------------------
  // Sesion y perfil
  // -------------------------------------------------------------------------

  /** Crea o recupera la cuenta de Game Circle asociada a un login de Discord. */
  loginWithOAuth(payload: OAuthProfilePayload) {
    return request<SessionGrant>('/auth/oauth', {
      method: 'POST',
      body: payload,
      internal: true,
    });
  },

  /** Reemite el access token sin volver a pasar por Discord. */
  refreshSession(userId: string) {
    return request<SessionGrant>('/auth/refresh', {
      method: 'POST',
      body: { userId },
      internal: true,
    });
  },

  me(token: string) {
    return request<CurrentUser>('/users/me', { token });
  },

  updateProfile(token: string, payload: UpdateProfilePayload) {
    return request<CurrentUser>('/users/me', { method: 'PATCH', body: payload, token });
  },

  checkUsername(token: string, username: string) {
    return request<UsernameAvailability>('/users/username-available', {
      token,
      searchParams: { username },
    });
  },

  publicProfile(username: string) {
    return orNull(request<PublicUser>(`/users/${encodeURIComponent(username)}`));
  },

  insights(token: string, filters: InsightsFilters) {
    return request<UserInsights>('/users/me/insights', { token, searchParams: { ...filters } });
  },

  publicStats(username: string) {
    return orNull(request<UserStats>(`/users/${encodeURIComponent(username)}/stats`));
  },

  publicGames(username: string, filters: UserGameFilters = {}) {
    return request<Paginated<UserGameSummary>>(`/users/${encodeURIComponent(username)}/games`, {
      searchParams: filters as Record<string, string | number | boolean | undefined>,
    });
  },

  compare(token: string, username: string) {
    return request<ComparisonResult>(`/users/me/compare/${encodeURIComponent(username)}`, { token });
  },

  // -------------------------------------------------------------------------
  // Catalogo y juegos del usuario
  // -------------------------------------------------------------------------

  platforms() {
    return request<Platform[]>('/platforms');
  },

  searchGames(query: string, limit = 12) {
    return request<GameSummary[]>('/games/search', { searchParams: { q: query, limit } });
  },

  myGames(token: string, filters: UserGameFilters = {}) {
    return request<Paginated<UserGameSummary>>('/user-games', {
      token,
      searchParams: filters as Record<string, string | number | boolean | undefined>,
    });
  },

  addGame(token: string, payload: CreateUserGamePayload) {
    return request<UserGameSummary>('/user-games', { method: 'POST', body: payload, token });
  },

  userGame(id: string) {
    return orNull(request<UserGameDetail>(`/user-games/${encodeURIComponent(id)}`));
  },

  updateGame(token: string, id: string, payload: UpdateUserGamePayload) {
    return request<UserGameSummary>(`/user-games/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: payload,
      token,
    });
  },

  removeGame(token: string, id: string) {
    return request<void>(`/user-games/${encodeURIComponent(id)}`, { method: 'DELETE', token });
  },

  // -------------------------------------------------------------------------
  // Metas
  // -------------------------------------------------------------------------

  goals(token: string) {
    return request<Goal[]>('/goals', { token });
  },

  createGoal(token: string, payload: CreateGoalPayload) {
    return request<Goal>('/goals', { method: 'POST', body: payload, token });
  },

  updateGoal(token: string, id: string, payload: UpdateGoalPayload) {
    return request<Goal>(`/goals/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: payload,
      token,
    });
  },

  removeGoal(token: string, id: string) {
    return request<void>(`/goals/${encodeURIComponent(id)}`, { method: 'DELETE', token });
  },

  /** Le pide a Gemini un plan de platino y lo guarda como meta: puede tardar. */
  generatePlan(token: string, userGameId: string) {
    return request<Goal>('/goals/plan', {
      method: 'POST',
      body: { userGameId },
      token,
      timeoutMs: 30 * 1000,
    });
  },

  toggleGoalStep(token: string, stepId: string, done: boolean) {
    return request<Goal>(`/goals/steps/${encodeURIComponent(stepId)}`, {
      method: 'PATCH',
      body: { done },
      token,
    });
  },

  // -------------------------------------------------------------------------
  // Steam
  // -------------------------------------------------------------------------

  steamStatus(token: string) {
    return request<SteamConnection>('/integrations/steam/status', { token });
  },

  steamConnectUrl(token: string) {
    return request<{ url: string }>('/integrations/steam/connect', { method: 'POST', token });
  },

  steamDisconnect(token: string) {
    return request<SteamConnection>('/integrations/steam/connect', { method: 'DELETE', token });
  },

  /** Para juegos prestados por Family Sharing que Steam no lista solo. */
  steamTrackGame(token: string, input: string) {
    return request<SteamTrackGameResult>('/integrations/steam/track', {
      method: 'POST',
      token,
      body: { input },
    });
  },

  // -------------------------------------------------------------------------
  // PlayStation
  // -------------------------------------------------------------------------

  playstationStatus(token: string) {
    return request<PlaystationConnection>('/integrations/playstation/status', { token });
  },

  /** Sony tarda: vincular hace varias peticiones seguidas si hay que autenticarse. */
  playstationChallenge(token: string, onlineId: string) {
    return request<PlaystationChallenge>('/integrations/playstation/challenge', {
      method: 'POST',
      token,
      body: { onlineId },
      timeoutMs: 60_000,
    });
  },

  playstationConnect(token: string, accountId: string) {
    return request<PlaystationConnection>('/integrations/playstation/connect', {
      method: 'POST',
      token,
      body: { accountId },
      timeoutMs: 60_000,
    });
  },

  playstationDisconnect(token: string) {
    return request<PlaystationConnection>('/integrations/playstation/connect', {
      method: 'DELETE',
      token,
    });
  },

  // -------------------------------------------------------------------------
  // Sincronizacion
  // -------------------------------------------------------------------------

  startSync(token: string, platform: SyncablePlatform) {
    return request<SyncProgress>(`/integrations/${platform}/sync`, { method: 'POST', token });
  },

  syncProgress(token: string, platform: SyncablePlatform) {
    return request<SyncProgress>(`/integrations/${platform}/sync`, { token });
  },

  // -------------------------------------------------------------------------
  // Social
  // -------------------------------------------------------------------------

  friends(token: string) {
    return request<FriendsOverview>('/friends', { token });
  },

  requestFriend(token: string, username: string) {
    return request<FriendEdge>('/friends/request', {
      method: 'POST',
      body: { username },
      token,
    });
  },

  acceptFriend(token: string, id: string) {
    return request<FriendEdge>(`/friends/${encodeURIComponent(id)}/accept`, {
      method: 'POST',
      token,
    });
  },

  removeFriend(token: string, id: string) {
    return request<void>(`/friends/${encodeURIComponent(id)}`, { method: 'DELETE', token });
  },

  circles(token: string) {
    return request<CircleSummary[]>('/circles', { token });
  },

  createCircle(token: string, name: string) {
    return request<CircleSummary>('/circles', { method: 'POST', body: { name }, token });
  },

  circle(token: string, id: string) {
    return orNull(request<CircleDetail>(`/circles/${encodeURIComponent(id)}`, { token }));
  },

  circleRankings(token: string, id: string, metric: RankingMetric) {
    return request<Rankings>(`/circles/${encodeURIComponent(id)}/rankings`, {
      token,
      searchParams: { metric },
    });
  },

  addCircleMember(token: string, id: string, username: string) {
    return request<CircleDetail>(`/circles/${encodeURIComponent(id)}/members`, {
      method: 'POST',
      body: { username },
      token,
    });
  },

  removeCircleMember(token: string, id: string, userId: string) {
    return request<void>(
      `/circles/${encodeURIComponent(id)}/members/${encodeURIComponent(userId)}`,
      { method: 'DELETE', token },
    );
  },

  // -------------------------------------------------------------------------
  // Actividad
  // -------------------------------------------------------------------------

  feed(token: string, limit = 25) {
    return request<ActivityEvent[]>('/activity/feed', { token, searchParams: { limit } });
  },

  userActivity(username: string) {
    return request<ActivityEvent[]>(`/activity/user/${encodeURIComponent(username)}`);
  },

  // -------------------------------------------------------------------------
  // Chat
  // -------------------------------------------------------------------------

  chatSend(token: string, messages: ChatMessage[], focusUserGameId?: string) {
    return request<{ reply: string }>('/chat/message', {
      method: 'POST',
      token,
      body: { messages, focusUserGameId },
      timeoutMs: 30 * 1000,
    });
  },

  // -------------------------------------------------------------------------
  // Adivina el juego
  // -------------------------------------------------------------------------

  gamedleState(token: string) {
    return request<GamedleState>('/gamedle/state', { token });
  },

  gamedleGuess(token: string, guess: string, attemptNumber: number) {
    return request<GamedleGuessResult>('/gamedle/guess', {
      method: 'POST',
      token,
      body: { guess, attemptNumber },
    });
  },
};
