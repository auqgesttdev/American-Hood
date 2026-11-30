'use strict';

const http = require('http');
const crypto = require('crypto');
const { promisify } = require('util');
const { Server } = require('socket.io');
const { Pool } = require('pg');

const scrypt = promisify(crypto.scrypt);
const PORT = Number(process.env.PORT || 3000);
const DATABASE_URL = process.env.DATABASE_URL;
const TOKEN_SECRET = process.env.TOKEN_SECRET;
const ADMIN_NICK = String(process.env.ADMIN_NICK || 'auqgestt').trim().toLowerCase();
const ADMIN_SETUP_KEY = process.env.ADMIN_SETUP_KEY || '';
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30;

if (!DATABASE_URL) throw new Error('DATABASE_URL is missing. Add your Neon connection string in Render Environment.');
if (!TOKEN_SECRET || TOKEN_SECRET.length < 32) {
  throw new Error('TOKEN_SECRET is missing or too short. Add a random secret of at least 32 characters in Render Environment.');
}

const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: { rejectUnauthorized: true },
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000
});

async function initDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY,
      nickname TEXT NOT NULL,
      nickname_key TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      is_admin INTEGER NOT NULL DEFAULT 0,
      is_banned INTEGER NOT NULL DEFAULT 0,
      coins BIGINT NOT NULL DEFAULT 0,
      unlocked_skins TEXT NOT NULL DEFAULT '["default"]',
      current_skin TEXT NOT NULL DEFAULT 'default',
      unlocked_auras TEXT NOT NULL DEFAULT '["none"]',
      current_aura TEXT NOT NULL DEFAULT 'none',
      total_kills BIGINT NOT NULL DEFAULT 0,
      total_exp BIGINT NOT NULL DEFAULT 0,
      last_exp_award_at BIGINT NOT NULL DEFAULT 0,
      exp_daily_window BIGINT NOT NULL DEFAULT 0,
      exp_daily_amount BIGINT NOT NULL DEFAULT 0,
      coin_sync_window BIGINT NOT NULL DEFAULT 0,
      coin_sync_amount BIGINT NOT NULL DEFAULT 0,
      settings TEXT NOT NULL DEFAULT '{"sound":true,"music":false,"showCoords":false}',
      owned_vehicles TEXT NOT NULL DEFAULT '[]',
      created_at BIGINT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS bans (
      user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      reason TEXT NOT NULL DEFAULT 'Вы забанены владельцем',
      created_at BIGINT NOT NULL
    );
  `);
  await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS owned_vehicles TEXT NOT NULL DEFAULT '[]'");
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS total_exp BIGINT NOT NULL DEFAULT 0');
  await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS single_campaign JSONB NOT NULL DEFAULT '{}'::jsonb");
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS last_exp_award_at BIGINT NOT NULL DEFAULT 0');
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS exp_daily_window BIGINT NOT NULL DEFAULT 0');
  await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS exp_daily_amount BIGINT NOT NULL DEFAULT 0');
  console.log('Neon PostgreSQL database is ready');
}

const skinPrices = { default: 0, knight: 50, ranger: 100, mage: 150, noble: 300, ghost: 500 };
const auraPrices = { none: 0, fire: 150, ice: 200, nature: 250, magic: 400, golden: 600 };
const validSettings = new Set(['sound', 'music', 'showCoords']);
const rooms = new Map();
const PUBLIC_SERVER_ROOM_ID = '__PUBLIC_SERVER__';
const MAX_TOTAL_PLAYERS = 10;
const MAX_ROOM_PLAYERS = 4;
const userSockets = new Map();
const reconnectStates = new Map();
const loginAttempts = new Map();

const SPAWN_SAFE_X = 5000;
const SPAWN_SAFE_Y = 5000;
const SPAWN_SAFE_RADIUS = 230;
const MELEE_DAMAGE = 25;
const BULLET_DAMAGE = 30;
const MELEE_COOLDOWN_MS = 450;
const BULLET_COOLDOWN_MS = 180;
const MELEE_RANGE = 92;
const BULLET_MAX_RANGE = 760;

// Синхронизация общего состояния комнаты.
const WORLD_SYNC_MIN_INTERVAL_MS = 900;
const WORLD_SYNC_MAX_BYTES = 300000;
const WORLD_LIST_LIMITS = {
  lakes: 8,
  fishBobbers: 50,
  enemies: 180,
  trees: 600,
  bushes: 500,
  chests: 160,
  groundCoins: 300,
  medkits: 120,
  armors: 80,
  vehicles: 100,
  playerWalls: 250,
  thrownItems: 120,
  firePatches: 100,
  smokeClouds: 160,
  bloodPools: 40,
  buildings: 80,
  enemyBullets: 200
};
const WORLD_LIST_KEYS = Object.keys(WORLD_LIST_LIMITS);

function isInsideSpawnSafeZone(x, y, extra = 0) {
  return Math.hypot(Number(x) - SPAWN_SAFE_X, Number(y) - SPAWN_SAFE_Y)
    <= SPAWN_SAFE_RADIUS + extra;
}

function angleDifference(a, b) {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
}

function cleanCause(value) {
  const cause = String(value || 'неизвестная причина')
    .replace(/[<>]/g, '')
    .replace(/[\r\n]/g, '')
    .trim()
    .slice(0, 48);
  return cause || 'неизвестная причина';
}

function broadcastPlayer(roomId, player) {
  io.to(roomId).emit('playerMoved', { ...player });
}

function sendKillFeed(roomId, message) {
  io.to(roomId).emit('killFeed', {
    message: String(message).slice(0, 180),
    time: Date.now()
  });
}

async function findUserById(id) {
  const r = await pool.query('SELECT * FROM users WHERE id = $1', [id]);
  return r.rows[0] || null;
}

async function findUserByNick(key) {
  const r = await pool.query('SELECT * FROM users WHERE nickname_key = $1', [key]);
  return r.rows[0] || null;
}

function normalizeNick(value) {
  return String(value || '').normalize('NFKC').trim();
}

function nicknameKey(value) {
  return normalizeNick(value).toLocaleLowerCase('en-US');
}

function safeJson(value, fallback) {
  try {
    return JSON.parse(value);
  } catch (_) {
    return fallback;
  }
}


const CHARACTER_DEFAULTS = {skinColor:'#c58b62',hairStyle:'short',hairColor:'#39271f',eyeColor:'#2b211b',shirt:'#426b45',pants:'#35465b',hat:'none',accessory:'none'};
const CHARACTER_ALLOWED = {
skinColor:['#f1c9a5','#e6b18a','#d6a078','#bd8058','#a96f4d','#925b3e','#70452f','#4b3027','#e8b3a5','#a9c5d8'],
hairStyle:['short','spiky','long','mohawk','curly','bald','ponytail','bob','fringe'],
hairColor:['#211b1a','#39271f','#70452f','#b85b2a','#e3c36c','#a7a9a8','#e7e5df','#bd3d45','#3977c8','#8852b8','#43834b'],
eyeColor:['#553323','#55b8e8','#54a96a','#aab4bd','#d99a36','#a56bc9','#d34b4b','#171717'],
shirt:['#426b45','#65733b','#a43d3d','#356b9b','#292d32','#e5e5dc','#c69b32','#704b91','#328d87','#c66b32','#bd7190','#59644a'],
pants:['#35465b','#282b30','#b39a69','#43583a','#777d83','#67452f','#315b88','#d6d6d0','#713b48'],
hat:['none','cap','beanie','cowboy','helmet','crown','hood','beret','panama'],
accessory:['none','glasses','shades','mask','scarf','bandana','headphones','earring','respirator']
};
function sanitizeCharacter(input,fallback){
 const src=input&&typeof input==='object'?input:{},old=fallback&&typeof fallback==='object'?fallback:{},out={...CHARACTER_DEFAULTS};
 for(const key of Object.keys(CHARACTER_DEFAULTS)){const value=src[key]!==undefined?src[key]:old[key];if(CHARACTER_ALLOWED[key].includes(value))out[key]=value;}
 return out;
}

function levelFromExperience(totalExp) {
  let exp = Math.max(0, Math.floor(Number(totalExp) || 0));
  let level = 0;
  while (level < 100) {
    const needed = 100 * (level + 1);
    if (exp < needed) break;
    exp -= needed;
    level++;
  }
  return level;
}

async function awardExperience(userId, amount, cooldownMs) {
  const now = Date.now();
  const safeAmount = amount === 50 ? 50 : 20;
  const dailyCap = 1000;
  // Rate limit and rolling 24-hour cap are enforced atomically in PostgreSQL,
  // so reconnecting, opening extra sockets or restarting Render cannot reset them.
  const result = await pool.query(
    `UPDATE users SET
       total_exp=LEAST(total_exp + $1, 9007199254740991),
       last_exp_award_at=$2,
       exp_daily_window=CASE WHEN exp_daily_window <= $2 - 86400000 THEN $2 ELSE exp_daily_window END,
       exp_daily_amount=CASE WHEN exp_daily_window <= $2 - 86400000 THEN $1 ELSE exp_daily_amount + $1 END
     WHERE id=$3
       AND last_exp_award_at <= $4
       AND (CASE WHEN exp_daily_window <= $2 - 86400000 THEN $1 ELSE exp_daily_amount + $1 END) <= $5
     RETURNING *`,
    [safeAmount, now, userId, now - cooldownMs, dailyCap]
  );
  return result.rows[0] || null;
}

function publicProfile(row) {
  return {
    id: Number(row.id),
    nickname: row.nickname,
    isAdmin: !!row.is_admin,
    coins: Number(row.coins),
    unlockedSkins: safeJson(row.unlocked_skins, ['default']),
    currentSkin: row.current_skin,
    unlockedAuras: safeJson(row.unlocked_auras, ['none']),
    currentAura: row.current_aura,
    totalKills: Number(row.total_kills),
    totalExp: Number(row.total_exp) || 0,
    level: levelFromExperience(row.total_exp),
    ownedVehicles: safeJson(row.owned_vehicles, []),
    settings: safeJson(row.settings, {
      sound: true,
      music: false,
      showCoords: false
    })
  };
}

function signToken(userId) {
  const payload = Buffer.from(JSON.stringify({
    uid: Number(userId),
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS
  })).toString('base64url');

  const sig = crypto.createHmac('sha256', TOKEN_SECRET)
    .update(payload)
    .digest('base64url');

  return payload + '.' + sig;
}

async function verifyToken(token) {
  if (typeof token !== 'string' || token.length > 2048) return null;

  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const expected = crypto.createHmac('sha256', TOKEN_SECRET)
    .update(parts[0])
    .digest();

  let actual;

  try {
    actual = Buffer.from(parts[1], 'base64url');
  } catch (_) {
    return null;
  }

  if (actual.length !== expected.length ||
      !crypto.timingSafeEqual(actual, expected)) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(parts[0], 'base64url').toString('utf8')
    );

    if (!payload.uid || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }

    const user = await findUserById(payload.uid);

    if (!user || user.is_banned) return null;

    return user;
  } catch (_) {
    return null;
  }
}

async function hashPassword(password, salt) {
  const derived = await scrypt(password, salt, 64);
  return derived.toString('hex');
}

function passwordMatches(a, b) {
  const aa = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');

  return aa.length === bb.length &&
    crypto.timingSafeEqual(aa, bb);
}

function bearer(req) {
  const value = req.headers.authorization || '';
  return value.startsWith('Bearer ') ? value.slice(7) : '';
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';

    req.on('data', chunk => {
      body += chunk;

      if (body.length > 32 * 1024) {
        reject(new Error('Слишком большой запрос'));
        req.destroy();
      }
    });

    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (_) {
        reject(new Error('Некорректный JSON'));
      }
    });

    req.on('error', reject);
  });
}

function corsOrigin(req) {
  const configured = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map(x => x.trim()).filter(Boolean)
    : null;

  const origin = req && req.headers && req.headers.origin;

  if (!configured || !configured.length) return '*';

  return origin && configured.includes(origin)
    ? origin
    : configured[0];
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
    'Access-Control-Allow-Origin': corsOrigin(res.req),
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
  });

  res.end(JSON.stringify(data));
}

async function authUser(req) {
  return verifyToken(bearer(req));
}

function boundedInt(value, min, max, fallback) {
  const n = Number(value);

  return Number.isFinite(n)
    ? Math.max(min, Math.min(max, Math.floor(n)))
    : fallback;
}

function sanitizeProfileInput(body, old) {
  const coins = boundedInt(
    body.coins, 0, 100000000, Number(old.coins)
  );

  const totalKills = boundedInt(
    body.totalKills, 0, 100000000, Number(old.total_kills)
  );

  const skins = Array.isArray(body.unlockedSkins)
    ? [...new Set(
        body.unlockedSkins.filter(
          x => Object.prototype.hasOwnProperty.call(skinPrices, x)
        )
      )].slice(0, 20)
    : safeJson(old.unlocked_skins, ['default']);

  const auras = Array.isArray(body.unlockedAuras)
    ? [...new Set(
        body.unlockedAuras.filter(
          x => Object.prototype.hasOwnProperty.call(auraPrices, x)
        )
      )].slice(0, 20)
    : safeJson(old.unlocked_auras, ['none']);

  if (!skins.includes('default')) skins.unshift('default');
  if (!auras.includes('none')) auras.unshift('none');

  const currentSkin = skins.includes(body.currentSkin)
    ? body.currentSkin
    : (skins.includes(old.current_skin) ? old.current_skin : 'default');

  const currentAura = auras.includes(body.currentAura)
    ? body.currentAura
    : (auras.includes(old.current_aura) ? old.current_aura : 'none');

  const oldSettings = safeJson(old.settings, {
    sound: true,
    music: false,
    showCoords: false
  });

  const settings = { ...oldSettings };
  settings.character = sanitizeCharacter(oldSettings.character, CHARACTER_DEFAULTS);

  if (body.settings && typeof body.settings === 'object') {
    for (const key of validSettings) {
      if (typeof body.settings[key] === 'boolean') settings[key] = body.settings[key];
    }
    if (body.settings.character && typeof body.settings.character === 'object') {
      settings.character = sanitizeCharacter(body.settings.character, settings.character);
    }
  }

  return {
    coins,
    totalKills,
    skins,
    auras,
    currentSkin,
    currentAura,
    settings
  };
}

async function saveProfileFromClient(userId, body) {
  const old = await findUserById(userId);
  if (!old) return null;

  const p = sanitizeProfileInput(body, old);

  await pool.query(
    'UPDATE users SET coins=$1, unlocked_skins=$2, current_skin=$3, unlocked_auras=$4, current_aura=$5, total_kills=$6, settings=$7 WHERE id=$8',
    [
      p.coins,
      JSON.stringify(p.skins),
      p.currentSkin,
      JSON.stringify(p.auras),
      p.currentAura,
      p.totalKills,
      JSON.stringify(p.settings),
      userId
    ]
  );

  return publicProfile(await findUserById(userId));
}

function totalConnectedPlayers() {
  let total = 0;
  for (const room of rooms.values()) total += Object.keys(room.players || {}).length;
  return total;
}

function restoreReconnectPlayer(uid, roomId, basePlayer, socketId) {
  const saved = reconnectStates.get(uid);
  if (!saved) return { ...basePlayer, id: socketId, userId: uid };
  reconnectStates.delete(uid);
  if (saved.roomId !== roomId || saved.expiresAt < Date.now()) {
    return { ...basePlayer, id: socketId, userId: uid };
  }
  return {
    ...basePlayer, ...saved.player,
    id: socketId, userId: uid,
    nickname: basePlayer.nickname, skin: basePlayer.skin, isAdmin: !!basePlayer.isAdmin,
  };
}

function detachFromRoom(socket) {
  if (!socket.roomId) return;

  const roomId = socket.roomId;
  const room = rooms.get(roomId);

  if (room) {
    delete room.players[socket.id];
    if (room.pet && room.pet.ownerId === socket.id) {
      room.pet = null;
      io.to(roomId).emit('petState', { type:'cat', active:false });
    }
    socket.to(roomId).emit('playerLeft', socket.id);

    // Если ведущий покинул комнату, назначаем следующего игрока.
    if (room.hostId === socket.id) {
      room.hostId = Object.keys(room.players)[0] || null;

      if (room.hostId) {
        io.to(roomId).emit('roomHostChanged', {
          hostId: room.hostId
        });
      }
    }

    if (Object.keys(room.players).length === 0) {
      rooms.delete(roomId);
    }
  }

  socket.leave(roomId);
  socket.roomId = null;
}

function cleanWorldSnapshot(data) {
  const clean = {};

  for (const key of WORLD_LIST_KEYS) {
    if (!Array.isArray(data[key])) continue;

    // Ограничиваем число элементов, чтобы клиент не мог отправить
    // бесконечно большой массив в комнату.
    clean[key] = data[key].slice(0, WORLD_LIST_LIMITS[key]);
  }

  clean.dayPhase = Number.isFinite(Number(data.dayPhase))
    ? Math.max(0, Math.min(1, Number(data.dayPhase)))
    : 0;

  clean.currentWeather = ['clear', 'rain', 'storm', 'fog', 'snow', 'sand'].includes(data.currentWeather)
    ? data.currentWeather
    : 'clear';

  clean.weatherTimer = Math.max(
    0,
    Math.min(3600, Number(data.weatherTimer) || 0)
  );

  clean.weatherDuration = Math.max(
    1,
    Math.min(3600, Number(data.weatherDuration) || 120)
  );

  if (Array.isArray(clean.bloodPools)) {
    const now = Date.now();
    clean.bloodPools = clean.bloodPools.slice(-40).filter(item =>
      item && Number.isFinite(Number(item.x)) && Number.isFinite(Number(item.y)) &&
      Number(item.x) >= 0 && Number(item.x) <= 10000 &&
      Number(item.y) >= 0 && Number(item.y) <= 10000 &&
      Number.isFinite(Number(item.createdAt)) && now - Number(item.createdAt) < 5000
    ).map(item => ({ x:Number(item.x), y:Number(item.y), boss:item.boss===true, createdAt:Number(item.createdAt) }));
  }

  clean.worldTime = Date.now();

  return clean;
}


function mergeServerWorldState(room, clean) {
  const previous = room.worldState;
  const now = Date.now();

  if (!Array.isArray(room.playerWalls)) {
    room.playerWalls = Array.isArray(clean.playerWalls) ? clean.playerWalls : [];
  }
  // Стены ведутся сервером отдельно: снимок ведущего не должен возвращать
  // уже повреждённые или уничтоженные стены.
  clean.playerWalls = room.playerWalls;

  if (!previous) return clean;

  const preserveFlag = (next, old, flag, extraFields) => {
    if (!Array.isArray(next) || !Array.isArray(old)) return;
    for (let i = 0; i < Math.min(next.length, old.length); i++) {
      if (!next[i] || !old[i] || old[i][flag] !== true) continue;
      next[i][flag] = true;
      if (extraFields) {
        for (const field of extraFields) {
          if (old[i][field] !== undefined) next[i][field] = old[i][field];
        }
      }
    }
  };

  preserveFlag(clean.trees, previous.trees, 'cut');
  preserveFlag(clean.vehicles, previous.vehicles, 'found');

  if (Array.isArray(clean.chests) && Array.isArray(previous.chests)) {
    for (let i = 0; i < Math.min(clean.chests.length, previous.chests.length); i++) {
      const old = previous.chests[i], next = clean.chests[i];
      if (old && next && old.opened === true && Number(old.respawnAt) > now) {
        next.opened = true;
        next.respawnAt = Number(old.respawnAt);
      }
    }
  }

  if (Array.isArray(clean.buildings) && Array.isArray(previous.buildings)) {
    for (let i = 0; i < Math.min(clean.buildings.length, previous.buildings.length); i++) {
      const old = previous.buildings[i], next = clean.buildings[i];
      if (!old || !next) continue;
      if (Number(old.searchedUntil) > now) {
        next.searchedUntil = Math.max(Number(next.searchedUntil) || 0, Number(old.searchedUntil));
      }
      if (Array.isArray(old.lootCrates) && Array.isArray(next.lootCrates)) {
        for (let j = 0; j < Math.min(old.lootCrates.length, next.lootCrates.length); j++) {
          const oldCrate = old.lootCrates[j], nextCrate = next.lootCrates[j];
          if (oldCrate && nextCrate && oldCrate.looted === true && Number(oldCrate.respawnAt) > now) {
            nextCrate.looted = true;
            nextCrate.respawnAt = Number(oldCrate.respawnAt);
          }
        }
      }
    }
  }

  for (const key of ['medkits', 'armors']) {
    const next = clean[key], old = previous[key];
    if (!Array.isArray(next) || !Array.isArray(old)) continue;
    for (let i = 0; i < Math.min(next.length, old.length); i++) {
      if (next[i] && old[i] && old[i].active === false && Number(old[i].respawnAt) > now) {
        next[i].active = false;
        next[i].respawnAt = Number(old[i].respawnAt);
      }
    }
  }

  // Подобранные монеты удаляются сервером. Короткий tombstone защищает
  // от возврата монеты устаревшим снимком ведущего.
  room.collectedCoinTombstones = (room.collectedCoinTombstones || [])
    .filter(item => now - item.at < 70000);
  if (Array.isArray(clean.groundCoins) && room.collectedCoinTombstones.length) {
    clean.groundCoins = clean.groundCoins.filter(coin =>
      !room.collectedCoinTombstones.some(item =>
        Math.hypot(Number(coin.x) - item.x, Number(coin.y) - item.y) < 24
      )
    );
  }

  // Состояния NPC, полученные от атак других игроков, переживают один
  // запоздавший snapshot ведущего.
  const overrides = room.enemyStateOverrides || Object.create(null);
  if (Array.isArray(clean.enemies)) {
    for (const [indexText, entry] of Object.entries(overrides)) {
      const index = Number(indexText);
      if (now - entry.at > 3000) {
        delete overrides[indexText];
        continue;
      }
      const enemy = clean.enemies[index];
      if (!enemy || !entry.enemy) continue;
      enemy.hp = boundedInt(entry.enemy.hp, 0, 500, Number(enemy.hp) || 0);
      enemy.respawnAt = boundedInt(entry.enemy.respawnAt, 0, now + 3600000, Number(enemy.respawnAt) || 0);
      if (enemy.hp <= 0) enemy.state = 'idle';
    }
  }

  return clean;
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Vary': 'Origin',
      'Access-Control-Allow-Origin': corsOrigin(req),
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS'
    });

    return res.end();
  }

  const url = new URL(req.url, 'http://localhost');

  try {
    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8'
      });

      return res.end('Forest Robber server OK');
    }

    if (req.method === 'GET' && url.pathname === '/health') {
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === 'POST' && url.pathname === '/api/register') {
      const body = await readBody(req);
      const nickname = normalizeNick(body.nickname);
      const key = nicknameKey(nickname);
      const password = String(body.password || '');

      if (!/^[\p{L}\p{N}_-]{3,16}$/u.test(nickname)) {
        return sendJson(res, 400, {
          error: 'Ник: 3–16 символов, буквы, цифры, _ или -'
        });
      }

      if (password.length < 8 || password.length > 128) {
        return sendJson(res, 400, {
          error: 'Пароль должен содержать от 8 до 128 символов'
        });
      }

      if (await findUserByNick(key)) {
        return sendJson(res, 409, {
          error: 'Этот никнейм уже занят'
        });
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = await hashPassword(password, salt);

      const wantsAdmin = key === ADMIN_NICK &&
        ADMIN_SETUP_KEY &&
        String(body.adminSetupKey || '') === ADMIN_SETUP_KEY;

      if (key === ADMIN_NICK && ADMIN_SETUP_KEY && !wantsAdmin) {
        return sendJson(res, 403, {
          error: 'Для регистрации этого ника требуется ключ владельца'
        });
      }

      try {
        const result = await pool.query(
          'INSERT INTO users (nickname,nickname_key,password_hash,password_salt,is_admin,created_at) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
          [
            nickname,
            key,
            passwordHash,
            salt,
            wantsAdmin ? 1 : 0,
            Date.now()
          ]
        );

        const row = await findUserById(result.rows[0].id);

        return sendJson(res, 201, {
          token: signToken(row.id),
          profile: publicProfile(row)
        });
      } catch (e) {
        if (e.code === '23505') {
          return sendJson(res, 409, {
            error: 'Этот никнейм уже занят'
          });
        }

        throw e;
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/login') {
      const body = await readBody(req);
      const key = nicknameKey(body.nickname);
      const ip = req.socket.remoteAddress || 'unknown';

      const attempt = loginAttempts.get(ip) || {
        count: 0,
        until: 0
      };

      if (attempt.until > Date.now() && attempt.count >= 12) {
        return sendJson(res, 429, {
          error: 'Слишком много попыток. Попробуйте позже.'
        });
      }

      const row = await findUserByNick(key);
      const password = String(body.password || '');

      let ok = false;

      if (row && password.length <= 128) {
        const candidate = await hashPassword(
          password,
          row.password_salt
        );

        ok = passwordMatches(candidate, row.password_hash);
      }

      if (!ok || (row && row.is_banned)) {
        attempt.count += 1;
        attempt.until = Date.now() + 10 * 60 * 1000;
        loginAttempts.set(ip, attempt);

        return sendJson(res, 401, {
          error: 'Неверный никнейм или пароль'
        });
      }

      loginAttempts.delete(ip);

      return sendJson(res, 200, {
        token: signToken(row.id),
        profile: publicProfile(row)
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/profile') {
      const user = await authUser(req);

      if (!user) {
        return sendJson(res, 401, {
          error: 'Сессия истекла. Войдите снова.'
        });
      }

      return sendJson(res, 200, {
        profile: publicProfile(user)
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/leaderboard') {
      const user = await authUser(req);
      if (!user) return sendJson(res, 401, { error: 'Требуется вход' });
      const result = await pool.query('SELECT id, nickname, total_exp, coins FROM users');
      const players = result.rows.map(row => ({
        nickname: row.nickname,
        level: levelFromExperience(row.total_exp),
        totalExp: Number(row.total_exp) || 0,
        coins: Number(row.coins) || 0,
        isYou: Number(row.id) === Number(user.id)
      })).sort((a, b) => b.level - a.level || b.coins - a.coins || b.totalExp - a.totalExp || a.nickname.localeCompare(b.nickname)).slice(0, 100)
        .map((player, index) => ({ ...player, rank: index + 1 }));
      return sendJson(res, 200, { players });
    }

    if (req.method === 'POST' && url.pathname === '/api/progress/award') {
      const user = await authUser(req);
      if (!user) return sendJson(res, 401, { error: 'Требуется вход' });
      const body = await readBody(req);
      const isBoss = body.kind === 'boss';
      const amount = isBoss ? 50 : 20;
      const updated = await awardExperience(user.id, amount, isBoss ? 30000 : 10000);
      const profile = publicProfile(updated || await findUserById(user.id));
      return sendJson(res, 200, { profile, accepted: !!updated, awardedExp: updated ? amount : 0 });
    }

    if (req.method === 'POST' && url.pathname === '/api/market/purchase') {
      const user = await authUser(req);
      if (!user) return sendJson(res, 401, { error: 'Требуется вход' });
      const body = await readBody(req);
      const catalog = {
        ammo: { price: 100, grant: { ammo: 40 } },
        medkit: { price: 100, grant: { heal: 40 } },
        armor: { price: 250, grant: { armor: 100 } },
        wood: { price: 100, grant: { wood: 15 } },
        pistol: { price: 650, grant: { pistol: true } },
        grenade: { price: 180, grant: { grenades: 2 } },
        molotov: { price: 150, grant: { molotovs: 2 } },
        bike: { price: 2500, vehicle: 'bike', grant: {} },
        bicycle: { price: 1000, vehicle: 'bicycle', grant: {} },
        car: { price: 5000, vehicle: 'car', grant: {} }
      };
      const itemId = String(body.item || '');
      const item = catalog[itemId];
      if (!item) return sendJson(res, 400, { error: 'Такого товара нет' });
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const locked = await client.query('SELECT * FROM users WHERE id=$1 FOR UPDATE', [user.id]);
        const row = locked.rows[0];
        if (!row) {
          await client.query('ROLLBACK');
          return sendJson(res, 404, { error: 'Аккаунт не найден' });
        }
        const ownedVehicles = safeJson(row.owned_vehicles, []);
        if (item.vehicle && ownedVehicles.includes(item.vehicle)) {
          await client.query('ROLLBACK');
          return sendJson(res, 409, { error: 'Этот транспорт уже куплен и навсегда закреплён за аккаунтом' });
        }
        if (Number(row.coins) < item.price) {
          await client.query('ROLLBACK');
          return sendJson(res, 400, { error: 'Недостаточно монет' });
        }
        const nextVehicles = item.vehicle ? [...new Set([...ownedVehicles, item.vehicle])] : ownedVehicles;
        await client.query('UPDATE users SET coins=coins-$1, owned_vehicles=$2 WHERE id=$3', [item.price, JSON.stringify(nextVehicles), user.id]);
        await client.query('COMMIT');
        return sendJson(res, 200, { profile: publicProfile(await findUserById(user.id)), item: itemId, grant: item.grant, vehicle: item.vehicle || null });
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally { client.release(); }
    }

    if (req.method === 'POST' && url.pathname === '/api/profile/unlock-cosmetic') {
      const user = await authUser(req);
      if (!user) return sendJson(res, 401, { error: 'Требуется вход' });
      const body = await readBody(req);
      const type = body.type === 'skin' ? 'skin' : body.type === 'aura' ? 'aura' : '';
      const id = String(body.id || '');
      if (!type || !(type === 'skin' ? Object.prototype.hasOwnProperty.call(skinPrices, id) && id !== 'default' : Object.prototype.hasOwnProperty.call(auraPrices, id) && id !== 'none')) {
        return sendJson(res, 400, { error: 'Некорректная награда' });
      }
      const row = await findUserById(user.id);
      if (!row) return sendJson(res, 404, { error: 'Аккаунт не найден' });
      const column = type === 'skin' ? 'unlocked_skins' : 'unlocked_auras';
      const fallback = type === 'skin' ? ['default'] : ['none'];
      const unlocked = safeJson(row[column], fallback);
      if (!unlocked.includes(id)) unlocked.push(id);
      await pool.query(`UPDATE users SET ${column}=$1 WHERE id=$2`, [JSON.stringify(unlocked), user.id]);
      return sendJson(res, 200, { profile: publicProfile(await findUserById(user.id)) });
    }

    if (req.method === 'GET' && url.pathname === '/api/single-campaign') {
      const user = await authUser(req);
      if (!user) return sendJson(res, 401, { error: 'Требуется вход' });
      const result = await pool.query('SELECT single_campaign FROM users WHERE id=$1', [user.id]);
      return sendJson(res, 200, { campaign: result.rows[0] && result.rows[0].single_campaign || {} });
    }
    if (req.method === 'PUT' && url.pathname === '/api/single-campaign') {
      const user = await authUser(req);
      if (!user) return sendJson(res, 401, { error: 'Требуется вход' });
      const body = await readBody(req);
      const campaign = body && body.campaign && typeof body.campaign === 'object' && !Array.isArray(body.campaign) ? body.campaign : null;
      if (!campaign) return sendJson(res, 400, { error: 'Некорректное сохранение кампании' });
      const encoded = JSON.stringify(campaign);
      if (encoded.length > 500000) return sendJson(res, 413, { error: 'Сохранение слишком большое' });
      await pool.query('UPDATE users SET single_campaign=$1::jsonb WHERE id=$2', [encoded, user.id]);
      return sendJson(res, 200, { saved: true });
    }

    if (req.method === 'POST' && url.pathname === '/api/profile/sync') {
      const user = await authUser(req);

      if (!user) {
        return sendJson(res, 401, {
          error: 'Требуется вход'
        });
      }

      const body = await readBody(req);
      const row = await findUserById(user.id);
      const now = Date.now();

      let windowStart = Number(row.coin_sync_window) || 0;
      let windowAmount = Number(row.coin_sync_amount) || 0;

      if (now - windowStart >= 60000) {
        windowStart = now;
        windowAmount = 0;
      }

      const requested = boundedInt(
        body.earnedCoins, 0, 100000, 0
      );

      const accepted = Math.min(
        requested,
        Math.max(0, 40 - windowAmount)
      );

      const totalKills = boundedInt(
        body.totalKills,
        0,
        100000000,
        Number(row.total_kills)
      );

      const oldSettings = safeJson(row.settings, {
        sound: true,
        music: false,
        showCoords: false
      });

      const settings = { ...oldSettings };
      settings.character = sanitizeCharacter(oldSettings.character, CHARACTER_DEFAULTS);

      if (body.settings && typeof body.settings === 'object') {
        for (const key of validSettings) {
          if (typeof body.settings[key] === 'boolean') settings[key] = body.settings[key];
        }
        if (body.settings.character && typeof body.settings.character === 'object') {
          settings.character = sanitizeCharacter(body.settings.character, settings.character);
        }
      }

      await pool.query(
        'UPDATE users SET coins=LEAST(coins + $1, 100000000), total_kills=$2, settings=$3, coin_sync_window=$4, coin_sync_amount=$5 WHERE id=$6',
        [
          accepted,
          totalKills,
          JSON.stringify(settings),
          windowStart,
          windowAmount + accepted,
          user.id
        ]
      );

      const profile = publicProfile(
        await findUserById(user.id)
      );

      return sendJson(res, 200, {
        profile,
        acceptedCoins: accepted,
        cappedCoins: requested - accepted
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/admin/grant-self') {
      const user = await authUser(req);

      if (!user || !user.is_admin) {
        return sendJson(res, 403, {
          error: 'Недостаточно прав'
        });
      }

      const body = await readBody(req);
      const amount = boundedInt(body.amount, 1, 100000000, 1000);
      await pool.query('UPDATE users SET coins=LEAST(coins + $1, 100000000) WHERE id=$2', [amount, user.id]);
      return sendJson(res, 200, { profile: publicProfile(await findUserById(user.id)) });
    }

    if (req.method === 'POST' && url.pathname === '/api/admin/grant-self-exp') {
      const user = await authUser(req);
      if (!user || !user.is_admin) return sendJson(res, 403, { error: 'Недостаточно прав' });
      const body = await readBody(req);
      const amount = boundedInt(body.amount, 1, 1000000000, 100);
      await pool.query('UPDATE users SET total_exp=LEAST(total_exp + $1, 9007199254740991) WHERE id=$2', [amount, user.id]);
      return sendJson(res, 200, { profile: publicProfile(await findUserById(user.id)) });
    }

    if (req.method === 'POST' && url.pathname === '/api/admin/grant-user') {
      const admin = await authUser(req);
      if (!admin || !admin.is_admin) return sendJson(res, 403, { error: 'Недостаточно прав' });
      const body = await readBody(req);
      const nickname = normalizeNick(body.nickname);
      const key = nicknameKey(nickname);
      const amount = boundedInt(body.amount, 1, 100000000, 100);
      const kind = body.kind === 'exp' ? 'exp' : 'coins';
      if (!/^[\\p{L}\\p{N}_-]{3,16}$/u.test(nickname)) return sendJson(res, 400, { error: 'Укажи точный ник игрока' });
      const target = await findUserByNick(key);
      if (!target) return sendJson(res, 404, { error: 'Игрок не найден' });
      if (kind === 'exp') await pool.query('UPDATE users SET total_exp=LEAST(total_exp + $1, 9007199254740991) WHERE id=$2', [amount, target.id]);
      else await pool.query('UPDATE users SET coins=LEAST(coins + $1, 100000000) WHERE id=$2', [amount, target.id]);
      return sendJson(res, 200, { profile: publicProfile(await findUserById(target.id)), message: 'Награда выдана игроку ' + target.nickname });
    }

    if (req.method === 'POST' && url.pathname === '/api/admin/unlock-auras') {
      const user = await authUser(req);

      if (!user || !user.is_admin) {
        return sendJson(res, 403, {
          error: 'Недостаточно прав'
        });
      }

      await pool.query(
        `UPDATE users SET unlocked_auras='["none","fire","ice","nature","magic","golden"]' WHERE id=$1`,
        [user.id]
      );

      return sendJson(res, 200, {
        profile: publicProfile(await findUserById(user.id))
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/shop/purchase') {
      const user = await authUser(req);

      if (!user) {
        return sendJson(res, 401, {
          error: 'Требуется вход'
        });
      }

      const body = await readBody(req);
      const type = body.type === 'aura'
        ? 'aura'
        : body.type === 'skin'
          ? 'skin'
          : '';

      const id = String(body.id || '');

      const price = type === 'skin'
        ? skinPrices[id]
        : type === 'aura'
          ? auraPrices[id]
          : undefined;

      if (price === undefined || price <= 0) {
        return sendJson(res, 400, {
          error: 'Неизвестный предмет'
        });
      }

      const table = type === 'skin'
        ? 'unlocked_skins'
        : 'unlocked_auras';

      const current = await findUserById(user.id);
      const owned = safeJson(current[table], []);

      if (owned.includes(id)) {
        return sendJson(res, 409, {
          error: 'Предмет уже куплен'
        });
      }

      if (Number(current.coins) < price) {
        return sendJson(res, 400, {
          error: 'Недостаточно монет'
        });
      }

      const next = [...owned, id];
      const nextCoins = Number(current.coins) - price;

      if (type === 'skin') {
        await pool.query(
          'UPDATE users SET coins=$1, unlocked_skins=$2, current_skin=$3 WHERE id=$4',
          [nextCoins, JSON.stringify(next), id, user.id]
        );
      } else {
        await pool.query(
          'UPDATE users SET coins=$1, unlocked_auras=$2, current_aura=$3 WHERE id=$4',
          [nextCoins, JSON.stringify(next), id, user.id]
        );
      }

      return sendJson(res, 200, {
        profile: publicProfile(await findUserById(user.id))
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/shop/select') {
      const user = await authUser(req);

      if (!user) {
        return sendJson(res, 401, {
          error: 'Требуется вход'
        });
      }

      const body = await readBody(req);
      const id = String(body.id || '');

      if (body.type === 'skin') {
        const row = await findUserById(user.id);
        const owned = safeJson(row.unlocked_skins, ['default']);

        if (!owned.includes(id)) {
          return sendJson(res, 403, {
            error: 'Этот скин не куплен'
          });
        }

        await pool.query(
          'UPDATE users SET current_skin=$1 WHERE id=$2',
          [id, user.id]
        );
      } else if (body.type === 'aura') {
        const row = await findUserById(user.id);
        const owned = safeJson(row.unlocked_auras, ['none']);

        if (!owned.includes(id)) {
          return sendJson(res, 403, {
            error: 'Эта аура не куплена'
          });
        }

        await pool.query(
          'UPDATE users SET current_aura=$1 WHERE id=$2',
          [id, user.id]
        );
      } else {
        return sendJson(res, 400, {
          error: 'Неизвестный тип предмета'
        });
      }

      return sendJson(res, 200, {
        profile: publicProfile(await findUserById(user.id))
      });
    }

    return sendJson(res, 404, {
      error: 'Не найдено'
    });
  } catch (error) {
    console.error('HTTP error:', error);

    if (!res.headersSent) {
      sendJson(res, 500, {
        error: 'Внутренняя ошибка сервера'
      });
    }
  }
});

const io = new Server(server, {
  // Более терпимый heartbeat для мобильных сетей и фонового режима Android.
  pingInterval: 25000,
  pingTimeout: 60000,
  connectTimeout: 30000,
  cors: {
    origin: process.env.CORS_ORIGIN
      ? process.env.CORS_ORIGIN.split(',').map(x => x.trim())
      : '*',
    methods: ['GET', 'POST']
  },
  // Снимки мира могут быть больше обычных сообщений Socket.IO.
  maxHttpBufferSize: 1e6
});

io.use(async (socket, next) => {
  try {
    const user = await verifyToken(
      socket.handshake.auth && socket.handshake.auth.token
    );

    if (!user) return next(new Error('AUTH_REQUIRED'));

    socket.user = user;
    next();
  } catch (error) {
    console.error('Socket authentication error:', error);
    // Ошибка БД/временный сбой сервера — не повод разлогинивать игрока.
    next(new Error('SERVER_UNAVAILABLE'));
  }
});

io.on('connection', socket => {
  const uid = socket.user.id;

  if (!userSockets.has(uid)) {
    userSockets.set(uid, new Set());
  }

  userSockets.get(uid).add(socket.id);

  socket.on('ownerMonitorRequest', async () => {
    try {
      const owner = await findUserById(uid);
      if (!owner || !owner.is_admin) {
        return socket.emit('adminError', { message: 'Недостаточно прав владельца' });
      }

      const roomList = [];
      let publicPlayers = [];
      for (const [roomId, room] of rooms.entries()) {
        const players = Object.values(room.players || {}).map(player => ({
          nickname: String(player.nickname || 'Игрок').slice(0, 32),
          isHost: !!(room.hostId && player.id === room.hostId)
        }));
        if (roomId === PUBLIC_SERVER_ROOM_ID) {
          publicPlayers = players;
        } else if (players.length) {
          roomList.push({
            code: roomId,
            count: players.length,
            host: players.find(player => player.isHost)?.nickname || 'Нет ведущего',
            players
          });
        }
      }

      socket.emit('ownerMonitorData', {
        generatedAt: Date.now(),
        online: totalConnectedPlayers(),
        maxOnline: MAX_TOTAL_PLAYERS,
        publicServer: { count: publicPlayers.length, players: publicPlayers },
        rooms: roomList,
        roomCount: roomList.length,
        uptimeSeconds: Math.floor(process.uptime()),
        memory: process.memoryUsage().rss,
        socketConnections: io.engine.clientsCount
      });
    } catch (error) {
      console.error('ownerMonitorRequest error:', error);
      socket.emit('adminError', { message: 'Не удалось получить статистику сервера' });
    }
  });

  socket.on('joinRoom', async (data = {}) => {
    try {
      const roomId = String(data.roomId || '')
        .trim()
        .toUpperCase()
        .slice(0, 12);

      if (!/^[A-Z0-9_-]{3,12}$/.test(roomId)) {
        return socket.emit('roomError', {
          message: 'Некорректный код комнаты'
        });
      }

      detachFromRoom(socket);

      if (totalConnectedPlayers() >= MAX_TOTAL_PLAYERS) {
        return socket.emit('roomError', { message: 'Сервер заполнен (максимум 10 игроков)' });
      }

      let room = rooms.get(roomId);

      if (!room) {
        room = {
          players: Object.create(null),
          hostId: null,
          worldState: null,
          playerWalls: [],
          worldRevision: 0,
          lastWorldUpdateAt: 0
        };
        rooms.set(roomId, room);
      }

      const existing = Object.values(room.players)
        .find(p => p.userId === uid);

      if (existing) {
        return socket.emit('roomError', {
          message: 'Этот аккаунт уже находится в комнате'
        });
      }

      if (Object.keys(room.players).length >= MAX_ROOM_PLAYERS) {
        return socket.emit('roomError', {
          message: 'Комната заполнена (максимум 4 игрока)'
        });
      }

      const profileRow = await findUserById(uid);

      if (!profileRow) {
        return socket.emit('roomError', {
          message: 'Аккаунт не найден'
        });
      }

      const profile = publicProfile(profileRow);
      // Повторная проверка после запроса к БД защищает лимиты от одновременных входов.
      if (totalConnectedPlayers() >= MAX_TOTAL_PLAYERS) {
        return socket.emit('roomError', { message: 'Сервер заполнен (максимум 10 игроков)' });
      }
      if (Object.keys(room.players).length >= MAX_ROOM_PLAYERS) {
        return socket.emit('roomError', { message: 'Комната заполнена (максимум 4 игрока)' });
      }

      socket.join(roomId);
      socket.roomId = roomId;

      room.players[socket.id] = restoreReconnectPlayer(uid, roomId, {
        nickname: profile.nickname, isAdmin: !!profile.is_admin, skin: profile.currentSkin, character: sanitizeCharacter(profile.settings && profile.settings.character),
        x: SPAWN_SAFE_X, y: SPAWN_SAFE_Y, dir: 0, hp: 100, armor: 0,
        alive: true, moving: false, smoking: false, mounted: null, selected: 0,
        dance: 0, danceUntil: 0, bikeStunt: false, bicycleStunt: false,
        lastMeleeAt: 0, lastBulletAt: 0
      }, socket.id);

      if (!room.hostId) room.hostId = socket.id;

      socket.emit('roomState', {
        players: room.players,
        hostId: room.hostId,
        worldState: room.worldState,
        worldRevision: room.worldRevision,
        pet: room.pet || null
      });

      socket.to(roomId).emit(
        'playerJoined',
        room.players[socket.id]
      );

      if (room.hostId === socket.id) {
        socket.emit('roomHostChanged', { hostId: socket.id });
      }
    } catch (error) {
      console.error('joinRoom error:', error);

      socket.emit('roomError', {
        message: 'Не удалось войти в комнату'
      });
    }
  });

  // Общий игровой сервер: отдельное пространство, максимум 10 игроков.
  socket.on('joinServer', async () => {
    try {
      detachFromRoom(socket);
      if (totalConnectedPlayers() >= MAX_TOTAL_PLAYERS) {
        return socket.emit('roomError', { message: 'Сервер заполнен (максимум 10 игроков)' });
      }
      let room = rooms.get(PUBLIC_SERVER_ROOM_ID);
      if (!room) {
        room = { players: Object.create(null), hostId: null, worldState: null, playerWalls: [], worldRevision: 0, lastWorldUpdateAt: 0 };
        rooms.set(PUBLIC_SERVER_ROOM_ID, room);
      }
      if (Object.values(room.players).some(p => p.userId === uid)) {
        return socket.emit('roomError', { message: 'Этот аккаунт уже находится на сервере' });
      }
      const profileRow = await findUserById(uid);
      if (!profileRow) return socket.emit('roomError', { message: 'Аккаунт не найден' });
      const profile = publicProfile(profileRow);
      // Повторная проверка после запроса к БД защищает общий лимит от гонки входов.
      if (totalConnectedPlayers() >= MAX_TOTAL_PLAYERS) {
        return socket.emit('roomError', { message: 'Сервер заполнен (максимум 10 игроков)' });
      }
      socket.join(PUBLIC_SERVER_ROOM_ID);
      socket.roomId = PUBLIC_SERVER_ROOM_ID;
      room.players[socket.id] = restoreReconnectPlayer(uid, PUBLIC_SERVER_ROOM_ID, {
        nickname: profile.nickname, isAdmin: !!profile.is_admin, skin: profile.currentSkin, character: sanitizeCharacter(profile.settings && profile.settings.character),
        x: SPAWN_SAFE_X, y: SPAWN_SAFE_Y, dir: 0, hp: 100, armor: 0, alive: true,
        moving: false, smoking: false, mounted: null, selected: 0,
        dance: 0, danceUntil: 0, bikeStunt: false, bicycleStunt: false,
        lastMeleeAt: 0, lastBulletAt: 0
      }, socket.id);
      if (!room.hostId) room.hostId = socket.id;
      socket.emit('roomState', { players: room.players, hostId: room.hostId,
        worldState: room.worldState, worldRevision: room.worldRevision, spaceType: 'server', pet: room.pet || null });
      socket.to(PUBLIC_SERVER_ROOM_ID).emit('playerJoined', room.players[socket.id]);
      if (room.hostId === socket.id) socket.emit('roomHostChanged', { hostId: socket.id });
    } catch (error) {
      console.error('joinServer error:', error);
      socket.emit('roomError', { message: 'Не удалось войти на сервер' });
    }
  });

  socket.on('playerUpdate', data => {
    try {
      if (!socket.roomId || !data || typeof data !== 'object') return;

      const room = rooms.get(socket.roomId);
      const p = room && room.players[socket.id];

      if (!p) return;

      const num = (v, min, max, fallback) =>
        Number.isFinite(Number(v))
          ? Math.max(min, Math.min(max, Number(v)))
          : fallback;

      const incomingDance = num(data.dance, 0, 6, p.dance || 0);
      const incomingDanceUntil = incomingDance ? Math.min(Date.now()+5000, num(data.danceUntil, Date.now(), Date.now()+5000, Date.now())) : 0;
      const wasDancing = Number(p.danceUntil) > Date.now() || incomingDanceUntil > Date.now();
      if (!wasDancing) {
        p.x = num(data.x, 0, 10000, p.x);
        p.y = num(data.y, 0, 10000, p.y);
      }
      p.hp = num(data.hp, 0, 100, p.hp);
      p.armor = num(data.armor, 0, 100, p.armor || 0);
      p.alive = p.hp > 0;
      if(p.hp>0)p.deathReported=false;
      p.dir = num(data.dir, -Math.PI * 2, Math.PI * 2, p.dir);
      p.moving = !wasDancing && data.moving === true;
      p.smoking = data.smoking === true;
      p.character = sanitizeCharacter(data.character, p.character);
      p.mounted = data.mounted === 'bike' || data.mounted === 'bicycle' || data.mounted === 'car'
        ? data.mounted
        : null;
      p.selected = num(data.selected, -1, 7, p.selected == null ? 0 : p.selected);
      p.smokeFaceLevel = num(data.smokeFaceLevel, 0, 8, p.smokeFaceLevel || 0);
      p.dance = incomingDance;
      p.danceUntil = incomingDanceUntil;
      if (p.danceUntil > Date.now()) p.moving = false;
      p.bikeStunt = data.bikeStunt === true && p.mounted === 'bike';
      p.bicycleStunt = data.bicycleStunt === true && p.mounted === 'bicycle';

      // Бафф кошки: хозяин восстанавливает 5 HP каждую секунду, пока питомец активен.
      // Лечение выполняется сервером, чтобы в кооперативе здоровье не расходилось.
      if (room.pet && room.pet.type === 'cat' && room.pet.ownerId === socket.id && p.alive && p.hp > 0) {
        const healNow = Date.now();
        if (!room.pet.lastHealAt) room.pet.lastHealAt = healNow;
        if (healNow - room.pet.lastHealAt >= 1000) {
          room.pet.lastHealAt = healNow;
          const healed = Math.min(100, Number(p.hp) + 5);
          const amount = Math.max(0, healed - Number(p.hp));
          if (amount > 0) {
            p.hp = healed;
            socket.emit('petHeal', { hp:p.hp, amount });
          }
        }
      }

      if (room.pet && room.pet.type === 'cat' && room.pet.ownerId === socket.id) {
        const now = Date.now();
        const elapsed = Math.max(0.01, Math.min(0.25, (now - (room.pet.lastUpdateAt || now)) / 1000));
        const dir = Number(p.dir) || 0;
        const targetX = Math.max(16, Math.min(9984, p.x - Math.cos(dir) * 34));
        const targetY = Math.max(16, Math.min(9984, p.y - Math.sin(dir) * 34 + 10));
        const dx = targetX - room.pet.x, dy = targetY - room.pet.y, distance = Math.hypot(dx, dy);
        const step = Math.min(distance, 235 * elapsed);
        if (distance > 0.1) {
          room.pet.x += dx / distance * step;
          room.pet.y += dy / distance * step;
          room.pet.dir = Math.atan2(dy, dx);
        }
        room.pet.moving = distance > 7;
        room.pet.lastUpdateAt = now;
        if (!room.pet.lastEmitAt || now - room.pet.lastEmitAt >= 100) {
          room.pet.lastEmitAt = now;
          io.to(socket.roomId).volatile.emit('petUpdate', { type:'cat', ownerId:room.pet.ownerId, x:room.pet.x, y:room.pet.y, dir:room.pet.dir, moving:room.pet.moving });
        }
      }

      for (const other of Object.values(room.players)) {
        if (wasDancing || other.id === p.id || !other.alive) continue;
        const minDistance = (p.mounted === 'car' ? 25 : p.mounted === 'bike' ? 21 : p.mounted === 'bicycle' ? 18 : 16) + (other.mounted === 'car' ? 25 : other.mounted === 'bike' ? 21 : other.mounted === 'bicycle' ? 18 : 16);
        const dx = p.x - other.x, dy = p.y - other.y, distance = Math.hypot(dx, dy);
        if (distance < minDistance) {
          const angle = distance > 0.001 ? Math.atan2(dy, dx) : 0;
          p.x = Math.max(16, Math.min(9984, other.x + Math.cos(angle) * minDistance));
          p.y = Math.max(16, Math.min(9984, other.y + Math.sin(angle) * minDistance));
        }
      }

      // Обычная доставка вместо volatile: важные координаты игроков не теряются при packet loss.
      socket.to(socket.roomId).emit('playerMoved', { ...p });
    } catch (error) {
      console.error('playerUpdate error:', error);
    }
  });

  // Только ведущий комнаты может публиковать общий снимок мира.
  // Ретрансляция игровых действий внутри одного игрового пространства.
  // Единоразовые действия с общими объектами мира.
  socket.on('resourceRequest', data => {
    try {
      const room=socket.roomId&&rooms.get(socket.roomId), player=room&&room.players[socket.id];
      const deny=()=>socket.emit('resourceDenied',{kind:String(data&&data.kind||''),index:Number(data&&data.index)});
      if(!room||!player||!player.alive||player.mounted||!room.worldState||!data)return deny();
      const kind=data.kind==='tree'?'tree':'';
      const index=Number(data.index);
      if(!kind||!Number.isInteger(index)||index<0)return deny();
      const list=kind==='vehicle'?room.worldState.vehicles:room.worldState.trees;
      const item=Array.isArray(list)&&list[index];
      if(!item|| (kind==='vehicle'?item.found:item.cut))return deny();
      const distance=Math.hypot(Number(item.x)-player.x,Number(item.y)-player.y);
      if(distance>(kind==='vehicle'?68:62))return deny();
      if(kind==='vehicle'){
        item.found=true;
        io.to(socket.roomId).emit('worldAction',{type:'vehicleFound',index,actorId:'server'});
        socket.emit('resourceGranted',{kind,index,vehicleType:item.type});
      }else{
        item.cut=true;
        io.to(socket.roomId).emit('worldAction',{type:'treeCut',index,actorId:'server'});
        socket.emit('resourceGranted',{kind,index,wood:3});
      }
    }catch(error){console.error('resourceRequest error:',error);}
  });

  socket.on('chestRequest', data => {
    try {
      const room=socket.roomId&&rooms.get(socket.roomId), player=room&&room.players[socket.id];
      const index=Number(data&&data.index), deny=()=>socket.emit('chestDenied',{index});
      if(!room||!player||!player.alive||player.mounted||!room.worldState||!Number.isInteger(index)||index<0)return deny();
      const chest=room.worldState.chests&&room.worldState.chests[index];
      if(!chest||chest.opened||Math.hypot(Number(chest.x)-player.x,Number(chest.y)-player.y)>54)return deny();
      chest.opened=true;chest.respawnAt=chest.rare?Number.MAX_SAFE_INTEGER:Date.now()+30000;
      io.to(socket.roomId).emit('worldAction',{type:'chestOpened',index,respawnAt:chest.respawnAt,actorId:'server'});
      socket.emit('chestGranted',{index,respawnAt:chest.respawnAt});
    }catch(error){console.error('chestRequest error:',error);}
  });

  socket.on('houseRequest', data => {
    try {
      const room=socket.roomId&&rooms.get(socket.roomId), player=room&&room.players[socket.id];
      const index=Number(data&&data.index), deny=()=>socket.emit('houseDenied',{index});
      if(!room||!player||!player.alive||player.mounted||!room.worldState||!Number.isInteger(index)||index<0)return deny();
      const house=room.worldState.buildings&&room.worldState.buildings[index];
      if(!house||Number(house.searchedUntil)>Date.now()||Math.hypot(Number(house.x)-player.x,Number(house.y)-player.y)>190)return deny();
      house.searchedUntil=Date.now()+120000;
      io.to(socket.roomId).emit('worldAction',{type:'houseSearched',index,searchedUntil:house.searchedUntil,actorId:'server'});
      socket.emit('houseGranted',{index,wood:5+Math.floor(Math.random()*9),ammo:Math.random()<.6?8+Math.floor(Math.random()*15):0,grenades:Math.random()<.35?1:0,molotovs:Math.random()<.25?1:0,pistol:Math.random()<.18});
    }catch(error){console.error('houseRequest error:',error);}
  });

  // Ящики внутри домов: сервер выдаёт награду только одному игроку.
  socket.on('crateRequest', data => {
    try {
      const room=socket.roomId&&rooms.get(socket.roomId), player=room&&room.players[socket.id];
      const buildingIndex=Number(data&&data.buildingIndex), crateIndex=Number(data&&data.crateIndex);
      const deny=()=>socket.emit('crateDenied',{buildingIndex,crateIndex});
      if(!room||!player||!player.alive||player.mounted||!room.worldState||!Number.isInteger(buildingIndex)||!Number.isInteger(crateIndex)||buildingIndex<0||crateIndex<0)return deny();
      const building=room.worldState.buildings&&room.worldState.buildings[buildingIndex];
      const crate=building&&Array.isArray(building.lootCrates)&&building.lootCrates[crateIndex];
      if(!crate||!Number.isFinite(Number(crate.x))||!Number.isFinite(Number(crate.y)))return deny();
      const now=Date.now();
      if(crate.looted&&Number(crate.respawnAt)>now)return deny();
      if(Math.hypot(Number(crate.x)-player.x,Number(crate.y)-player.y)>54)return deny();
      crate.looted=true;crate.respawnAt=now+90000;
      const loot={
        wood:Math.random()<.7?2+Math.floor(Math.random()*7):0,
        ammo:Math.random()<.72?6+Math.floor(Math.random()*19):0,
        coins:Math.random()<.65?8+Math.floor(Math.random()*33):0,
        heal:Math.random()<.24?20:0,
        grenades:Math.random()<.12?1:0,
        molotovs:Math.random()<.12?1:0,
        pistol:Math.random()<.08
      };
      io.to(socket.roomId).emit('worldAction',{type:'houseCrateLooted',buildingIndex,crateIndex,respawnAt:crate.respawnAt,actorId:'server'});
      socket.emit('crateGranted',{buildingIndex,crateIndex,respawnAt:crate.respawnAt,loot});
    }catch(error){console.error('crateRequest error:',error);}
  });

  // Подбор монет и аптечек атомарно подтверждает сервер.
  socket.on('pickupRequest', data => {
    try {
      if (!socket.roomId || !data || typeof data !== 'object') return;
      const room = rooms.get(socket.roomId);
      const player = room && room.players[socket.id];
      const key = String(data.key || '').slice(0,100);
      const deny = () => socket.emit('pickupDenied', { key });
      if (!room || !player || !player.alive || player.mounted || !room.worldState) return deny();
      const now = Date.now();
      if (now - (player.lastPickupAt || 0) < 120) return deny();
      player.lastPickupAt = now;
      const type = data.type === 'medkit' ? 'medkit' : data.type === 'coin' ? 'coin' : data.type === 'armor' ? 'armor' : '';
      if (!type) return deny();
      const list = type === 'coin' ? room.worldState.groundCoins : type === 'armor' ? room.worldState.armors : room.worldState.medkits;
      if (!Array.isArray(list)) return deny();
      let best = -1, bestDistance = type === 'coin' ? 42 : 48;
      for (let i=0;i<list.length;i++) {
        const item=list[i];
        if (!item || ((type==='medkit'||type==='armor') && item.active===false)) continue;
        const d=Math.hypot(Number(item.x)-player.x,Number(item.y)-player.y);
        if (d<bestDistance) { bestDistance=d; best=i; }
      }
      if (best<0) return deny();
      const item=list[best];
      if (type==='coin') {
        const value=Math.max(0,Math.min(100,Math.floor(Number(item.value)||0)));
        list.splice(best,1);
        if (!Array.isArray(room.collectedCoinTombstones)) room.collectedCoinTombstones = [];
        room.collectedCoinTombstones.push({ x:Number(item.x), y:Number(item.y), at:now });
        if (room.collectedCoinTombstones.length > 500) room.collectedCoinTombstones.splice(0, room.collectedCoinTombstones.length - 500);
        io.to(socket.roomId).emit('worldAction',{type:'coinCollected',x:Number(item.x),y:Number(item.y),actorId:'server'});
        socket.emit('pickupGranted',{type:'coin',value,key});
      } else if(type==='armor') {
        if((player.armor||0)>=100)return deny();
        player.armor=100;item.active=false;item.respawnAt=now+60000;
        io.to(socket.roomId).emit('worldAction',{type:'armorCollected',x:Number(item.x),y:Number(item.y),respawnAt:item.respawnAt,actorId:'server'});
        socket.emit('pickupGranted',{type:'armor',armor:player.armor,amount:100,key});
        broadcastPlayer(socket.roomId,player);
      } else {
        if (player.hp>=100) return deny();
        const heal=Math.min(40,100-player.hp);
        player.hp+=heal; item.active=false; item.respawnAt=now+45000;
        io.to(socket.roomId).emit('worldAction',{type:'medkitCollected',x:Number(item.x),y:Number(item.y),respawnAt:item.respawnAt,actorId:'server'});
        socket.emit('pickupGranted',{type:'medkit',heal,hp:player.hp,key});
        broadcastPlayer(socket.roomId,player);
      }
    } catch (error) { console.error('pickupRequest error:',error); }
  });

  socket.on('wallDamageRequest', data => {
    try {
      const room = socket.roomId && rooms.get(socket.roomId);
      const player = room && room.players[socket.id];
      const index = Number(data && data.index);
      if (!room || !player || !player.alive || player.mounted || Number(player.danceUntil) > Date.now()) return;
      const walls = Array.isArray(room.playerWalls) ? room.playerWalls : (room.worldState && room.worldState.playerWalls);
      if (!Array.isArray(walls) || !walls.length) return;
      let wallIndex = -1;
      if (Number.isFinite(Number(data.x)) && Number.isFinite(Number(data.y))) {
        let nearest = 28;
        for (let wi = 0; wi < walls.length; wi++) {
          const distance = Math.hypot(Number(walls[wi].x) - Number(data.x), Number(walls[wi].y) - Number(data.y));
          if (distance < nearest) { nearest = distance; wallIndex = wi; }
        }
      }
      if (wallIndex < 0 && Number.isInteger(index) && index >= 0 && index < walls.length) wallIndex = index;
      const wall = wallIndex >= 0 ? walls[wallIndex] : null;
      const maxRange = data.kind === 'bullet' ? BULLET_MAX_RANGE : 105;
      if (!wall || Math.hypot(Number(wall.x) - player.x, Number(wall.y) - player.y) > maxRange) return;
      const now = Date.now();
      if (now - Number(player.lastWallDamageAt || 0) < 140) return;
      player.lastWallDamageAt = now;
      const damage = boundedInt(data.damage, 1, 45, 25);
      wall.hp = Math.max(0, (Number(wall.hp) || 120) - damage);
      const destroyed = wall.hp <= 0;
      if (destroyed) walls.splice(wallIndex, 1);
      if (room.worldState) room.worldState.playerWalls = walls;
      io.to(socket.roomId).emit('worldAction', { type: 'wallDamaged', index: wallIndex, x: Number(wall.x), y: Number(wall.y), hp: wall.hp, destroyed, actorId: 'server' });
    } catch (error) { console.error('wallDamageRequest error:', error); }
  });

  socket.on('worldAction', data => {
    try {
      if (!socket.roomId || !data || typeof data !== 'object') return;
      const room = rooms.get(socket.roomId);
      if (!room || !room.players[socket.id]) return;
      const sender = room.players[socket.id];
      if (Number(sender.danceUntil) > Date.now() && ['thrownItem','smokeCloud','playerBullet','playerMelee'].includes(data.type)) return;
      let relayData = data;
      const allowed = new Set(['treeCut','vehicleFound','chestOpened','houseSearched',
        'wallPlaced','thrownItem','coinCollected','medkitCollected','enemyState','enemyBlood','smokeCloud','playerBullet','playerMelee','houseCrateLooted']);
      if (!allowed.has(data.type)) return;
      if (data.type === 'enemyBlood') {
        if (room.hostId !== socket.id) return;
        const x = Number(data.x), y = Number(data.y), now = Date.now();
        if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 10000 || y < 0 || y > 10000) return;
        if (now - Number(sender.lastEnemyBloodAt || 0) < 120) return;
        sender.lastEnemyBloodAt = now;
        relayData = { type: 'enemyBlood', x, y, boss: data.boss === true };
      }
      if (data.type === 'enemyState' && Number.isInteger(Number(data.index)) && data.enemy && typeof data.enemy === 'object') {
        const enemyIndex = Number(data.index);
        const currentEnemy = room.worldState && Array.isArray(room.worldState.enemies) ? room.worldState.enemies[enemyIndex] : null;
        if (currentEnemy) {
          const boundedNumber = (value, min, max, fallback) => Number.isFinite(Number(value)) ? Math.max(min, Math.min(max, Number(value))) : fallback;
          const updated = {
            hp: boundedNumber(data.enemy.hp, 0, 500, Number(currentEnemy.hp) || 0),
            x: boundedNumber(data.enemy.x, 0, 10000, Number(currentEnemy.x) || 0),
            y: boundedNumber(data.enemy.y, 0, 10000, Number(currentEnemy.y) || 0),
            state: typeof data.enemy.state === 'string' ? data.enemy.state.slice(0, 16) : currentEnemy.state,
            lastSeenX: boundedNumber(data.enemy.lastSeenX, 0, 10000, Number(currentEnemy.lastSeenX) || 0),
            lastSeenY: boundedNumber(data.enemy.lastSeenY, 0, 10000, Number(currentEnemy.lastSeenY) || 0),
            respawnAt: boundedInt(data.enemy.respawnAt, 0, Date.now() + 3600000, Number(currentEnemy.respawnAt) || 0)
          };
          currentEnemy.hp = updated.hp;
          currentEnemy.respawnAt = updated.respawnAt;
          if (currentEnemy.hp <= 0) currentEnemy.state = 'idle';
          relayData = { ...data, enemy: updated };
          if (!room.enemyStateOverrides) room.enemyStateOverrides = Object.create(null);
          room.enemyStateOverrides[enemyIndex] = { enemy: { hp: updated.hp, respawnAt: updated.respawnAt }, at: Date.now() };
        }
      }
      if (data.type === 'wallPlaced' && data.item && Number.isFinite(Number(data.item.x)) && Number.isFinite(Number(data.item.y))) {
        if (!Array.isArray(room.playerWalls)) room.playerWalls = [];
        const wx = Number(data.item.x), wy = Number(data.item.y);
        if (room.playerWalls.length < 250 && !room.playerWalls.some(w => Math.hypot(Number(w.x)-wx, Number(w.y)-wy) < 4)) {
          room.playerWalls.push({ x: wx, y: wy, angle: Number(data.item.angle) || 0, hp: boundedInt(data.item.hp, 1, 120, 120) });
          if (room.worldState) room.worldState.playerWalls = room.playerWalls;
        }
      }
      const encoded = JSON.stringify(data);
      if (!encoded || Buffer.byteLength(encoded, 'utf8') > 8000) return;
      io.to(socket.roomId).emit('worldAction', { ...relayData, actorId: socket.id });
    } catch (error) {
      console.error('worldAction error:', error);
    }
  });

  socket.on('worldState', data => {
    try {
      if (!socket.roomId || !data || typeof data !== 'object') return;

      const room = rooms.get(socket.roomId);
      if (!room || room.hostId !== socket.id) return;

      const now = Date.now();

      if (now - room.lastWorldUpdateAt < WORLD_SYNC_MIN_INTERVAL_MS) {
        return;
      }

      // Сначала ограничиваем массивы до допустимых размеров, и только потом
      // сериализуем компактный снимок. Так не тратим CPU на лишние элементы.
      const clean = mergeServerWorldState(room, cleanWorldSnapshot(data));
      let encoded;
      try {
        encoded = JSON.stringify(clean);
      } catch (_) {
        return;
      }

      if (!encoded || Buffer.byteLength(encoded, 'utf8') > WORLD_SYNC_MAX_BYTES) {
        return;
      }

      room.worldState = clean;
      room.playerWalls = Array.isArray(room.playerWalls) ? room.playerWalls : (Array.isArray(clean.playerWalls) ? clean.playerWalls : []);
      clean.playerWalls = room.playerWalls;
      room.worldRevision = (room.worldRevision || 0) + 1;
      room.lastWorldUpdateAt = now;

      socket.to(socket.roomId).volatile.emit('worldState', {
        ...clean,
        revision: room.worldRevision
      });
    } catch (error) {
      console.error('worldState error:', error);
    }
  });

  // Рыбалка: сервер выдаёт мини-игру и проверяет результат до начисления награды.
  socket.on('fishRequest', data => {
    try {
      const room=socket.roomId&&rooms.get(socket.roomId),player=room&&room.players[socket.id];
      if(!room||!player||!player.alive||player.mounted||!room.worldState||!Array.isArray(room.worldState.lakes))return;
      const now=Date.now();if(now-(player.lastFishAt||0)<3500||player.fishingSession&&now<player.fishingSession.expiresAt)return;
      let lake=null,best=Infinity;
      for(const l of room.worldState.lakes){if(!l)continue;const rx=Math.max(1,Number(l.rx)||1),ry=Math.max(1,Number(l.ry)||1),dx=player.x-Number(l.x),dy=player.y-Number(l.y),n=Math.sqrt(dx*dx/(rx*rx)+dy*dy/(ry*ry));if(n<0.78||n>1.38)continue;const d=Math.abs(n-1)*Math.min(rx,ry);if(d<best){best=d;lake=l;}}
      if(!lake||best>125)return;player.lastFishAt=now;
      const rx=Math.max(1,Number(lake.rx)||1),ry=Math.max(1,Number(lake.ry)||1),dx=player.x-Number(lake.x),dy=player.y-Number(lake.y),n=Math.sqrt(dx*dx/(rx*rx)+dy*dy/(ry*ry))||1;
      const waterX=Number(lake.x)+dx/n*.94,waterY=Number(lake.y)+dy/n*.94,coinX=0.25+Math.random()*0.5,coinY=0.59+Math.random()*0.17,duration=6500;
      const algae=[{x:0.12+Math.random()*0.76,y:0.25+Math.random()*0.22},{x:0.12+Math.random()*0.76,y:0.80+Math.random()*0.12}],sessionId=String(now)+'-'+Math.random().toString(36).slice(2,10);
      player.fishingSession={id:sessionId,startedAt:now,expiresAt:now+duration+4000,coinX,coinY,duration};
      io.to(socket.roomId).emit('fishCast',{id:socket.id,nickname:player.nickname,x:player.x,y:player.y,waterX,waterY});
      socket.emit('fishGameStart',{id:sessionId,coinX,coinY,algae,duration});
    }catch(error){console.error('fishRequest error:',error);}
  });
  socket.on('fishGameResult', data => {
    try {
      const room=socket.roomId&&rooms.get(socket.roomId),player=room&&room.players[socket.id],session=player&&player.fishingSession;
      if(!player||!session||!data||String(data.sessionId||'')!==session.id)return;player.fishingSession=null;
      const now=Date.now(),elapsed=now-session.startedAt,hookX=Number(data.hookX),hookY=Number(data.hookY);
      const success=data.success===true&&elapsed>=Math.max(900,session.duration*session.coinY-900)&&elapsed<=session.duration*session.coinY+1100&&Number.isFinite(hookX)&&Number.isFinite(hookY)&&Math.abs(hookX-session.coinX)<=0.11&&Math.abs(hookY-session.coinY)<=0.075&&now<=session.expiresAt;
      if(!success){socket.emit('fishGameResolved',{success:false});return;}
      const fishNames=['Карась','Окунь','Щука','Карп','Лещ'],fish=fishNames[Math.floor(Math.random()*fishNames.length)],value=10+Math.floor(Math.random()*21);
      socket.emit('fishGameResolved',{success:true,fish,value});
    }catch(error){console.error('fishGameResult error:',error);}
  });

  // Урон от NPC может подтверждать только ведущий общего мира.
  socket.on('npcDamage', data => {
    try {
      if (!socket.roomId || !data || typeof data !== 'object') return;
      const room = rooms.get(socket.roomId);
      if (!room || room.hostId !== socket.id) return;
      const targetId = String(data.targetId || '').slice(0, 80);
      const target = room.players[targetId];
      if (!target || !target.alive || target.hp <= 0) return;
      const damage = boundedInt(data.damage, 1, 60, 10);
      const absorbed=Math.min(Math.max(0,Number(target.armor)||0),damage);
      target.armor=Math.max(0,(Number(target.armor)||0)-absorbed);
      target.hp = Math.max(0, target.hp - (damage-absorbed));
      target.alive = target.hp > 0;
      const cause = cleanCause(data.cause || 'бота');
      io.to(target.id).emit('playerDamaged', { targetId: target.id, hp: target.hp, armor:target.armor||0, killerNickname: cause, cause });
      broadcastPlayer(socket.roomId, target);
      if (!target.alive) sendKillFeed(socket.roomId, '☠ ' + target.nickname + ' погиб (' + cause + ')');
    } catch (error) { console.error('npcDamage error:', error); }
  });

  socket.on('playerDamage', data => {
    try {
      if (!socket.roomId || !data || typeof data !== 'object') return;

      const roomId = socket.roomId;
      const room = rooms.get(roomId);
      const attacker = room && room.players[socket.id];
      const targetId = String(data.targetId || '').slice(0, 80);
      const target = room && room.players[targetId];

      if (!attacker || !target || attacker.id === target.id) return;
      if (!attacker.alive || attacker.hp <= 0 || !target.alive || target.hp <= 0) return;

      if (isInsideSpawnSafeZone(attacker.x, attacker.y, 24) ||
          isInsideSpawnSafeZone(target.x, target.y, 24)) return;

      const now = Date.now();
      const kind = data.kind === 'bullet' ? 'bullet' : 'melee';
      const distance = Math.hypot(target.x - attacker.x, target.y - attacker.y);
      let damage;
      let cause;

      if (kind === 'melee') {
        if (now - attacker.lastMeleeAt < MELEE_COOLDOWN_MS) return;
        if (distance > MELEE_RANGE) return;

        const angleToTarget = Math.atan2(target.y - attacker.y, target.x - attacker.x);
        if (angleDifference(angleToTarget, attacker.dir) > 1.15) return;

        attacker.lastMeleeAt = now;
        damage = MELEE_DAMAGE;
        cause = 'удар игрока';
      } else {
        if (now - attacker.lastBulletAt < BULLET_COOLDOWN_MS) return;

        const impactX = Number(data.impactX);
        const impactY = Number(data.impactY);

        if (!Number.isFinite(impactX) || !Number.isFinite(impactY)) return;
        if (Math.hypot(impactX - target.x, impactY - target.y) > 42) return;
        if (Math.hypot(impactX - attacker.x, impactY - attacker.y) > BULLET_MAX_RANGE) return;

        const angleToImpact = Math.atan2(impactY - attacker.y, impactX - attacker.x);
        if (angleDifference(angleToImpact, attacker.dir) > 0.48) return;

        attacker.lastBulletAt = now;
        damage = BULLET_DAMAGE;
        cause = 'выстрел игрока';
      }

      const absorbed=Math.min(Math.max(0,Number(target.armor)||0),damage);
      target.armor=Math.max(0,(Number(target.armor)||0)-absorbed);
      target.hp = Math.max(0, target.hp - (damage-absorbed));
      let knockback = null;
      if (kind === 'melee') {
        const push = target.mounted === 'car' ? 8 : target.mounted === 'bike' ? 13 : target.mounted === 'bicycle' ? 17 : 22;
        const angle = Math.atan2(target.y - attacker.y, target.x - attacker.x);
        const nx = Math.max(16, Math.min(9984, target.x + Math.cos(angle) * push));
        const ny = Math.max(16, Math.min(9984, target.y + Math.sin(angle) * push));
        target.x = nx; target.y = ny; knockback = { x: nx, y: ny };
      }

      if (target.hp <= 0) {
        target.alive = false;

        sendKillFeed(roomId, '☠ ' + attacker.nickname + ' убил ' + target.nickname +
          (kind === 'bullet' ? ' (пистолет)' : ' (ближний бой)'));

        pool.query(
          'UPDATE users SET total_kills = LEAST(total_kills + 1, 100000000) WHERE id = $1',
          [attacker.userId]
        ).catch(error => console.error('PvP kill stat error:', error));
      }

      io.to(target.id).emit('playerDamaged', {
        targetId: target.id,
        hp: target.hp,
        armor: target.armor||0,
        killerNickname: attacker.nickname,
        cause,
        knockback
      });

      broadcastPlayer(roomId, target);
    } catch (error) {
      console.error('playerDamage error:', error);
    }
  });

  // Урон от окружающих эффектов подтверждается сервером, чтобы HP и смерть совпадали у всех.
  socket.on('environmentDamage', data => {
    try {
      if (!socket.roomId || !data || typeof data !== 'object') return;
      const room = rooms.get(socket.roomId);
      const player = room && room.players[socket.id];
      if (!player || !player.alive || Number(player.hp) <= 0) return;
      const kind = data.kind === 'lightning' ? 'lightning' : data.kind === 'smoking' ? 'smoking' : null;
      if (!kind) return;
      const now = Date.now();
      const cooldown = kind === 'smoking' ? 850 : 500;
      if (now - Number(player.lastEnvironmentDamageAt || 0) < cooldown) return;
      player.lastEnvironmentDamageAt = now;
      const damage = kind === 'lightning' ? 50 : 10;
      const cause = kind === 'lightning' ? 'молнии' : 'курения';
      player.hp = Math.max(0, Number(player.hp) - damage);
      player.alive = player.hp > 0;
      player.deathCause = cause;
      io.to(player.id).emit('playerDamaged', {
        targetId: player.id, hp: player.hp, armor: player.armor || 0,
        cause, killerNickname: cause
      });
      if (kind === 'lightning') {
        socket.to(socket.roomId).emit('environmentEffect', {
          type:'lightning', targetId:player.id, x:player.x, y:player.y
        });
      }
      broadcastPlayer(socket.roomId, player);
      if (!player.alive && !player.deathReported) {
        player.deathReported = true;
        sendKillFeed(socket.roomId, '☠ ' + player.nickname + ' погиб (' + cause + ')');
      }
    } catch (error) {
      console.error('environmentDamage error:', error);
    }
  });

  // Фиксируем смерть один раз, даже если alive уже сброшен событием npcDamage/playerDamage.
  socket.on('playerDeath', data => {
    if (!socket.roomId) return;
    const room = rooms.get(socket.roomId);
    const player = room && room.players[socket.id];
    if (!player || player.deathReported) return;
    player.hp = 0;
    player.alive = false;
    player.deathReported = true;
    const cause = cleanCause(data && data.cause);
    player.deathCause = cause;
    broadcastPlayer(socket.roomId, player);
    sendKillFeed(socket.roomId,'☠ '+player.nickname+' погиб ('+cause+')');
  });

  // Возрождение не переподключает сокет и не меняет комнату: игрок остаётся в том же мире.
  socket.on('playerRespawn', () => {
    if (!socket.roomId) {
      socket.emit('playerRespawnError',{message:'Вы больше не подключены к комнате'});
      return;
    }
    const room = rooms.get(socket.roomId);
    const player = room && room.players[socket.id];
    if (!player) {
      socket.emit('playerRespawnError',{message:'Игрок не найден на сервере'});
      return;
    }
    if (player.alive && Number(player.hp)>0) {
      socket.emit('playerRespawned',{x:player.x,y:player.y,hp:player.hp,armor:player.armor||0});
      return;
    }
    const now = Date.now();
    if(now-Number(player.lastRespawnAt||0)<1000)return;
    player.lastRespawnAt=now;
    player.x=SPAWN_SAFE_X;
    player.y=SPAWN_SAFE_Y;
    player.hp=100;
    player.armor=0;
    player.alive=true;
    player.moving=false;
    player.smoking=false;
    player.mounted=null;
    player.selected=0;
    player.dance=0;
    player.danceUntil=0;
    player.deathReported=false;
    player.deathCause='';
    broadcastPlayer(socket.roomId,player);
    socket.emit('playerRespawned',{x:SPAWN_SAFE_X,y:SPAWN_SAFE_Y,hp:100,armor:0});
  });

  // В кооперативе ведущий сообщает о смерти NPC; EXP начисляется всей комнате.
  socket.on('enemyDefeated', async data => {
    try {
      if (!socket.roomId) return;
      const room = rooms.get(socket.roomId);
      if (!room || room.hostId !== socket.id) return;
      const isBoss = !!(data && data.boss === true);
      const now = Date.now();
      const cooldown = isBoss ? 30000 : 10000;
      if (now - (room.lastEnemyRewardAt || 0) < cooldown) return;
      room.lastEnemyRewardAt = now;
      const amount = isBoss ? 50 : 20;
      for (const player of Object.values(room.players)) {
        const updated = await awardExperience(player.userId, amount, cooldown);
        if (!updated) continue;
        const profile = publicProfile(updated);
        const sessions = userSockets.get(Number(player.userId));
        if (sessions) for (const sid of sessions) io.to(sid).emit('progressUpdated', { profile, awardedExp: amount });
      }
    } catch (error) { console.error('enemyDefeated error:', error); }
  });

  // Клиентские убийства NPC выводятся в общий киллчат.
  socket.on('playerKill', data => {
    if (!socket.roomId) return;

    const room = rooms.get(socket.roomId);
    const player = room && room.players[socket.id];

    if (!player || !player.alive || player.hp <= 0) return;

    const target = cleanCause(data && data.target);

    if (!/^[A-Za-zА-Яа-яЁё0-9 _-]{1,48}$/.test(target)) return;

    sendKillFeed(socket.roomId, '⚔ ' + player.nickname + ' победил ' + target);
  });

  socket.on('chatMessage', data => {
    if (!socket.roomId || !data || typeof data !== 'object') return;

    const room = rooms.get(socket.roomId);

    if (!room || !room.players[socket.id]) return;

    const text = String(data.text || '').trim().slice(0, 120);

    if (!text) return;

    io.to(socket.roomId).emit('chatMessage', {
      id: socket.id,
      nickname: socket.user.nickname,
      text,
      time: Date.now()
    });
  });

  socket.on('adminAction', async (data = {}) => {
    try {
      const admin = await findUserById(uid);

      if (!admin || !admin.is_admin) {
        return socket.emit('adminError', {
          message: 'Недостаточно прав'
        });
      }

      if (data.action === 'weather') {
        const allowed = new Set([
          'clear', 'rain', 'storm', 'fog', 'snow', 'sand'
        ]);

        if (allowed.has(data.weather) && socket.roomId) {
          io.to(socket.roomId).emit('adminWeather', { weather: data.weather });
        }
        return;
      }

      if (data.action === 'time') {
        const room = socket.roomId && rooms.get(socket.roomId);
        const phase = Number(data.dayPhase);
        if (room && Number.isFinite(phase)) {
          const dayPhase = Math.max(0, Math.min(1, phase));
          if (room.worldState) room.worldState.dayPhase = dayPhase;
          io.to(socket.roomId).emit('adminWeather', { dayPhase });
        }
        return;
      }

      if (data.action === 'toggleCat') {
        const room = socket.roomId && rooms.get(socket.roomId);
        const ownerPlayer = room && room.players[socket.id];
        if (!room || !ownerPlayer || ownerPlayer.userId !== uid) return socket.emit('adminError', { message:'Сначала войдите на общий сервер или в комнату' });
        if (room.pet && room.pet.type === 'cat') {
          if (room.pet.ownerUserId !== uid) return socket.emit('adminError', { message:'В этой комнате уже есть питомец другого администратора' });
          room.pet = null;
          io.to(socket.roomId).emit('petState', { type:'cat', active:false });
          return;
        }
        room.pet = { type:'cat', ownerId:socket.id, ownerUserId:uid, x:ownerPlayer.x - 30, y:ownerPlayer.y + 24, dir:ownerPlayer.dir || 0, moving:false, lastUpdateAt:Date.now(), lastEmitAt:0, lastHealAt:Date.now() };
        io.to(socket.roomId).emit('petState', { type:'cat', active:true, ownerId:room.pet.ownerId, x:room.pet.x, y:room.pet.y, dir:room.pet.dir });
        return;
      }

      const room = socket.roomId && rooms.get(socket.roomId);
      const target = room &&
        room.players[String(data.targetId || '')];

      if (!target) return;

      const targetSocket = io.sockets.sockets.get(target.id);

      if (data.action === 'teleportToMe') {
        const adminPlayer = room && room.players[socket.id];
        if (!adminPlayer || !targetSocket) return;
        target.x = Math.max(16, Math.min(9984, Number(adminPlayer.x) + 48));
        target.y = Math.max(16, Math.min(9984, Number(adminPlayer.y) + 24));
        target.dir = Number(adminPlayer.dir) || 0;
        target.mounted = null;
        target.bikeStunt = false;
        target.bicycleStunt = false;
        targetSocket.emit('adminTeleport', { x: target.x, y: target.y });
        broadcastPlayer(socket.roomId, target);
        return;
      }

      if (data.action === 'giveCoins' || data.action === 'giveExp') {
        const amount = boundedInt(data.amount, 1, 1000000000, 100);
        if (data.action === 'giveExp') await pool.query('UPDATE users SET total_exp=LEAST(total_exp + $1, 9007199254740991) WHERE id=$2', [amount, target.userId]);
        else await pool.query('UPDATE users SET coins=LEAST(coins + $1, 100000000) WHERE id=$2', [amount, target.userId]);
        const updated = publicProfile(await findUserById(target.userId));
        if (targetSocket) targetSocket.emit('profileUpdated', { profile: updated, message: data.action === 'giveExp' ? `Владелец выдал вам ${amount} EXP` : `Владелец выдал вам ${amount} монет` });
      } else if (data.action === 'kick') {
        if (targetSocket) {
          targetSocket.emit('adminKicked', {
            reason: 'Вас выгнал владелец'
          });

          setTimeout(
            () => targetSocket.disconnect(true),
            100
          );
        }
      } else if (data.action === 'ban') {
        await pool.query(
          'UPDATE users SET is_banned=1 WHERE id=$1',
          [target.userId]
        );

        await pool.query(
          `INSERT INTO bans(user_id,reason,created_at)
           VALUES($1,$2,$3)
           ON CONFLICT(user_id)
           DO UPDATE SET reason=EXCLUDED.reason, created_at=EXCLUDED.created_at`,
          [
            target.userId,
            'Вы забанены владельцем',
            Date.now()
          ]
        );

        const sockets = userSockets.get(target.userId);

        if (sockets) {
          for (const sid of sockets) {
            const s = io.sockets.sockets.get(sid);

            if (s) {
              s.emit('adminBanned', {
                reason: 'Вы забанены владельцем'
              });

              setTimeout(
                () => s.disconnect(true),
                100
              );
            }
          }
        }
      }
    } catch (error) {
      console.error('adminAction error:', error);

      socket.emit('adminError', {
        message: 'Ошибка выполнения команды'
      });
    }
  });

  socket.on('leaveRoom', () => detachFromRoom(socket));

  socket.on('disconnect', reason => {
    // Кратковременный обрыв мобильной сети не должен возвращать игрока на спавн.
    if (reason !== 'io client disconnect' && socket.roomId) {
      const room = rooms.get(socket.roomId);
      const player = room && room.players[socket.id];
      if (player) reconnectStates.set(uid, {
        roomId: socket.roomId,
        player: { ...player },
        expiresAt: Date.now() + 90000
      });
    }
    detachFromRoom(socket);

    const set = userSockets.get(uid);

    if (set) {
      set.delete(socket.id);

      if (!set.size) {
        userSockets.delete(uid);
      }
    }
  });
});

async function start() {
  await initDatabase();

  server.listen(PORT, () => {
    console.log(
      `Forest Robber server listening on ${PORT}; database: Neon PostgreSQL`
    );
  });
}

start().catch(error => {
  console.error('Failed to start server:', error);
  process.exit(1);
});

process.on('SIGTERM', async () => {
  try {
    await pool.end();
  } finally {
    process.exit(0);
  }
});
