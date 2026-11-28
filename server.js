'use strict';

const http = require('http');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { promisify } = require('util');
const { Server } = require('socket.io');
const Database = require('better-sqlite3');

const scrypt = promisify(crypto.scrypt);
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || __dirname;
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, 'forest-robber.sqlite');
const TOKEN_SECRET = process.env.TOKEN_SECRET || crypto.randomBytes(32).toString('hex');
const ADMIN_NICK = String(process.env.ADMIN_NICK || 'auqgestt').trim().toLowerCase();
const ADMIN_SETUP_KEY = process.env.ADMIN_SETUP_KEY || '';
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30;
const DAY_CYCLE_MS = 240 * 1000;
const WORLD_W = 5000, WORLD_H = 5000, SPAWN = 2500;

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nickname TEXT NOT NULL,
    nickname_key TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    is_admin INTEGER NOT NULL DEFAULT 0,
    is_banned INTEGER NOT NULL DEFAULT 0,
    coins INTEGER NOT NULL DEFAULT 0,
    unlocked_skins TEXT NOT NULL DEFAULT '["default"]',
    current_skin TEXT NOT NULL DEFAULT 'default',
    unlocked_auras TEXT NOT NULL DEFAULT '["none"]',
    current_aura TEXT NOT NULL DEFAULT 'none',
    total_kills INTEGER NOT NULL DEFAULT 0,
    coin_sync_window INTEGER NOT NULL DEFAULT 0,
    coin_sync_amount INTEGER NOT NULL DEFAULT 0,
    settings TEXT NOT NULL DEFAULT '{"sound":true,"music":false,"showCoords":false}',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS bans (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    reason TEXT NOT NULL DEFAULT 'Вы забанены владельцем',
    created_at INTEGER NOT NULL
  );
`);

const skinPrices = { default: 0, knight: 50, ranger: 100, mage: 150, noble: 300, ghost: 500 };
const auraPrices = { none: 0, fire: 150, ice: 200, nature: 250, magic: 400, golden: 600 };
const validSettings = new Set(['sound', 'music', 'showCoords']);
const rooms = new Map();
const userSockets = new Map();
const loginAttempts = new Map();

const findUserById = db.prepare('SELECT * FROM users WHERE id = ?');
const findUserByNick = db.prepare('SELECT * FROM users WHERE nickname_key = ?');
const updateProfile = db.prepare(`UPDATE users SET coins=?, unlocked_skins=?, current_skin=?, unlocked_auras=?, current_aura=?, total_kills=?, settings=? WHERE id=?`);

function normalizeNick(value) { return String(value || '').normalize('NFKC').trim(); }
function nicknameKey(value) { return normalizeNick(value).toLocaleLowerCase('en-US'); }
function safeJson(value, fallback) { try { const p = JSON.parse(value); return p; } catch (_) { return fallback; } }
function publicProfile(row) {
  return {
    id: row.id, nickname: row.nickname, isAdmin: !!row.is_admin, coins: row.coins,
    unlockedSkins: safeJson(row.unlocked_skins, ['default']), currentSkin: row.current_skin,
    unlockedAuras: safeJson(row.unlocked_auras, ['none']), currentAura: row.current_aura,
    totalKills: row.total_kills, settings: safeJson(row.settings, { sound: true, music: false, showCoords: false })
  };
}
function signToken(userId) {
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS })).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return payload + '.' + sig;
}
function verifyToken(token) {
  if (typeof token !== 'string' || token.length > 2048) return null;
  const parts = token.split('.'); if (parts.length !== 2) return null;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(parts[0]).digest();
  let actual; try { actual = Buffer.from(parts[1], 'base64url'); } catch (_) { return null; }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    if (!payload.uid || payload.exp < Math.floor(Date.now() / 1000)) return null;
    const user = findUserById.get(payload.uid);
    if (!user || user.is_banned) return null;
    return user;
  } catch (_) { return null; }
}
async function hashPassword(password, salt) { const d = await scrypt(password, salt, 64); return d.toString('hex'); }
function passwordMatches(a, b) { const aa = Buffer.from(a, 'hex'), bb = Buffer.from(b, 'hex'); return aa.length === bb.length && crypto.timingSafeEqual(aa, bb); }
function bearer(req) { const v = req.headers.authorization || ''; return v.startsWith('Bearer ') ? v.slice(7) : ''; }
function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; if (body.length > 32 * 1024) { reject(new Error('Слишком большой запрос')); req.destroy(); } });
    req.on('end', () => { try { resolve(body ? JSON.parse(body) : {}); } catch (_) { reject(new Error('Некорректный JSON')); } });
    req.on('error', reject);
  });
}
function corsOrigin(req) {
  const configured = process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',').map(x => x.trim()).filter(Boolean) : null;
  const origin = req && req.headers && req.headers.origin;
  if (!configured || !configured.length) return '*';
  return origin && configured.includes(origin) ? origin : configured[0];
}
function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Vary': 'Origin', 'Access-Control-Allow-Origin': corsOrigin(res.req), 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' });
  res.end(JSON.stringify(data));
}
function authUser(req) { return verifyToken(bearer(req)); }
function boundedInt(value, min, max, fallback) { const n = Number(value); return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.floor(n))) : fallback; }
function boundedNum(value, min, max, fallback) { const n = Number(value); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback; }
function sanitizeProfileInput(body, old) {
  const coins = boundedInt(body.coins, 0, 100000000, old.coins);
  const totalKills = boundedInt(body.totalKills, 0, 100000000, old.total_kills);
  const skins = Array.isArray(body.unlockedSkins) ? [...new Set(body.unlockedSkins.filter(x => Object.prototype.hasOwnProperty.call(skinPrices, x)))].slice(0, 20) : safeJson(old.unlocked_skins, ['default']);
  const auras = Array.isArray(body.unlockedAuras) ? [...new Set(body.unlockedAuras.filter(x => Object.prototype.hasOwnProperty.call(auraPrices, x)))].slice(0, 20) : safeJson(old.unlocked_auras, ['none']);
  if (!skins.includes('default')) skins.unshift('default');
  if (!auras.includes('none')) auras.unshift('none');
  const currentSkin = skins.includes(body.currentSkin) ? body.currentSkin : (skins.includes(old.current_skin) ? old.current_skin : 'default');
  const currentAura = auras.includes(body.currentAura) ? body.currentAura : (auras.includes(old.current_aura) ? old.current_aura : 'none');
  const oldSettings = safeJson(old.settings, { sound: true, music: false, showCoords: false });
  const settings = { ...oldSettings };
  if (body.settings && typeof body.settings === 'object') for (const k of validSettings) if (typeof body.settings[k] === 'boolean') settings[k] = body.settings[k];
  return { coins, totalKills, skins, auras, currentSkin, currentAura, settings };
}
function saveProfileFromClient(userId, body) {
  const old = findUserById.get(userId); if (!old) return null;
  const p = sanitizeProfileInput(body, old);
  updateProfile.run(p.coins, JSON.stringify(p.skins), p.currentSkin, JSON.stringify(p.auras), p.currentAura, p.totalKills, JSON.stringify(p.settings), userId);
  return publicProfile(findUserById.get(userId));
}

// ============ ROOM WORLD STATE (shared mutable state) ============
function createRoom() {
  return {
    players: Object.create(null),
    world: {
      createdAt: Date.now(),
      cutTrees: Object.create(null),
      openedChests: Object.create(null),
      foundVehicles: Object.create(null),
      walls: [],
      beds: [],
      firePatches: [],
      enemyHp: Object.create(null),
      enemyKills: Object.create(null),
      dayPhase: 0,
      weather: 'clear',
      boss: null,
      nextId: 1
    }
  };
}
function genId(room) { return room.world.nextId++; }
function publicWorldState(room) {
  return {
    cutTrees: Object.keys(room.world.cutTrees),
    openedChests: Object.keys(room.world.openedChests),
    foundVehicles: Object.keys(room.world.foundVehicles),
    walls: room.world.walls,
    beds: room.world.beds,
    firePatches: room.world.firePatches,
    enemyHp: room.world.enemyHp,
    enemyKills: Object.keys(room.world.enemyKills),
    dayPhase: room.world.dayPhase,
    weather: room.world.weather,
    boss: room.world.boss
  };
}
function generateChestLoot(isRare) {
  const r = () => Math.random();
  const m = isRare ? 2.5 : 1;
  return {
    wood: Math.floor((5 + r() * 10) * m),
    ammo: r() < 0.7 ? Math.floor((10 + r() * 20) * m) : 0,
    coins: Math.floor((5 + r() * 15) * m),
    pistol: r() < (isRare ? 0.4 : 0.15),
    grenades: r() < (isRare ? 0.6 : 0.3) ? (isRare ? 2 : 1) : 0,
    molotovs: r() < (isRare ? 0.5 : 0.2) ? (isRare ? 2 : 1) : 0
  };
}
function detachFromRoom(socket) {
  if (!socket.roomId) return;
  const room = rooms.get(socket.roomId);
  if (room) {
    delete room.players[socket.id];
    socket.to(socket.roomId).emit('playerLeft', socket.id);
    if (Object.keys(room.players).length === 0) rooms.delete(socket.roomId);
  }
  socket.leave(socket.roomId);
  socket.roomId = null;
}

// ============ HTTP SERVER ============
const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'Vary': 'Origin', 'Access-Control-Allow-Origin': corsOrigin(req), 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' });
    return res.end();
  }
  const url = new URL(req.url, 'http://localhost');
  try {
    if (req.method === 'GET' && url.pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Forest Robber server OK'); }
    if (req.method === 'GET' && url.pathname === '/health') return sendJson(res, 200, { ok: true });

    if (req.method === 'POST' && url.pathname === '/api/register') {
      const body = await readBody(req);
      const nickname = normalizeNick(body.nickname);
      const key = nicknameKey(nickname);
      const password = String(body.password || '');
      if (!/^[\p{L}\p{N}_-]{3,16}$/u.test(nickname)) return sendJson(res, 400, { error: 'Ник: 3–16 символов, буквы, цифры, _ или -' });
      if (password.length < 8 || password.length > 128) return sendJson(res, 400, { error: 'Пароль от 8 до 128 символов' });
      if (findUserByNick.get(key)) return sendJson(res, 409, { error: 'Этот никнейм уже занят' });
      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = await hashPassword(password, salt);
      const wantsAdmin = key === ADMIN_NICK && ADMIN_SETUP_KEY && String(body.adminSetupKey || '') === ADMIN_SETUP_KEY;
      if (key === ADMIN_NICK && ADMIN_SETUP_KEY && !wantsAdmin) return sendJson(res, 403, { error: 'Требуется ключ владельца' });
      try {
        const result = db.prepare(`INSERT INTO users (nickname,nickname_key,password_hash,password_salt,is_admin,created_at) VALUES (?,?,?,?,?,?)`).run(nickname, key, passwordHash, salt, wantsAdmin ? 1 : 0, Date.now());
        const row = findUserById.get(result.lastInsertRowid);
        return sendJson(res, 201, { token: signToken(row.id), profile: publicProfile(row) });
      } catch (e) {
        if (String(e.message).includes('UNIQUE')) return sendJson(res, 409, { error: 'Этот никнейм уже занят' });
        throw e;
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/login') {
      const body = await readBody(req);
      const key = nicknameKey(body.nickname);
      const ip = req.socket.remoteAddress || 'unknown';
      const attempt = loginAttempts.get(ip) || { count: 0, until: 0 };
      if (attempt.until > Date.now() && attempt.count >= 12) return sendJson(res, 429, { error: 'Слишком много попыток' });
      const row = findUserByNick.get(key);
      const password = String(body.password || '');
      let ok = false;
      if (row && password.length <= 128) { const c = await hashPassword(password, row.password_salt); ok = passwordMatches(c, row.password_hash); }
      if (!ok || (row && row.is_banned)) {
        attempt.count += 1; attempt.until = Date.now() + 10 * 60 * 1000; loginAttempts.set(ip, attempt);
        return sendJson(res, 401, { error: 'Неверный никнейм или пароль' });
      }
      loginAttempts.delete(ip);
      return sendJson(res, 200, { token: signToken(row.id), profile: publicProfile(row) });
    }

    if (req.method === 'GET' && url.pathname === '/api/profile') {
      const user = authUser(req);
      if (!user) return sendJson(res, 401, { error: 'Сессия истекла. Войдите снова.' });
      return sendJson(res, 200, { profile: publicProfile(user) });
    }

    if (req.method === 'POST' && url.pathname === '/api/profile/sync') {
      const user = authUser(req);
      if (!user) return sendJson(res, 401, { error: 'Требуется вход' });
      const body = await readBody(req);
      const row = findUserById.get(user.id);
      const now = Date.now();
      let windowStart = row.coin_sync_window || 0;
      let windowAmount = row.coin_sync_amount || 0;
      if (now - windowStart >= 60000) { windowStart = now; windowAmount = 0; }
      const requested = boundedInt(body.earnedCoins, 0, 100000, 0);
      const accepted = Math.min(requested, Math.max(0, 40 - windowAmount));
      const totalKills = boundedInt(body.totalKills, 0, 100000000, row.total_kills);
      const oldSettings = safeJson(row.settings, { sound:true, music:false, showCoords:false });
      const settings = { ...oldSettings };
      if (body.settings && typeof body.settings === 'object') for (const k of validSettings) if (typeof body.settings[k] === 'boolean') settings[k] = body.settings[k];
      db.prepare('UPDATE users SET coins=MIN(coins + ?, 100000000), total_kills=?, settings=?, coin_sync_window=?, coin_sync_amount=? WHERE id=?')
        .run(accepted, totalKills, JSON.stringify(settings), windowStart, windowAmount + accepted, user.id);
      return sendJson(res, 200, { profile: publicProfile(findUserById.get(user.id)), acceptedCoins: accepted, cappedCoins: requested - accepted });
    }

    if (req.method === 'POST' && url.pathname === '/api/admin/grant-self') {
      const user = authUser(req);
      if (!user || !user.is_admin) return sendJson(res, 403, { error: 'Недостаточно прав' });
      const body = await readBody(req);
      const amount = boundedInt(body.amount, 1, 10000, 1000);
      db.prepare('UPDATE users SET coins=MIN(coins + ?, 100000000) WHERE id=?').run(amount, user.id);
      return sendJson(res, 200, { profile: publicProfile(findUserById.get(user.id)) });
    }

    if (req.method === 'POST' && url.pathname === '/api/admin/unlock-auras') {
      const user = authUser(req);
      if (!user || !user.is_admin) return sendJson(res, 403, { error: 'Недостаточно прав' });
      db.prepare(`UPDATE users SET unlocked_auras='["none","fire","ice","nature","magic","golden"]' WHERE id=?`).run(user.id);
      return sendJson(res, 200, { profile: publicProfile(findUserById.get(user.id)) });
    }

    if (req.method === 'POST' && url.pathname === '/api/shop/purchase') {
      const user = authUser(req);
      if (!user) return sendJson(res, 401, { error: 'Требуется вход' });
      const body = await readBody(req);
      const type = body.type === 'aura' ? 'aura' : body.type === 'skin' ? 'skin' : '';
      const id = String(body.id || '');
      const price = type === 'skin' ? skinPrices[id] : type === 'aura' ? auraPrices[id] : undefined;
      if (price === undefined || price <= 0) return sendJson(res, 400, { error: 'Неизвестный предмет' });
      const table = type === 'skin' ? 'unlocked_skins' : 'unlocked_auras';
      const current = findUserById.get(user.id);
      const owned = safeJson(current[table], []);
      if (owned.includes(id)) return sendJson(res, 409, { error: 'Предмет уже куплен' });
      if (current.coins < price) return sendJson(res, 400, { error: 'Недостаточно монет' });
      const next = [...owned, id];
      const nextCoins = current.coins - price;
      if (type === 'skin') db.prepare('UPDATE users SET coins=?, unlocked_skins=?, current_skin=? WHERE id=?').run(nextCoins, JSON.stringify(next), id, user.id);
      else db.prepare('UPDATE users SET coins=?, unlocked_auras=?, current_aura=? WHERE id=?').run(nextCoins, JSON.stringify(next), id, user.id);
      return sendJson(res, 200, { profile: publicProfile(findUserById.get(user.id)) });
    }

    if (req.method === 'POST' && url.pathname === '/api/shop/select') {
      const user = authUser(req);
      if (!user) return sendJson(res, 401, { error: 'Требуется вход' });
      const body = await readBody(req);
      const id = String(body.id || '');
      if (body.type === 'skin') {
        const row = findUserById.get(user.id); const owned = safeJson(row.unlocked_skins, ['default']);
        if (!owned.includes(id)) return sendJson(res, 403, { error: 'Этот скин не куплен' });
        db.prepare('UPDATE users SET current_skin=? WHERE id=?').run(id, user.id);
      } else if (body.type === 'aura') {
        const row = findUserById.get(user.id); const owned = safeJson(row.unlocked_auras, ['none']);
        if (!owned.includes(id)) return sendJson(res, 403, { error: 'Эта аура не куплена' });
        db.prepare('UPDATE users SET current_aura=? WHERE id=?').run(id, user.id);
      } else return sendJson(res, 400, { error: 'Неизвестный тип' });
      return sendJson(res, 200, { profile: publicProfile(findUserById.get(user.id)) });
    }

    return sendJson(res, 404, { error: 'Не найдено' });
  } catch (error) {
    console.error('HTTP error:', error);
    if (!res.headersSent) sendJson(res, 500, { error: 'Внутренняя ошибка' });
  }
});

// ============ SOCKET.IO ============
const io = new Server(server, {
  cors: { origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',').map(x => x.trim()) : '*', methods: ['GET', 'POST'] },
  maxHttpBufferSize: 1e5
});
io.use((socket, next) => {
  const user = verifyToken(socket.handshake.auth && socket.handshake.auth.token);
  if (!user) return next(new Error('AUTH_REQUIRED'));
  socket.user = user; next();
});

io.on('connection', socket => {
  const uid = socket.user.id;
  if (!userSockets.has(uid)) userSockets.set(uid, new Set());
  userSockets.get(uid).add(socket.id);

  // ---------- JOIN / LEAVE ----------
  socket.on('joinRoom', (data = {}) => {
    const roomId = String(data.roomId || '').trim().toUpperCase().slice(0, 12);
    if (!/^[A-Z0-9_-]{3,12}$/.test(roomId)) return socket.emit('roomError', { message: 'Некорректный код комнаты' });
    detachFromRoom(socket);
    let room = rooms.get(roomId);
    if (!room) { room = createRoom(); rooms.set(roomId, room); }
    const existing = Object.values(room.players).find(p => p.userId === uid);
    if (existing) return socket.emit('roomError', { message: 'Этот аккаунт уже в комнате' });
    if (Object.keys(room.players).length >= 4) return socket.emit('roomError', { message: 'Комната заполнена' });
    const profile = publicProfile(findUserById.get(uid));
    socket.join(roomId); socket.roomId = roomId;
    room.players[socket.id] = {
      id: socket.id, userId: uid, nickname: profile.nickname, skin: profile.currentSkin,
      aura: profile.currentAura, x: SPAWN, y: SPAWN, dir: 0, hp: 100, maxHp: 100,
      moving: false, selectedSlot: 0, smoking: false, attacking: 0, joinedAt: Date.now()
    };
    socket.emit('roomState', { players: room.players });
    socket.emit('worldState', publicWorldState(room));
    socket.to(roomId).emit('playerJoined', room.players[socket.id]);
  });
  socket.on('leaveRoom', () => detachFromRoom(socket));
  socket.on('disconnect', () => {
    detachFromRoom(socket);
    const set = userSockets.get(uid);
    if (set) { set.delete(socket.id); if (!set.size) userSockets.delete(uid); }
  });

  // ---------- PLAYER STATE ----------
  socket.on('playerUpdate', (data = {}) => {
    if (!socket.roomId) return;
    const room = rooms.get(socket.roomId); const p = room && room.players[socket.id];
    if (!p) return;
    p.x = boundedNum(data.x, 0, WORLD_W, p.x);
    p.y = boundedNum(data.y, 0, WORLD_H, p.y);
    p.dir = boundedNum(data.dir, -Math.PI * 4, Math.PI * 4, p.dir);
    p.hp = boundedNum(data.hp, 0, 100, p.hp);
    p.moving = data.moving === true;
    if (Number.isFinite(Number(data.selectedSlot))) p.selectedSlot = boundedInt(data.selectedSlot, 0, 6, 0);
    if (typeof data.smoking === 'boolean') p.smoking = data.smoking;
    const profile = findUserById.get(uid);
    p.nickname = profile.nickname; p.skin = profile.current_skin; p.aura = profile.current_aura;
    socket.to(socket.roomId).volatile.emit('playerMoved', { ...p });
  });
  socket.on('setSelectedSlot', (data = {}) => {
    if (!socket.roomId) return;
    const room = rooms.get(socket.roomId); const p = room && room.players[socket.id];
    if (!p) return;
    p.selectedSlot = boundedInt(data.slot, 0, 6, 0);
    socket.to(socket.roomId).emit('selectedSlot', { id: socket.id, slot: p.selectedSlot });
  });
  socket.on('playerAction', (data = {}) => {
    if (!socket.roomId) return;
    const action = String(data.action || '').slice(0, 32);
    if (!action) return;
    socket.to(socket.roomId).emit('playerAction', { id: socket.id, action, time: Date.now() });
  });

  // ---------- CHAT ----------
  socket.on('chatMessage', (data = {}) => {
    if (!socket.roomId) return;
    const room = rooms.get(socket.roomId); if (!room || !room.players[socket.id]) return;
    const text = String(data.text || '').trim().slice(0, 120);
    if (!text) return;
    io.to(socket.roomId).emit('chatMessage', { id: socket.id, nickname: socket.user.nickname, text, time: Date.now() });
  });

  // ---------- PvP ----------
  socket.on('pvpAttack', (data = {}) => {
    try {
      if (!socket.roomId) return;
      const room = rooms.get(socket.roomId);
      if (!room || !room.players) return;
      const shooter = room.players[socket.id];
      const target = room.players[String(data.targetId || '')];
      if (!shooter || !target || shooter.id === target.id) return;
      if ((shooter.hp || 0) <= 0 || (target.hp || 0) <= 0) return;
      const isPistol = data.kind === 'pistol';
      const dmg = boundedInt(data.damage, 1, isPistol ? 25 : 18, isPistol ? 15 : 10);
      target.hp = Math.max(0, (target.hp || 100) - dmg);
      const targetSocket = io.sockets.sockets.get(target.id);
      if (targetSocket) targetSocket.emit('playerDamaged', { targetId: target.id, hp: target.hp, killerId: socket.id, killerNickname: shooter.nickname || 'Игрок', kind: data.kind || 'melee' });
      socket.to(socket.roomId).emit('playerMoved', { ...target });
      if (target.hp <= 0) {
        io.to(socket.roomId).emit('killFeed', { message: `💀 ${shooter.nickname || 'Игрок'} убил ${target.nickname || 'игрока'} ${isPistol ? '🔫' : '⚔️'}` });
        setTimeout(() => {
          const r = rooms.get(socket.roomId); if (!r || !r.players || !r.players[target.id]) return;
          const t = r.players[target.id];
          t.hp = t.maxHp || 100;
          t.x = SPAWN + (Math.random() - 0.5) * 300;
          t.y = SPAWN + (Math.random() - 0.5) * 300;
          const ts = io.sockets.sockets.get(t.id);
          if (ts) ts.emit('playerRespawn', { x: t.x, y: t.y, hp: t.hp });
          socket.to(socket.roomId).emit('playerMoved', { ...t });
        }, 3000);
      }
    } catch (e) { console.error('[pvpAttack]', e); }
  });

  // ---------- SLEEP ----------
  socket.on('sleepInBed', (data = {}) => {
    if (!socket.roomId) return;
    const room = rooms.get(socket.roomId); const p = room && room.players[socket.id];
    if (!p) return;
    io.to(socket.roomId).emit('someoneSleeping', {
      byId: socket.id, byNickname: p.nickname || 'Игрок',
      bedX: boundedNum(data.bedX, 0, WORLD_W, 0), bedY: boundedNum(data.bedY, 0, WORLD_H, 0)
    });
  });

  // ---------- WORLD SYNC ----------
  socket.on('cutTree', (data = {}) => {
    if (!socket.roomId) return;
    const room = rooms.get(socket.roomId); if (!room) return;
    const key = String(data.key || '').slice(0, 32); if (!key) return;
    if (room.world.cutTrees[key]) return;
    room.world.cutTrees[key] = Date.now();
    socket.to(socket.roomId).emit('treeCut', { key });
  });
  socket.on('openChest', (data = {}) => {
    if (!socket.roomId) return;
    const room = rooms.get(socket.roomId); if (!room) return;
    const key = String(data.key || '').slice(0, 32); if (!key) return;
    if (room.world.openedChests[key]) return socket.emit('chestOpened', { key, already: true });
    const loot = generateChestLoot(data.rare === true);
    room.world.openedChests[key] = { at: Date.now(), by: socket.id };
    socket.emit('chestOpened', { key, loot, already: false });
    socket.to(socket.roomId).emit('chestOpened', { key, by: socket.id, already: false });
  });
  socket.on('takeVehicle', (data = {}) => {
    if (!socket.roomId) return;
    const room = rooms.get(socket.roomId); if (!room) return;
    const key = String(data.key || '').slice(0, 32); if (!key) return;
    if (room.world.foundVehicles[key]) return socket.emit('vehicleTaken', { key, already: true });
    room.world.foundVehicles[key] = { at: Date.now(), by: socket.id, type: data.type === 'bike' ? 'bike' : 'car' };
    socket.to(socket.roomId).emit('vehicleTaken', { key, by: socket.id, type: room.world.foundVehicles[key].type });
  });
  socket.on('placeWall', (data = {}) => {
    if (!socket.roomId) return;
    const room = rooms.get(socket.roomId); if (!room || !room.players[socket.id]) return;
    const wall = {
      id: genId(room),
      x: boundedNum(data.x, 0, WORLD_W, 0),
      y: boundedNum(data.y, 0, WORLD_H, 0),
      angle: boundedNum(data.angle, -Math.PI * 4, Math.PI * 4, 0),
      hp: 120, owner: socket.id, ownerNick: room.players[socket.id].nickname
    };
    room.world.walls.push(wall);
    socket.to(socket.roomId).emit('wallPlaced', wall);
  });
  socket.on('placeBed', (data = {}) => {
    if (!socket.roomId) return;
    const room = rooms.get(socket.roomId); if (!room || !room.players[socket.id]) return;
    const bed = {
      id: genId(room),
      x: boundedNum(data.x, 0, WORLD_W, 0),
      y: boundedNum(data.y, 0, WORLD_H, 0),
      owner: socket.id, ownerNick: room.players[socket.id].nickname
    };
    room.world.beds.push(bed);
    socket.to(socket.roomId).emit('bedPlaced', bed);
  });
  socket.on('createFirePatch', (data = {}) => {
    if (!socket.roomId) return;
    const room = rooms.get(socket.roomId); if (!room) return;
    const now = Date.now();
    const patch = {
      id: genId(room),
      x: boundedNum(data.x, 0, WORLD_W, 0),
      y: boundedNum(data.y, 0, WORLD_H, 0),
      radius: boundedNum(data.radius, 10, 80, 30),
      createdAt: now, expires: now + 15000, ownerId: socket.id
    };
    room.world.firePatches.push(patch);
    socket.to(socket.roomId).emit('firePatch', patch);
  });

  // ---------- ENEMIES / BOSS ----------
  socket.on('damageEnemy', (data = {}) => {
    if (!socket.roomId) return;
    const room = rooms.get(socket.roomId); if (!room) return;
    const id = String(data.enemyId || '').slice(0, 64); if (!id) return;
    const dmg = boundedInt(data.damage, 1, 200, 1);
    const curr = room.world.enemyHp[id] || { hp: boundedInt(data.maxHp, 1, 5000, 100), maxHp: boundedInt(data.maxHp, 1, 5000, 100) };
    curr.hp = Math.max(0, curr.hp - dmg);
    curr.lastHit = Date.now();
    room.world.enemyHp[id] = curr;
    if (curr.hp <= 0 && !room.world.enemyKills[id]) {
      room.world.enemyKills[id] = Date.now();
      io.to(socket.roomId).emit('enemyKilled', { enemyId: id, byId: socket.id, byNick: socket.user.nickname });
    } else {
      socket.to(socket.roomId).emit('enemyDamaged', { enemyId: id, hp: curr.hp, maxHp: curr.maxHp });
    }
  });
  socket.on('spawnBoss', (data = {}) => {
    if (!socket.roomId) return;
    const room = rooms.get(socket.roomId); if (!room) return;
    if (room.world.boss && room.world.boss.hp > 0) return;
    room.world.boss = {
      x: boundedNum(data.x, 100, WORLD_W - 100, SPAWN + 400),
      y: boundedNum(data.y, 100, WORLD_H - 100, SPAWN + 400),
      hp: 500, maxHp: 500, spawnedAt: Date.now()
    };
    io.to(socket.roomId).emit('bossSpawned', room.world.boss);
  });
  socket.on('damageBoss', (data = {}) => {
    if (!socket.roomId) return;
    const room = rooms.get(socket.roomId); if (!room || !room.world.boss) return;
    const dmg = boundedInt(data.damage, 1, 200, 1);
    room.world.boss.hp = Math.max(0, room.world.boss.hp - dmg);
    io.to(socket.roomId).emit('bossDamaged', { hp: room.world.boss.hp, maxHp: room.world.boss.maxHp });
    if (room.world.boss.hp <= 0) {
      io.to(socket.roomId).emit('bossKilled', { byId: socket.id, byNick: socket.user.nickname });
      io.to(socket.roomId).emit('killFeed', { message: `👑 ${socket.user.nickname} убил Короля разбойников` });
      room.world.boss = null;
    }
  });

  // ---------- BULLETS / THROWN ----------
  socket.on('spawnBullet', (data = {}) => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('bulletSpawned', {
      id: String(data.id || '').slice(0, 32),
      x: boundedNum(data.x, 0, WORLD_W, 0), y: boundedNum(data.y, 0, WORLD_H, 0),
      dx: boundedNum(data.dx, -1, 1, 1), dy: boundedNum(data.dy, -1, 1, 0),
      type: data.type === 'enemy' ? 'enemy' : 'player',
      ownerId: socket.id
    });
  });
  socket.on('bulletDead', (data = {}) => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('bulletDead', { id: String(data.id || '').slice(0, 32) });
  });
  socket.on('throwItem', (data = {}) => {
    if (!socket.roomId) return;
    socket.to(socket.roomId).emit('thrownItem', {
      id: String(data.id || '').slice(0, 32),
      type: data.type === 'molotov' ? 'molotov' : 'grenade',
      x: boundedNum(data.x, 0, WORLD_W, 0), y: boundedNum(data.y, 0, WORLD_H, 0),
      dx: boundedNum(data.dx, -2000, 2000, 0), dy: boundedNum(data.dy, -2000, 2000, 0),
      ownerId: socket.id
    });
  });
  socket.on('itemExploded', (data = {}) => {
    if (!socket.roomId) return;
    io.to(socket.roomId).emit('itemExploded', {
      id: String(data.id || '').slice(0, 32),
      x: boundedNum(data.x, 0, WORLD_W, 0), y: boundedNum(data.y, 0, WORLD_H, 0),
      type: data.type === 'molotov' ? 'molotov' : 'grenade'
    });
  });

  // ---------- ADMIN ----------
  socket.on('adminAction', (data = {}) => {
    const admin = findUserById.get(uid);
    if (!admin || !admin.is_admin) return socket.emit('adminError', { message: 'Недостаточно прав' });
    if (data.action === 'weather') {
      const allowed = new Set(['clear', 'rain', 'storm', 'fog', 'snow', 'sand']);
      if (allowed.has(data.weather) && socket.roomId) {
        const room = rooms.get(socket.roomId);
        if (room) { room.world.weather = data.weather; io.to(socket.roomId).emit('adminWeather', { weather: data.weather }); }
      }
      return;
    }
    if (data.action === 'spawnBoss' && socket.roomId) {
      const room = rooms.get(socket.roomId);
      if (room && (!room.world.boss || room.world.boss.hp <= 0)) {
        room.world.boss = {
          x: boundedNum(data.x, 100, WORLD_W - 100, SPAWN + 400),
          y: boundedNum(data.y, 100, WORLD_H - 100, SPAWN + 400),
          hp: 500, maxHp: 500, spawnedAt: Date.now()
        };
        io.to(socket.roomId).emit('bossSpawned', room.world.boss);
      }
      return;
    }
    const room = socket.roomId && rooms.get(socket.roomId);
    if (!room) return;
    const target = room.players[String(data.targetId || '')];
    if (!target) return;
    const targetSocket = io.sockets.sockets.get(target.id);
    if (data.action === 'giveCoins') {
      const amount = boundedInt(data.amount, 1, 10000, 100);
      db.prepare('UPDATE users SET coins=MIN(coins + ?, 100000000) WHERE id=?').run(amount, target.userId);
      const updated = publicProfile(findUserById.get(target.userId));
      if (targetSocket) targetSocket.emit('profileUpdated', { profile: updated, message: `Владелец выдал вам ${amount} монет` });
    } else if (data.action === 'kick') {
      if (targetSocket) { targetSocket.emit('adminKicked', { reason: 'Вас выгнал владелец' }); setTimeout(() => targetSocket.disconnect(true), 100); }
    } else if (data.action === 'ban') {
      db.prepare('UPDATE users SET is_banned=1 WHERE id=?').run(target.userId);
      db.prepare('INSERT OR REPLACE INTO bans(user_id,reason,created_at) VALUES(?,?,?)').run(target.userId, 'Вы забанены владельцем', Date.now());
      const sockets = userSockets.get(target.userId);
      if (sockets) for (const sid of sockets) { const s = io.sockets.sockets.get(sid); if (s) { s.emit('adminBanned', { reason: 'Вы забанены владельцем' }); setTimeout(() => s.disconnect(true), 100); } }
    } else if (data.action === 'teleportToAdmin' && socket.roomId) {
      const adminP = room.players[socket.id];
      if (adminP && targetSocket) {
        target.x = adminP.x + 60; target.y = adminP.y + 60;
        targetSocket.emit('adminTeleport', { x: target.x, y: target.y });
      }
    } else if (data.action === 'giveItem') {
      if (targetSocket) targetSocket.emit('adminGift', { item: data.item });
    }
  });
});

// ============ PERIODIC TICKS ============
setInterval(() => {
  const now = Date.now();
  for (const [roomId, room] of rooms) {
    if (!room.players || Object.keys(room.players).length === 0) continue;
    room.world.dayPhase = ((now - room.world.createdAt) / DAY_CYCLE_MS) % 1;
    io.to(roomId).emit('worldTick', { dayPhase: room.world.dayPhase, weather: room.world.weather });
  }
}, 3000);

setInterval(() => {
  const now = Date.now();
  for (const [roomId, room] of rooms) {
    const before = room.world.firePatches.length;
    room.world.firePatches = room.world.firePatches.filter(p => p.expires > now);
    if (room.world.firePatches.length !== before) io.to(roomId).emit('firePatchesSync', { patches: room.world.firePatches });
  }
}, 5000);

server.listen(PORT, () => console.log(`Forest Robber server listening on ${PORT}; database: ${DB_PATH}`));
