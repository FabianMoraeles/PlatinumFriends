/**
 * Contratos compartidos entre el frontend y el backend.
 * Aqui no vive logica: solo la forma de los datos que cruzan la frontera HTTP.
 */

// ---------------------------------------------------------------------------
// Identidad y perfil
// ---------------------------------------------------------------------------

export type AuthProviderSlug = 'discord';

/** Estilos visuales completos disponibles para personalizar la interfaz. */
export const THEME_KEYS = [
  'clasico',
  'periodico',
  'retro',
  'naturaleza',
  'steampunk',
  'cyberpunk-2077',
  'dark-souls',
] as const;

export type ThemeKey = (typeof THEME_KEYS)[number];

/** Perfil normalizado que el frontend envia tras un OAuth exitoso. */
export interface OAuthProfilePayload {
  provider: AuthProviderSlug;
  providerAccountId: string;
  /** Nombre visible preferido por el proveedor (global_name en Discord). */
  displayName: string;
  /** Handle del proveedor, usado como semilla del username de Game Circle. */
  providerUsername?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
}

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  createdAt: string;
}

export interface CurrentUser extends PublicUser {
  /** False mientras el usuario no haya confirmado su perfil. */
  onboarded: boolean;
  /** Estilo visual elegido por el usuario para su interfaz. */
  theme: ThemeKey;
  identities: Array<{
    provider: AuthProviderSlug;
    providerUsername: string | null;
  }>;
}

export interface SessionGrant {
  user: CurrentUser;
  accessToken: string;
  /** Epoch en milisegundos. */
  accessTokenExpiresAt: number;
  /** True solo la primera vez que se creo el perfil. */
  isNewUser: boolean;
}

export interface UpdateProfilePayload {
  username?: string;
  displayName?: string;
  bio?: string | null;
  avatarUrl?: string | null;
  theme?: ThemeKey;
  /** Marca el perfil como confirmado. */
  completeOnboarding?: boolean;
}

export interface UsernameAvailability {
  username: string;
  available: boolean;
  reason?: string;
}

export interface ApiErrorBody {
  statusCode: number;
  message: string | string[];
  error?: string;
}

/** Reglas de username compartidas por cliente y servidor. */
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;
export const USERNAME_PATTERN = /^[a-z0-9_]+$/;
export const RESERVED_USERNAMES = [
  'admin',
  'api',
  'auth',
  'circles',
  'circulos',
  'dashboard',
  'games',
  'goals',
  'juegos',
  'login',
  'logout',
  'me',
  'metas',
  'onboarding',
  'profile',
  'settings',
  'signin',
  'signout',
  'u',
  'users',
] as const;

// ---------------------------------------------------------------------------
// Plataformas y juegos
// ---------------------------------------------------------------------------

export type PlatformSlug = 'steam' | 'playstation' | 'xbox' | 'nintendo' | 'pc' | 'other';

export interface Platform {
  id: string;
  slug: PlatformSlug;
  name: string;
  usesPlatinum: boolean;
  hasIntegration: boolean;
}

export type DataSource = 'STEAM_API' | 'PLAYSTATION_API' | 'XBOX_API' | 'MANUAL';

export type CompletionType = 'STORY' | 'PLATFORM_100_PERCENT' | 'PLATINUM' | 'CUSTOM';

export interface GameSummary {
  id: string;
  slug: string;
  name: string;
  coverUrl: string | null;
}

export interface UserGameSummary {
  id: string;
  game: GameSummary;
  platform: { slug: PlatformSlug; name: string };
  playtimeMinutes: number;
  achievementsUnlocked: number;
  achievementsTotal: number;
  completionPercentage: number;
  completed: boolean;
  completedAt: string | null;
  completionType: CompletionType | null;
  completionCriteria: string | null;
  notes: string | null;
  source: DataSource;
  /** Meta activa asociada, si la hay. */
  goal: GoalSummary | null;
  updatedAt: string;
}

export interface UserGameDetail extends UserGameSummary {
  achievements: AchievementProgress[];
}

export type TrophyTier = 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM';

export interface AchievementProgress {
  id: string;
  name: string;
  description: string | null;
  iconUrl: string | null;
  /** Categoria del trofeo; null fuera de PlayStation. */
  tier: TrophyTier | null;
  /** Porcentaje de jugadores que lo tienen, si la plataforma lo da. */
  globalPercentage: number | null;
  unlocked: boolean;
  unlockedAt: string | null;
}

export interface CreateUserGamePayload {
  /** Juego existente del catalogo. */
  gameId?: string;
  /** O el nombre de uno nuevo, que se crea al vuelo. */
  gameName?: string;
  platformSlug: PlatformSlug;
  playtimeMinutes?: number;
  completed?: boolean;
  completedAt?: string | null;
  completionType?: CompletionType | null;
  completionCriteria?: string | null;
  notes?: string | null;
}

export interface UpdateUserGamePayload {
  playtimeMinutes?: number;
  completed?: boolean;
  completedAt?: string | null;
  completionType?: CompletionType | null;
  completionCriteria?: string | null;
  notes?: string | null;
}

export interface UserGameFilters {
  completed?: boolean;
  platform?: PlatformSlug;
  q?: string;
  sort?: 'recent' | 'name' | 'playtime' | 'completion';
  limit?: number;
  /** Pagina numerada, arranca en 1. */
  page?: number;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

// ---------------------------------------------------------------------------
// Metas
// ---------------------------------------------------------------------------

export type GoalStatus = 'PLANNED' | 'IN_PROGRESS' | 'PAUSED' | 'COMPLETED' | 'ABANDONED';

export const ACTIVE_GOAL_STATUSES: GoalStatus[] = ['PLANNED', 'IN_PROGRESS', 'PAUSED'];

export interface GoalSummary {
  id: string;
  status: GoalStatus;
  targetDate: string | null;
  notes: string | null;
  createdAt: string;
  completedAt: string | null;
  /** Si ya tiene un plan de platino generado, para decidir el label del boton. */
  hasPlan: boolean;
}

export interface GoalPlanStep {
  id: string;
  order: number;
  title: string;
  description: string | null;
  done: boolean;
  doneAt: string | null;
  /** null si el paso no esta ligado a un logro concreto del catalogo. */
  achievementUnlocked: boolean | null;
}

export interface Goal extends GoalSummary {
  userGame: UserGameSummary;
  /** Logros que faltan para completarlo, cuando la plataforma los expone. */
  remainingAchievements: number | null;
  /** Resumen de estrategia generado por Gemini, o null si nunca se pidio. */
  planSummary: string | null;
  planGeneratedAt: string | null;
  planSteps: GoalPlanStep[];
}

export interface CreateGoalPayload {
  userGameId: string;
  status?: GoalStatus;
  targetDate?: string | null;
  notes?: string | null;
}

export interface UpdateGoalPayload {
  status?: GoalStatus;
  targetDate?: string | null;
  notes?: string | null;
}

// ---------------------------------------------------------------------------
// Sincronizacion de plataformas
// ---------------------------------------------------------------------------

export type SyncStatus = 'RUNNING' | 'OK' | 'PARTIAL' | 'FAILED';

export interface PlatformSyncResult {
  status: SyncStatus;
  gamesImported: number;
  gamesUpdated: number;
  achievementsChecked: number;
  /** Nombres de los juegos que acaban de completarse. */
  newlyCompleted: string[];
  skipped: number;
  failures: number;
  /** Juegos sin revisar por el limite de peticiones; siguen en la proxima. */
  pending: number;
  durationMs: number;
}

/** Plataformas que se sincronizan solas. */
export type SyncablePlatform = Extract<PlatformSlug, 'steam' | 'playstation'>;

/**
 * Como va la ultima sincronizacion lanzada. Vive en la memoria de la API: IDLE
 * es que no hay ninguna, o que el servidor se reinicio desde entonces.
 */
export type SyncProgress =
  | { status: 'IDLE' }
  | { status: 'RUNNING' }
  | { status: 'DONE'; result: PlatformSyncResult }
  | { status: 'FAILED'; message: string };

// ---------------------------------------------------------------------------
// Steam
// ---------------------------------------------------------------------------

export interface SteamConnection {
  connected: boolean;
  /** False si falta STEAM_API_KEY: se puede vincular pero no sincronizar. */
  apiKeyConfigured: boolean;
  steamId: string | null;
  username: string | null;
  avatarUrl: string | null;
  profileUrl: string | null;
  lastSyncAt: string | null;
  lastSyncStatus: SyncStatus | null;
  lastSyncError: string | null;
  importedGames: number;
}

export interface SteamTrackGameResult {
  userGameId: string;
  name: string;
}

// ---------------------------------------------------------------------------
// PlayStation
// ---------------------------------------------------------------------------

export interface PlaystationConnection {
  connected: boolean;
  /** False si falta PSN_NPSSO: no se puede ni vincular ni sincronizar. */
  serviceConfigured: boolean;
  onlineId: string | null;
  avatarUrl: string | null;
  lastSyncAt: string | null;
  lastSyncStatus: SyncStatus | null;
  lastSyncError: string | null;
  importedGames: number;
}

/** Reto para demostrar que la cuenta es tuya: pegar `code` en el "Acerca de mi". */
export interface PlaystationChallenge {
  accountId: string;
  onlineId: string;
  avatarUrl: string | null;
  code: string;
}

// ---------------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------------

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

// ---------------------------------------------------------------------------
// Estadisticas
// ---------------------------------------------------------------------------

export interface UserStats {
  totalGames: number;
  completedGames: number;
  platinumGames: number;
  achievementsUnlocked: number;
  achievementsTotal: number;
  playtimeMinutes: number;
  averageCompletion: number;
  activeGoals: number;
  completedGoals: number;
  byPlatform: Array<{
    platform: PlatformSlug;
    name: string;
    games: number;
    completed: number;
    playtimeMinutes: number;
  }>;
}

/** `all`, los presets relativos a hoy, o un año suelto ("2025"). */
export type InsightsPeriod = 'all' | '30d' | '90d' | '12m' | `${number}`;
export type InsightsStatus = 'completed' | 'in_progress' | 'not_started';

export interface InsightsFilters {
  period?: InsightsPeriod;
  platform?: PlatformSlug;
  status?: InsightsStatus;
  /** Zona horaria IANA del usuario: decide en que dia y hora cae cada logro. */
  timeZone?: string;
}

export interface InsightsGame {
  userGameId: string;
  name: string;
  coverUrl: string | null;
  platform: PlatformSlug;
  value: number;
}

/**
 * Estadisticas personales. Las plataformas dan fecha para los logros pero no
 * para las horas, que son un total de siempre: por eso `library` es null en
 * cuanto se elige un periodo.
 */
export interface UserInsights {
  /** Para pintar los filtros: no dependen de los que esten puestos. */
  available: { years: number[]; platforms: Array<{ slug: PlatformSlug; name: string }> };
  activity: {
    achievements: number;
    completedGames: number;
    /** Juegos con algun logro en el periodo. */
    games: number;
    activeDays: number;
    longestStreak: number;
    bestDay: { date: string; achievements: number } | null;
    timeline: {
      unit: 'day' | 'week' | 'month' | 'year';
      /** `start` es el primer dia del tramo, AAAA-MM-DD. */
      points: Array<{ start: string; achievements: number; completedGames: number }>;
    };
    /** Siete valores, de lunes a domingo. */
    byWeekday: number[];
    /** Veinticuatro valores, de 0 a 23 h. */
    byHour: number[];
    topGames: InsightsGame[];
    /** Null si no hay trofeos de PlayStation. */
    trophies: Record<TrophyTier, number> | null;
    /** Solo con los logros cuya rareza se conoce. */
    rarest: Array<{
      userGameId: string;
      name: string;
      gameName: string;
      globalPercentage: number;
    }>;
  };
  library: {
    games: number;
    completedGames: number;
    playtimeMinutes: number;
    achievementsTotal: number;
    mostPlayed: InsightsGame[];
    /** Juegos con logros segun su avance: 0, 1-24, 25-49, 50-74, 75-99 y completados. */
    progress: number[];
    byPlatform: Array<{
      platform: PlatformSlug;
      name: string;
      games: number;
      completedGames: number;
      achievements: number;
      playtimeMinutes: number;
    }>;
  } | null;
}

// ---------------------------------------------------------------------------
// Social
// ---------------------------------------------------------------------------

export type FriendshipStatus = 'PENDING' | 'ACCEPTED' | 'BLOCKED';

export interface FriendEdge {
  id: string;
  status: FriendshipStatus;
  /** Si la solicitud la mandamos nosotros. */
  outgoing: boolean;
  user: PublicUser;
  createdAt: string;
}

export interface FriendsOverview {
  friends: FriendEdge[];
  incoming: FriendEdge[];
  outgoing: FriendEdge[];
}

export type CircleRole = 'OWNER' | 'ADMIN' | 'MEMBER';

export interface CircleSummary {
  id: string;
  name: string;
  slug: string;
  memberCount: number;
  role: CircleRole | null;
}

export interface CircleMemberEntry {
  user: PublicUser;
  role: CircleRole;
  joinedAt: string;
  stats: {
    completedGames: number;
    platinumGames: number;
    achievementsUnlocked: number;
    playtimeMinutes: number;
  };
}

export interface CircleDetail extends CircleSummary {
  members: CircleMemberEntry[];
}

export interface ComparisonResult {
  user: PublicUser;
  friend: PublicUser;
  totals: {
    completedGames: { user: number; friend: number };
    platinumGames: { user: number; friend: number };
    achievementsUnlocked: { user: number; friend: number };
    playtimeMinutes: { user: number; friend: number };
    averageCompletion: { user: number; friend: number };
  };
  sharedGames: Array<{
    game: GameSummary;
    platform: PlatformSlug;
    user: { completed: boolean; completionPercentage: number; playtimeMinutes: number };
    friend: { completed: boolean; completionPercentage: number; playtimeMinutes: number };
  }>;
  /** Completados por uno y no por el otro. */
  onlyUserCompleted: GameSummary[];
  onlyFriendCompleted: GameSummary[];
}

// ---------------------------------------------------------------------------
// Actividad y rankings
// ---------------------------------------------------------------------------

export type ActivityType =
  | 'PROFILE_CREATED'
  | 'GAME_STARTED'
  | 'GAME_COMPLETED'
  | 'ACHIEVEMENT_UNLOCKED'
  | 'GOAL_CREATED'
  | 'GOAL_COMPLETED'
  | 'PLATINUM_EARNED';

/**
 * Evento estructurado. El texto lo construye la interfaz, nunca el backend:
 * asi se puede cambiar la redaccion sin migrar datos.
 */
export interface ActivityEvent {
  id: string;
  type: ActivityType;
  createdAt: string;
  user: PublicUser;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
}

export type RankingMetric =
  | 'completedGames'
  | 'platinumGames'
  | 'achievementsUnlocked'
  | 'playtimeMinutes'
  | 'completedGoals'
  | 'averageCompletion';

export interface RankingEntry {
  user: PublicUser;
  value: number;
}

export interface Rankings {
  metric: RankingMetric;
  entries: RankingEntry[];
}

// ---------------------------------------------------------------------------
// Adivina el juego
// ---------------------------------------------------------------------------

export interface GamedlePlatforms {
  windows: boolean;
  mac: boolean;
  linux: boolean;
}

/** Ficha de un juego sacada de Steam al momento: nunca vive en la base de datos. */
export interface GamedleGameFacts {
  appId: number;
  name: string;
  releaseYear: number | null;
  genres: string[];
  developers: string[];
  publishers: string[];
  gameModes: string[];
  esrbRating: string | null;
  platforms: GamedlePlatforms;
  achievementsTotal: number;
  coverUrl: string | null;
}

export type GamedleDirection = 'up' | 'down' | 'equal';
export type GamedleMatch = 'full' | 'partial' | 'none';

export interface GamedleComparison {
  year: { value: number | null; direction: GamedleDirection | null };
  achievementsTotal: { value: number; direction: GamedleDirection };
  genres: { value: string[]; match: GamedleMatch };
  developers: { value: string[]; match: GamedleMatch };
  publishers: { value: string[]; match: GamedleMatch };
  gameModes: { value: string[]; match: GamedleMatch };
  esrbRating: { value: string | null; match: GamedleMatch };
  platforms: { value: GamedlePlatforms; match: GamedleMatch };
}

export interface GamedleGuessResult {
  date: string;
  name: string;
  coverUrl: string | null;
  correct: boolean;
  gameOver: boolean;
  comparison: GamedleComparison;
  /** Solo viaja cuando se acierta o se acaban los intentos. */
  secretReveal: { name: string; coverUrl: string | null } | null;
}

export interface GamedleState {
  date: string;
  maxGuesses: number;
}
