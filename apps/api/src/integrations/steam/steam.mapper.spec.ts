import { describe, expect, it } from 'vitest';
import {
  isSteamId64,
  mapAchievement,
  mapAchievements,
  mapGame,
  mapBorrowedPlaytimes,
  mapProfile,
  mapStoreCovers,
  parseSteamAppId,
  parseSteamInput,
  steamHeaderImage,
} from './steam.mapper';

describe('mapGame', () => {
  it('traduce un juego de la biblioteca al modelo de dominio', () => {
    const game = mapGame({
      appid: 1245620,
      name: 'ELDEN RING',
      playtime_forever: 7320,
      has_community_visible_stats: true,
    });

    expect(game).toEqual({
      externalGameId: '1245620',
      name: 'ELDEN RING',
      playtimeMinutes: 7320,
      coverUrl: steamHeaderImage(1245620),
      hasAchievements: true,
    });
  });

  it('sobrevive a un juego sin nombre ni horas', () => {
    const game = mapGame({ appid: 42 });

    expect(game.name).toBe('Steam app 42');
    expect(game.playtimeMinutes).toBe(0);
    expect(game.hasAchievements).toBe(false);
  });

  it('nunca devuelve horas negativas', () => {
    expect(mapGame({ appid: 1, playtime_forever: -30 }).playtimeMinutes).toBe(0);
  });
});

describe('mapBorrowedPlaytimes', () => {
  const game = (appid: number, playtime_forever: number) => ({ appid, playtime_forever });
  const library = [game(1, 10), game(2, 20), game(3, 30), game(4, 0)];

  it('devuelve solo lo jugado que no esta en la biblioteca', () => {
    const played = [...library, game(50, 500), game(60, 0)];

    expect([...mapBorrowedPlaytimes(library, played)]).toEqual([['50', 500]]);
  });

  it('no mezcla las horas si la API key es de otra persona', () => {
    const played = [game(1, 99), game(2, 20), game(3, 7), game(50, 500)];

    expect(mapBorrowedPlaytimes(library, played).size).toBe(0);
  });

  it('sin juegos en comun no se fia', () => {
    expect(mapBorrowedPlaytimes([], [game(50, 500)]).size).toBe(0);
  });
});

describe('mapStoreCovers', () => {
  it('monta la direccion con el hash y omite los juegos sin portada', () => {
    const covers = mapStoreCovers([
      { appid: 10, assets: { asset_url_format: 'steam/apps/10/${FILENAME}?t=5', header: 'abc/header.jpg' } },
      { appid: 20, assets: {} },
      {},
    ]);

    expect([...covers]).toEqual([
      ['10', 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/10/abc/header.jpg?t=5'],
    ]);
  });
});

describe('mapAchievement', () => {
  it('marca como conseguido y convierte la fecha de segundos a milisegundos', () => {
    const achievement = mapAchievement({
      apiname: 'ACH_KILL_BOSS',
      achieved: 1,
      unlocktime: 1_700_000_000,
      name: 'Cazador de dioses',
      description: 'Derrota al jefe final',
    });

    expect(achievement.unlocked).toBe(true);
    expect(achievement.unlockedAt).toEqual(new Date(1_700_000_000 * 1000));
    expect(achievement.name).toBe('Cazador de dioses');
  });

  it('un logro no conseguido no tiene fecha', () => {
    const achievement = mapAchievement({ apiname: 'ACH_X', achieved: 0, unlocktime: 0 });

    expect(achievement.unlocked).toBe(false);
    expect(achievement.unlockedAt).toBeNull();
  });

  it('un logro conseguido sin fecha registrada no inventa una', () => {
    const achievement = mapAchievement({ apiname: 'ACH_X', achieved: 1, unlocktime: 0 });

    expect(achievement.unlocked).toBe(true);
    expect(achievement.unlockedAt).toBeNull();
  });

  it('cae al identificador tecnico cuando Steam no traduce el nombre', () => {
    expect(mapAchievement({ apiname: 'ACH_7', achieved: 0, unlocktime: 0 }).name).toBe('ACH_7');
  });

  it('mantiene el orden y el numero de logros', () => {
    const mapped = mapAchievements([
      { apiname: 'A', achieved: 1, unlocktime: 1 },
      { apiname: 'B', achieved: 0, unlocktime: 0 },
      { apiname: 'C', achieved: 1, unlocktime: 2 },
    ]);

    expect(mapped.map((a) => a.externalAchievementId)).toEqual(['A', 'B', 'C']);
    expect(mapped.filter((a) => a.unlocked)).toHaveLength(2);
  });
});

describe('mapProfile', () => {
  it('normaliza el resumen del jugador', () => {
    const profile = mapProfile({
      steamid: '76561198000000000',
      personaname: 'Fabi',
      avatarfull: 'https://avatars.steamstatic.com/x_full.jpg',
      profileurl: 'https://steamcommunity.com/id/fabi/',
    });

    expect(profile.externalUserId).toBe('76561198000000000');
    expect(profile.username).toBe('Fabi');
  });

  it('deja en null lo que Steam no devuelve', () => {
    const profile = mapProfile({ steamid: '76561198000000000', personaname: '' });

    expect(profile.username).toBeNull();
    expect(profile.avatarUrl).toBeNull();
  });
});

describe('parseSteamInput', () => {
  it('acepta un SteamID64 suelto', () => {
    expect(parseSteamInput('76561198000000000')).toEqual({
      kind: 'steamId',
      steamId: '76561198000000000',
    });
  });

  it('extrae el id de una URL de perfil', () => {
    expect(parseSteamInput('https://steamcommunity.com/profiles/76561198000000000/')).toEqual({
      kind: 'steamId',
      steamId: '76561198000000000',
    });
  });

  it('detecta una URL personalizada', () => {
    expect(parseSteamInput('https://steamcommunity.com/id/fabi-mio/')).toEqual({
      kind: 'vanity',
      vanity: 'fabi-mio',
    });
  });

  it('trata un handle suelto como URL personalizada', () => {
    expect(parseSteamInput('  fabi_mio ')).toEqual({ kind: 'vanity', vanity: 'fabi_mio' });
  });

  it('rechaza basura', () => {
    expect(parseSteamInput('')).toBeNull();
    expect(parseSteamInput('no es una url ni un id')).toBeNull();
  });
});

describe('isSteamId64', () => {
  it('solo acepta ids de cuentas individuales', () => {
    expect(isSteamId64('76561198000000000')).toBe(true);
    expect(isSteamId64('12345678901234567')).toBe(false);
    expect(isSteamId64('7656119800000000')).toBe(false);
  });
});

describe('parseSteamAppId', () => {
  it('acepta un appId suelto', () => {
    expect(parseSteamAppId('1903340')).toBe(1903340);
    expect(parseSteamAppId('  409710  ')).toBe(409710);
  });

  it('extrae el appId de un enlace de la tienda', () => {
    expect(parseSteamAppId('https://store.steampowered.com/app/409710/BioShock_Remastered/')).toBe(
      409710,
    );
  });

  it('devuelve null para un nombre de juego', () => {
    expect(parseSteamAppId('Clair Obscur: Expedition 33')).toBeNull();
  });
});
