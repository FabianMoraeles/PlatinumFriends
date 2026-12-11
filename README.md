# Game Circle

Aplicacion web para llevar la cuenta de los videojuegos que completas entre
plataformas y compararla con tus amigos.

Estado actual: **fases 1 a 6 del plan**. Se puede crear el perfil con Discord,
vincular Steam y PlayStation, importar la biblioteca con sus logros, detectar
los juegos completados, ponerse metas, anadir amigos, crear circulos privados y
comparar progreso.

```
Discord  ->  perfil  ->  vincular Steam  ->  sincronizar  ->  juegos al 100%
                                                  |
                                metas  <----------+---------->  circulo y comparaciones
```

---

## Puesta en marcha

Requisitos: Node 20+, pnpm y Docker.

### 1. Dependencias

```bash
pnpm install
```

### 2. Variables de entorno

```bash
cp .env.example .env
```

Genera los tres secretos:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

y ponlos en `API_JWT_SECRET`, `INTERNAL_API_SECRET` y `AUTH_SECRET`.

### 3. Aplicacion de Discord

1. Entra en <https://discord.com/developers/applications> y crea una aplicacion.
2. En **OAuth2**, copia el *Client ID* y el *Client Secret* a `AUTH_DISCORD_ID` y
   `AUTH_DISCORD_SECRET`.
3. En **OAuth2 → Redirects**, anade exactamente:

   ```
   http://localhost:3000/api/auth/callback/discord
   ```

   Sin esa URL registrada Discord rechaza el login.

No hace falta marcar ningun scope en el panel: los pide la aplicacion
(`identify` y `email`).

### 4. Steam (opcional pero recomendado)

Vincular la cuenta usa OpenID y **no necesita clave**. Para importar la
biblioteca y los logros si hace falta una: sacala en
<https://steamcommunity.com/dev/apikey> y ponla en `STEAM_API_KEY`.

Ademas, en Steam tu privacidad de **Detalles del juego** tiene que estar en
publico; si no, Steam devuelve la biblioteca vacia.

### 5. PlayStation (opcional)

Sony no tiene API publica. Se usa la interna de su web, a traves de
[psn-api](https://github.com/achievements-app/psn-api), con **una sola cuenta de
PSN tuya** que lee los trofeos publicos de todos:

1. Inicia sesion en <https://www.playstation.com>.
2. En el mismo navegador abre <https://ca.account.sony.com/api/v1/ssocookie>.
3. Copia los 64 caracteres de `npsso` a `PSN_NPSSO` y reinicia la API.

Ese valor equivale a la contrasena de la cuenta: no lo compartas, y **nunca se lo
pidas a un usuario**. Caduca a los 2 meses aproximadamente. La API lo avisa en el
log, y mientras tanto PlayStation deja de sincronizar sin que se pierda nada.

Es una API no oficial: puede cambiar sin aviso y su uso queda fuera de los
terminos de servicio de Sony. Conviene usar una cuenta que no sea la principal.

### 6. Base de datos

```bash
pnpm docker:up      # postgres + redis
pnpm db:migrate     # crea las tablas
pnpm db:seed        # inserta las plataformas
```

Los contenedores publican Postgres en el **5433** y Redis en el **6380**, no en
sus puertos habituales, para no chocar con una instalacion de Postgres que ya
este escuchando en el 5432 de la maquina.

### 7. Arrancar

```bash
pnpm dev
```

- Frontend: <http://localhost:3000>
- API: <http://localhost:4000/api/v1>

---

## Publicarlo gratis

| Parte | Donde | Limite del plan gratuito |
|---|---|---|
| Web | Vercel | 5 minutos por peticion |
| API | Render | Se duerme a los 15 minutos sin visitas; despertar le cuesta cerca de uno |
| Postgres | Neon | 1 GB |

La web sabe esperar a la API: si la encuentra dormida ensena una pagina de espera
y entra sola (`apps/web/src/proxy.ts`). Las sincronizaciones corren dentro de la
API, asi que no les afecta el limite de Vercel.

**0. Claves nuevas.** Genera una nueva de Steam y otra de PlayStation si las de
desarrollo han pasado por algun chat o captura. Para `INTERNAL_API_SECRET` y
`AUTH_SECRET` crea valores distintos de los de desarrollo:

```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

**1. GitHub.** Sube el proyecto a un repositorio privado. `.env` ya esta en
`.gitignore`.

**2. Neon.** Crea un proyecto con Postgres 17 en AWS US East (N. Virginia) y copia
la cadena de conexion directa, la que no lleva `-pooler` en el nombre.

Para llevarte los datos que ya tienes en local, hazlo ahora, con la base de Neon
todavia vacia:

```
docker exec gc-postgres sh -c "pg_dump -U gamecircle --no-owner --no-acl gamecircle | psql 'CADENA_DE_NEON'"
```

**3. Render.** New > Blueprint y elige el repositorio: lee `render.yaml` y pide
estos valores.

| Variable | Valor |
|---|---|
| `DATABASE_URL` | La cadena de Neon |
| `INTERNAL_API_SECRET` | El valor nuevo |
| `WEB_URL` | `https://TU-PROYECTO.vercel.app`, sin barra final |
| `STEAM_API_KEY`, `PSN_NPSSO`, `GEMINI_API_KEY` | Tus claves |

**4. Vercel.** Importa el repositorio con **Root Directory** en `apps/web` y estas
variables.

| Variable | Valor |
|---|---|
| `API_URL` | `https://TU-API.onrender.com/api/v1` |
| `INTERNAL_API_SECRET` | El mismo que en Render |
| `AUTH_SECRET` | El otro valor nuevo |
| `AUTH_DISCORD_ID`, `AUTH_DISCORD_SECRET` | Los de tu aplicacion de Discord |

Si la direccion que te da Vercel no es la que pusiste en `WEB_URL`, corrigela en
Render.

**5. Discord.** En OAuth2 > Redirects anade
`https://TU-PROYECTO.vercel.app/api/auth/callback/discord`.

El `PSN_NPSSO` caduca a los dos meses: cuando PlayStation deje de sincronizar,
saca otro y cambialo en Render.

## Estructura

```
apps/
  web/         Next.js 16 + Auth.js (Discord) + Tailwind 4
  api/         NestJS 12 + Prisma 7
packages/
  database/    esquema Prisma y cliente generado
  types/       contratos compartidos entre web y api
```

## Como funciona el login

El punto importante es que **Discord no es el dueno de la cuenta**. Auth.js solo
resuelve el OAuth; quien crea el perfil es NestJS.

```
Navegador
   |  1. "Continuar con Discord"
   v
Next.js (Auth.js)
   |  2. OAuth con Discord
   v
Discord
   |  3. perfil (id, username, global_name, avatar, email)
   v
Next.js (servidor)
   |  4. POST /api/v1/auth/oauth  + cabecera x-internal-secret
   v
NestJS
   |  5. upsert de User + AuthIdentity, y emite un access token JWT
   v
Next.js guarda userId y access token en la cookie de sesion
   |
   v
Todas las paginas leen el perfil con GET /users/me
```

Detalles que importan:

- **`AuthIdentity` no es `ExternalAccount`.** Discord es una forma de entrar;
  Steam, PlayStation y Xbox son fuentes de datos de juegos. Son tablas distintas
  a proposito, para que se pueda usar la aplicacion sin ninguna cuenta de
  plataforma vinculada.
- **El endpoint de login es interno.** `POST /auth/oauth` esta protegido por
  `INTERNAL_API_SECRET`, que solo conoce el servidor de Next.js. El navegador
  nunca lo ve, asi que nadie puede crear una sesion a nombre de otro.
- **El username se genera solo y despues se puede cambiar.** De `diego.gamer`
  sale `diego_gamer`; si ya existe, se prueba `diego_gamer2`, `diego_gamer3`...
  El perfil queda con `onboardedAt = null` hasta que el usuario lo confirma.
- **El login es idempotente.** Volver a entrar con la misma cuenta de Discord
  siempre cae en el mismo usuario, y solo refresca los datos que vienen de
  Discord: nunca pisa el username ni la bio que el usuario haya editado.

## Tema y personalizacion por usuario

La interfaz es oscura y toda su paleta cuelga de variables CSS definidas en
[globals.css](apps/web/src/app/globals.css). Los neutros son fijos; el acento
**no** es un color cerrado sino sus tres componentes HSL:

```css
--gc-accent-h: 252;
--gc-accent-s: 83%;
--gc-accent-l: 68%;
```

Todo lo demas (botones, focos, aros de avatar, el halo del fondo, las franjas
de las cabeceras) se deriva de ahi. Cambiar esos tres numeros recolorea la
aplicacion entera sin tocar un solo componente.

[theme.ts](apps/web/src/lib/theme.ts) define los acentos disponibles y
`themeStyle()` los convierte en el estilo inline que el layout pone en `<html>`.
Al viajar en el HTML del servidor, el color correcto llega en la primera
pintada y no hay parpadeo.

Cuando toque dejar que cada usuario elija su vista, el trabajo es:

1. Anadir un campo `accent` al modelo `User`.
2. En [layout.tsx](apps/web/src/app/layout.tsx), leer ese campo del usuario en
   sesion en vez de usar `DEFAULT_ACCENT`.
3. Un selector en ajustes que lo guarde.

No hace falta tocar ningun componente: ya leen del token.

## Como funciona la integracion con Steam

Son dos cosas distintas y conviene no mezclarlas:

**Vincular** usa OpenID 2.0. El navegador va a Steam, Steam vuelve con una
afirmacion firmada y el backend se la reenvia a Steam para que confirme que la
firmo el (`check_authentication`). Sin ese paso cualquiera podria reclamar la
biblioteca de otro escribiendo su SteamID a mano. No necesita API key.

```
Navegador -> Steam (OpenID) -> /integrations/steam/callback -> verificacion -> ExternalAccount
```

**Sincronizar** usa la Steam Web API y si necesita la clave:

```
Steam Web API
      |
SteamClient      formas crudas de Steam (appid, playtime_forever)
      |
SteamMapper      traduccion al dominio
      |
SteamAdapter     implementa GamingPlatformAdapter
      |
SteamSyncService persiste en Postgres y calcula el completado
```

Fuera de `src/integrations/steam/` nadie sabe lo que es un appid. Guardar los
datos es comun a todas las plataformas
([platform-sync.service.ts](apps/api/src/integrations/platform-sync.service.ts)):
anadir Xbox es escribir otro adaptador contra la misma interfaz
([platform-adapter.ts](apps/api/src/integrations/platform-adapter.ts)).

Decisiones que importan:

- **La sincronizacion es incremental.** Solo se piden los logros de los juegos
  cuyas horas cambiaron desde la ultima pasada. Una biblioteca de 300 juegos
  son 300 peticiones la primera vez y un punado las siguientes.
- **"Sin logros" no es lo mismo que "no pudimos leerlos".** El adaptador
  devuelve `unsupported` o `unavailable`, y un juego privado o caido nunca se
  guarda como 0%.
- **Un fallo puntual no tumba la sincronizacion.** El resto de juegos se guarda
  y la cuenta queda marcada como `PARTIAL`.
- **El 100% se calcula, no se cree.** La regla vive en
  [completion.ts](apps/api/src/user-games/completion.ts), aislada de Prisma y
  de Steam.
- **Las horas de juegos prestados (Steam Families) solo salen para el dueno de la
  API key.** Steam no las incluye en la biblioteca y la unica lista que las trae
  no admite pedir la de otra persona. Se comprueba que las horas coincidan con la
  biblioteca antes de usarlas, para no apuntarselas a quien no es.

## Como funciona la integracion con PlayStation

**Vincular.** Sony no tiene un login para terceros, asi que la propiedad se
demuestra con un codigo: el usuario escribe su ID de PSN, recibe algo como
`LOGROS-4F7K-9QX2`, lo pega en el "Acerca de mi" de su perfil y el backend lo lee.
El codigo se deriva del usuario y de la cuenta, asi que no se guarda y el de una
persona no le sirve a otra.

**Sincronizar.** El listado de PSN ya dice cuantos trofeos tiene cada juego, y
solo se piden en detalle los que cambiaron (dos peticiones por juego).

- **Hay un limite compartido.** La comunidad midio unas 300 peticiones cada 15
  minutos para toda la cuenta de servicio. La API se frena sola antes de llegar:
  con una biblioteca grande la primera sincronizacion queda `PARTIAL` y la
  siguiente retoma lo que falto.
- **Las horas solo existen en PS4 y PS5.** Vienen de otra lista de Sony, que se
  cruza con la de trofeos. En PS3 y Vita, o si la cuenta las oculta, se conservan
  las que el usuario haya puesto a mano.
- **PS4 y PS5 son juegos distintos**, porque tienen listas de trofeos distintas.
- **Lo apuntado a mano se aprovecha.** Si el nombre coincide, el juego manual pasa
  a estar sincronizado en vez de salir duplicado.

## El "platino"

Internamente solo existe `completed`. Como se llama depende de la plataforma:

| Plataforma | Que cuenta como completado | De donde sale |
| --- | --- | --- |
| Steam | 100% de los logros | Automatico |
| PlayStation | Trofeo de platino (o el 100% si el juego no tiene) | Automatico |
| Xbox | 100% de los logros | Manual |
| Nintendo | El criterio que escribas | Manual |

Un juego sin logros nunca se marca ni se desmarca solo: no hay forma de saberlo
desde la API, asi que se respeta lo que dijera el usuario. Y si un DLC anade
logros nuevos, el juego deja de estar al 100% y pierde la fecha, que es lo
correcto. Con el platino no pasa: una vez conseguido, un DLC no lo quita.

## Rutas

Frontend:

| Ruta | Que hace |
| --- | --- |
| `/` | Landing; redirige al dashboard si ya hay sesion |
| `/login` | Boton de Discord y mensajes de error del OAuth |
| `/onboarding` | Confirmar username, nombre visible y bio |
| `/dashboard` | Perfil, estadisticas, metas en curso y feed |
| `/juegos` | Biblioteca con filtros por estado y plataforma |
| `/juegos/nuevo` | Alta manual de un juego |
| `/juegos/[id]` | Ficha con logros conseguidos y pendientes |
| `/metas` | Metas en curso, cumplidas y abandonadas |
| `/circulo` | Amigos y circulos |
| `/circulo/[id]` | Miembros y rankings del circulo |
| `/comparar/[username]` | Comparacion con un amigo |
| `/settings/profile` | Editar el perfil |
| `/estadisticas` | Estadisticas personales, con filtros de periodo, plataforma y estado |
| `/settings/integrations` | Vincular y sincronizar Steam y PlayStation |
| `/u/[username]` | Perfil publico |

API (`/api/v1`):

| Metodo | Ruta | Acceso |
| --- | --- | --- |
| `POST` | `/auth/oauth` | interno (`x-internal-secret`) |
| `POST` | `/auth/refresh` | interno (`x-internal-secret`) |
| `GET` `PATCH` | `/users/me` | Bearer |
| `GET` | `/users/username-available?username=` | Bearer |
| `GET` | `/users/me/compare/:username` | Bearer |
| `GET` | `/users/me/insights?period=&platform=&status=&timeZone=` | Bearer |
| `GET` | `/users/:username` `:username/stats` `:username/games` | publico |
| `GET` | `/platforms`, `/games/search?q=` | publico |
| `GET` `POST` | `/user-games` | Bearer |
| `GET` | `/user-games/:id` | publico |
| `PATCH` `DELETE` | `/user-games/:id` | Bearer (solo el dueno) |
| `GET` `POST` | `/goals` | Bearer |
| `PATCH` `DELETE` | `/goals/:id` | Bearer (solo el dueno) |
| `GET` | `/integrations/steam/status` | Bearer |
| `POST` `DELETE` | `/integrations/steam/connect` | Bearer |
| `GET` | `/integrations/steam/callback` | publico (verificado con Steam) |
| `POST` `GET` | `/integrations/steam/sync` | Bearer (lanzarla / como va) |
| `GET` | `/integrations/playstation/status` | Bearer |
| `POST` | `/integrations/playstation/challenge` | Bearer |
| `POST` `DELETE` | `/integrations/playstation/connect` | Bearer |
| `POST` `GET` | `/integrations/playstation/sync` | Bearer (lanzarla / como va) |
| `GET` | `/friends`, `POST /friends/request`, `POST /friends/:id/accept` | Bearer |
| `GET` `POST` | `/circles`, `/circles/:id`, `/circles/:id/members` | Bearer (solo miembros) |
| `GET` | `/circles/:id/rankings?metric=` | Bearer (solo miembros) |
| `GET` | `/activity/feed` | Bearer |
| `GET` | `/activity/user/:username` | publico |

## Comandos

```bash
pnpm dev             # web + api en paralelo
pnpm build           # construye todo
pnpm test            # tests del backend
pnpm typecheck       # tipos de todo el monorepo
pnpm db:migrate      # aplica migraciones
pnpm db:seed         # plataformas
pnpm db:studio       # explorador de la base de datos
pnpm db:test:setup   # base aparte para las pruebas de integracion
pnpm docker:up       # postgres + redis
```

Las pruebas de integracion de la sincronizacion usan una base propia
(`gamecircle_test`) y nunca tocan la de desarrollo. Crea la base con
`pnpm db:test:setup` antes del primer `pnpm test`.

## Decisiones tecnicas que se apartan de la propuesta

| Propuesta | Aqui | Motivo |
| --- | --- | --- |
| Jest + Supertest | Vitest | NestJS 12 se publica como ESM y Jest 29 en modo CommonJS no puede importarlo |
| `url` en `schema.prisma` | `prisma.config.ts` + `@prisma/adapter-pg` | Prisma 7 elimino la url del schema y usa driver adapters |
| Discord dentro de las plataformas | tabla `AuthIdentity` aparte | Discord es identidad, no fuente de datos de juegos |

## Lo que queda fuera todavia

Del roadmap V2/V3 de la propuesta: rareza de logros en Steam, iconos de logros,
comentarios y reacciones en el feed, metas compartidas, retos, Year in Review y
aplicacion movil.

Dos apuntes tecnicos sobre la sincronizacion:

- **Los logros de Steam no traen icono.** Se leen de `GetPlayerAchievements`, que ya
  devuelve nombre y descripcion traducidos en una sola peticion. Los iconos
  estan en `GetSchemaForGame`, que seria una peticion mas por juego. Se anadira
  cuando exista una cola de trabajos.
- **La sincronizacion es sincrona.** Con una biblioteca grande la primera puede
  tardar minutos. Ahi es donde entran BullMQ y Redis, que ya esta levantado en
  el `docker-compose` esperando su turno.
