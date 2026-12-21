// Total Transfer BOL — servidor multiusuário
// Sem dependências externas: requer apenas Node.js >= 22.13 (usa node:sqlite embutido).
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { execFile } = require('node:child_process');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'data'));
const PUBLIC_DIR = path.join(__dirname, 'public');
// "Impressão digital" das telas: muda quando o código do site muda. Vai em toda
// resposta da API; o navegador com uma versão antiga aberta mostra "Recarregar".
const FRONTEND_VERSION = (() => {
    const h = crypto.createHash('sha256');
    for (const f of fs.readdirSync(PUBLIC_DIR).filter(f => /\.(html|js)$/.test(f)).sort()) {
        h.update(f).update(fs.readFileSync(path.join(PUBLIC_DIR, f)));
    }
    return h.digest('hex').slice(0, 12);
})();
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const SESSION_DAYS = 30;
const MAX_JSON_BYTES = 20 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
// Atrás de Cloudflare Tunnel / proxy com HTTPS, os cookies passam a exigir HTTPS.
const SECURE_COOKIES = process.env.SECURE_COOKIES === '1';

// Coleções sincronizadas e o campo que identifica cada registro.
const COLLECTIONS = {
    clients: 'id',
    products: 'id',
    orders: 'id',
    tasks: 'id',
    romaneios: 'archiveCode',
    wa_templates: 'id',
    wa_history: 'id',
    cashflow: 'id'
};

const MODULES = ['dashboard', 'calculator', 'orders', 'romaneio', 'daily_report', 'clients', 'products', 'tasks', 'whatsapp', 'caixa'];

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// Banco de dados
// ---------------------------------------------------------------------------
const db = new DatabaseSync(path.join(DATA_DIR, 'totaltransfer.db'));
db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        is_admin INTEGER NOT NULL DEFAULT 0,
        modules TEXT NOT NULL DEFAULT '[]',
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS records (
        collection TEXT NOT NULL,
        id TEXT NOT NULL,
        data TEXT,
        sort REAL NOT NULL DEFAULT 0,
        deleted INTEGER NOT NULL DEFAULT 0,
        seq INTEGER NOT NULL,
        updated_at TEXT NOT NULL,
        updated_by TEXT,
        PRIMARY KEY (collection, id)
    );
    CREATE INDEX IF NOT EXISTS idx_records_seq ON records(seq);

    CREATE TABLE IF NOT EXISTS counters (
        prefix TEXT PRIMARY KEY,
        next INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sectors (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        modules TEXT NOT NULL DEFAULT '[]'
    );
`);
if (!db.prepare('PRAGMA table_info(users)').all().some(c => c.name === 'sector_id')) {
    db.exec('ALTER TABLE users ADD COLUMN sector_id INTEGER REFERENCES sectors(id) ON DELETE SET NULL');
}

function getMeta(key, fallback = null) {
    const row = db.prepare('SELECT value FROM meta WHERE key = ?').get(key);
    return row ? row.value : fallback;
}
function setMeta(key, value) {
    db.prepare('INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
}
function nextSeq() {
    const n = Number(getMeta('seq', '0')) + 1;
    setMeta('seq', n);
    return n;
}
function currentSeq() {
    return Number(getMeta('seq', '0'));
}

function tx(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
        const r = fn();
        db.exec('COMMIT');
        return r;
    } catch (e) {
        db.exec('ROLLBACK');
        throw e;
    }
}

// ---------------------------------------------------------------------------
// Senhas e sessões
// ---------------------------------------------------------------------------
function hashPassword(password) {
    const salt = crypto.randomBytes(16);
    const hash = crypto.scryptSync(password, salt, 64);
    return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}
function verifyPassword(password, stored) {
    const [scheme, saltHex, hashHex] = String(stored).split('$');
    if (scheme !== 'scrypt') return false;
    const expected = Buffer.from(hashHex, 'hex');
    const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
    return crypto.timingSafeEqual(expected, actual);
}

function createSession(userId) {
    const token = crypto.randomBytes(32).toString('hex');
    const expires = Date.now() + SESSION_DAYS * 86400 * 1000;
    db.prepare('INSERT INTO sessions(token, user_id, expires_at) VALUES(?, ?, ?)').run(token, userId, expires);
    return token;
}

function parseCookies(req) {
    const out = {};
    (req.headers.cookie || '').split(';').forEach(part => {
        const i = part.indexOf('=');
        if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    });
    return out;
}

function sessionCookie(token, maxAgeSec) {
    return `tt_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}${SECURE_COOKIES ? '; Secure' : ''}`;
}

function userFromRequest(req) {
    const token = parseCookies(req).tt_session;
    if (!token) return null;
    const row = db.prepare(`
        SELECT u.*, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token = ?`).get(token);
    if (!row || !row.active || row.expires_at < Date.now()) return null;
    return publicUser(row);
}

// Acesso final = módulos do setor + módulos extras do próprio usuário.
function publicUser(row) {
    const sector = row.sector_id ? db.prepare('SELECT * FROM sectors WHERE id = ?').get(row.sector_id) : null;
    const sectorModules = sector ? JSON.parse(sector.modules || '[]') : [];
    const extraModules = JSON.parse(row.modules || '[]');
    const union = MODULES.filter(m => sectorModules.includes(m) || extraModules.includes(m));
    return {
        id: row.id,
        username: row.username,
        name: row.name,
        isAdmin: !!row.is_admin,
        sectorId: sector ? sector.id : null,
        sectorName: sector ? sector.name : null,
        sectorModules,
        extraModules,
        modules: row.is_admin ? MODULES.slice() : union,
        active: !!row.active
    };
}

function listSectors() {
    return db.prepare(`
        SELECT s.*, (SELECT COUNT(*) FROM users u WHERE u.sector_id = s.id) AS user_count
        FROM sectors s ORDER BY s.name COLLATE NOCASE`).all()
        .map(s => ({ id: s.id, name: s.name, modules: JSON.parse(s.modules || '[]'), userCount: s.user_count }));
}

function validSectorId(v) {
    if (v === null || v === undefined || v === '') return null;
    const row = db.prepare('SELECT id FROM sectors WHERE id = ?').get(Number(v));
    if (!row) throw Object.assign(new Error('Setor não encontrado.'), { status: 400 });
    return row.id;
}

// Limite simples de tentativas de login por IP (10 por 15 min).
const loginAttempts = new Map();
function tooManyAttempts(ip) {
    const now = Date.now();
    const list = (loginAttempts.get(ip) || []).filter(t => now - t < 15 * 60 * 1000);
    loginAttempts.set(ip, list);
    return list.length >= 10;
}
function registerFailedAttempt(ip) {
    const list = loginAttempts.get(ip) || [];
    list.push(Date.now());
    loginAttempts.set(ip, list);
}

// ---------------------------------------------------------------------------
// Utilitários HTTP
// ---------------------------------------------------------------------------
function send(res, status, body, headers = {}) {
    const isBuf = Buffer.isBuffer(body);
    const payload = isBuf || typeof body === 'string' ? body : JSON.stringify(body);
    res.writeHead(status, {
        'Content-Type': isBuf || typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-TT-Version': FRONTEND_VERSION,
        ...headers
    });
    res.end(payload);
}

function readBody(req, limit) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        req.on('data', c => {
            size += c.length;
            if (size > limit) {
                reject(Object.assign(new Error('Arquivo grande demais'), { status: 413 }));
                req.destroy();
                return;
            }
            chunks.push(c);
        });
        req.on('end', () => resolve(Buffer.concat(chunks)));
        req.on('error', reject);
    });
}

async function readJson(req) {
    const buf = await readBody(req, MAX_JSON_BYTES);
    try {
        return JSON.parse(buf.toString('utf8') || '{}');
    } catch {
        throw Object.assign(new Error('JSON inválido'), { status: 400 });
    }
}

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.pdf': 'application/pdf',
    '.ico': 'image/x-icon',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.bin': 'application/octet-stream'
};
const EXT_BY_MIME = Object.fromEntries(Object.entries(MIME).map(([ext, mime]) => [mime.split(';')[0], ext]));
EXT_BY_MIME['image/jpeg'] = '.jpg';

function serveFile(res, filePath, extraHeaders = {}) {
    fs.stat(filePath, (err, st) => {
        if (err || !st.isFile()) return send(res, 404, 'Não encontrado');
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
            'Content-Type': MIME[ext] || 'application/octet-stream',
            'Content-Length': st.size,
            'X-Content-Type-Options': 'nosniff',
            ...extraHeaders
        });
        fs.createReadStream(filePath).pipe(res);
    });
}

function redirect(res, location) {
    res.writeHead(302, { Location: location });
    res.end();
}

// ---------------------------------------------------------------------------
// Dados
// ---------------------------------------------------------------------------
function allRecords() {
    const out = {};
    for (const c of Object.keys(COLLECTIONS)) out[c] = [];
    const rows = db.prepare('SELECT collection, data, sort FROM records WHERE deleted = 0 ORDER BY sort DESC').all();
    for (const r of rows) {
        if (out[r.collection]) out[r.collection].push({ data: JSON.parse(r.data), sort: r.sort });
    }
    return out;
}

function changesSince(since) {
    return db.prepare('SELECT collection, id, data, sort, deleted, seq, updated_by FROM records WHERE seq > ? ORDER BY seq ASC')
        .all(since)
        .map(r => ({
            collection: r.collection,
            id: r.id,
            data: r.deleted ? null : JSON.parse(r.data),
            sort: r.sort,
            deleted: !!r.deleted,
            by: r.updated_by
        }));
}

const upsertStmt = db.prepare(`
    INSERT INTO records(collection, id, data, sort, deleted, seq, updated_at, updated_by)
    VALUES(?, ?, ?, ?, 0, ?, datetime('now'), ?)
    ON CONFLICT(collection, id) DO UPDATE SET
        data = excluded.data, sort = excluded.sort, deleted = 0,
        seq = excluded.seq, updated_at = excluded.updated_at, updated_by = excluded.updated_by`);
const deleteStmt = db.prepare(`
    UPDATE records SET data = NULL, deleted = 1, seq = ?, updated_at = datetime('now'), updated_by = ?
    WHERE collection = ? AND id = ? AND deleted = 0`);

function applySync(collection, upserts, deletes, userName) {
    const key = COLLECTIONS[collection];
    return tx(() => {
        for (const item of upserts) {
            const rec = item && item.data;
            const id = rec && rec[key];
            if (id === undefined || id === null || id === '') continue;
            upsertStmt.run(collection, String(id), JSON.stringify(rec), Number(item.sort) || 0, nextSeq(), userName);
        }
        for (const id of deletes) {
            deleteStmt.run(nextSeq(), userName, collection, String(id));
        }
        return currentSeq();
    });
}

function replaceAll(payload, userName) {
    return tx(() => {
        const seqAtStart = currentSeq();
        for (const [collection, key] of Object.entries(COLLECTIONS)) {
            const list = payload[collection];
            if (!Array.isArray(list)) continue;
            const ids = new Set();
            list.forEach((rec, idx) => {
                const id = rec && rec[key];
                if (id === undefined || id === null || id === '') return;
                ids.add(String(id));
                upsertStmt.run(collection, String(id), JSON.stringify(rec), list.length - idx, nextSeq(), userName);
            });
            const existing = db.prepare('SELECT id FROM records WHERE collection = ? AND deleted = 0').all(collection);
            for (const row of existing) {
                if (!ids.has(row.id)) deleteStmt.run(nextSeq(), userName, collection, row.id);
            }
        }
        db.prepare('DELETE FROM counters').run();
        setMeta('epoch', Date.now());
        return { from: seqAtStart, to: currentSeq() };
    });
}

// Reserva o próximo número sequencial para um prefixo (BOL, TSK, CLI, PROD, ARQ-2026...).
function reserveNumber(prefix, start) {
    return tx(() => {
        let row = db.prepare('SELECT next FROM counters WHERE prefix = ?').get(prefix);
        let next;
        if (row) {
            next = row.next;
        } else {
            // Primeira vez: começa depois do maior número já existente nos dados.
            let max = start - 1;
            const like = prefix.replace(/[%_]/g, '') + '-%';
            const rows = db.prepare('SELECT id FROM records WHERE id LIKE ?').all(like);
            for (const r of rows) {
                const n = parseInt(r.id.slice(prefix.length + 1), 10);
                if (Number.isFinite(n) && n > max) max = n;
            }
            next = max + 1;
        }
        db.prepare('INSERT INTO counters(prefix, next) VALUES(?, ?) ON CONFLICT(prefix) DO UPDATE SET next = excluded.next')
            .run(prefix, next + 1);
        return next;
    });
}

function seedIfEmpty(seed, userName) {
    if (getMeta('seeded') === '1') return false;
    replaceAll(seed, userName);
    setMeta('seeded', '1');
    return true;
}

// ---------------------------------------------------------------------------
// Usuários (admin)
// ---------------------------------------------------------------------------
function sanitizeModules(list) {
    return Array.isArray(list) ? MODULES.filter(m => list.includes(m)) : [];
}

function listUsers() {
    return db.prepare('SELECT * FROM users ORDER BY name COLLATE NOCASE').all().map(publicUser);
}

function adminCount(excludeId = null) {
    return db.prepare('SELECT COUNT(*) n FROM users WHERE is_admin = 1 AND active = 1 AND id != ?').get(excludeId ?? -1).n;
}

// ---------------------------------------------------------------------------
// Rotas
// ---------------------------------------------------------------------------
async function handleApi(req, res, url, user) {
    const p = url.pathname;
    const m = req.method;

    if (p === '/api/login' && m === 'POST') {
        const ip = req.headers['cf-connecting-ip'] || req.socket.remoteAddress;
        if (tooManyAttempts(ip)) return send(res, 429, { error: 'Muitas tentativas. Aguarde 15 minutos.' });
        const { username, password } = await readJson(req);
        const row = db.prepare('SELECT * FROM users WHERE username = ?').get(String(username || '').trim());
        if (!row || !row.active || !verifyPassword(String(password || ''), row.password_hash)) {
            registerFailedAttempt(ip);
            return send(res, 401, { error: 'Usuário ou senha incorretos.' });
        }
        const token = createSession(row.id);
        return send(res, 200, { user: publicUser(row) }, { 'Set-Cookie': sessionCookie(token, SESSION_DAYS * 86400) });
    }

    if (p === '/api/logout' && m === 'POST') {
        const token = parseCookies(req).tt_session;
        if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
        return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', 0) });
    }

    if (!user) return send(res, 401, { error: 'Sessão expirada. Faça login novamente.' });

    // Proteção CSRF básica: requisições que alteram dados precisam vir do próprio site.
    if (m !== 'GET' && req.headers['x-requested-with'] !== 'TTSync') {
        return send(res, 403, { error: 'Requisição recusada.' });
    }

    if (p === '/api/me' && m === 'GET') return send(res, 200, { user });

    if (p === '/api/me/password' && m === 'POST') {
        const { current, next } = await readJson(req);
        const row = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
        if (!verifyPassword(String(current || ''), row.password_hash)) return send(res, 400, { error: 'Senha atual incorreta.' });
        if (String(next || '').length < 6) return send(res, 400, { error: 'A nova senha precisa ter pelo menos 6 caracteres.' });
        db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(String(next)), user.id);
        return send(res, 200, { ok: true });
    }

    if (p === '/api/bootstrap' && m === 'GET') {
        return send(res, 200, { seq: currentSeq(), epoch: getMeta('epoch', '0'), seeded: getMeta('seeded') === '1', data: allRecords() });
    }

    if (p === '/api/seed' && m === 'POST') {
        // Só popula na primeira vez (banco vazio) com os dados padrão do HTML.
        const body = await readJson(req);
        const done = seedIfEmpty(body, user.name);
        return send(res, 200, { seeded: done, seq: currentSeq() });
    }

    if (p === '/api/changes' && m === 'GET') {
        const since = Number(url.searchParams.get('since') || 0);
        return send(res, 200, { seq: currentSeq(), epoch: getMeta('epoch', '0'), changes: changesSince(since) });
    }

    if (p === '/api/sync' && m === 'POST') {
        const { collection, upserts = [], deletes = [] } = await readJson(req);
        if (!COLLECTIONS[collection]) return send(res, 400, { error: 'Coleção inválida.' });
        const seq = applySync(collection, upserts, deletes, user.name);
        return send(res, 200, { seq });
    }

    if (p === '/api/sequence' && m === 'POST') {
        const { prefix, start } = await readJson(req);
        if (!/^[A-Z]{2,5}(-\d{4})?$/.test(String(prefix || ''))) return send(res, 400, { error: 'Prefixo inválido.' });
        return send(res, 200, { number: reserveNumber(prefix, Number(start) || 1) });
    }

    if (p === '/api/uploads' && m === 'POST') {
        const mime = String(req.headers['content-type'] || '').split(';')[0].trim();
        const ext = EXT_BY_MIME[mime] || '.bin';
        const buf = await readBody(req, MAX_UPLOAD_BYTES);
        const name = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 40) + ext;
        const dest = path.join(UPLOAD_DIR, name);
        if (!fs.existsSync(dest)) fs.writeFileSync(dest, buf);
        return send(res, 200, { url: `/uploads/${name}` });
    }

    // --- Administração ---
    if (p.startsWith('/api/admin/') && !user.isAdmin) return send(res, 403, { error: 'Apenas administradores.' });

    if (p === '/api/admin/replace-all' && m === 'POST') {
        const body = await readJson(req);
        const r = replaceAll(body, user.name);
        return send(res, 200, { seq: r.to });
    }

    if (p === '/api/admin/system' && m === 'GET') {
        return send(res, 200, await systemInfo(url.searchParams.get('check') === '1'));
    }

    if (p === '/api/admin/system/restart' && m === 'POST') {
        if (!SUPERVISED) return send(res, 409, { error: 'Este servidor não foi aberto pelo INICIAR.bat novo. Feche o sistema no PC da loja e abra pelo INICIAR.bat uma vez; depois o reinício pelo site passa a funcionar.' });
        if (restarting) return send(res, 409, { error: 'O sistema já está reiniciando.' });
        restarting = true;
        const update = await pullUpdate();
        console.log(`[${new Date().toLocaleString('pt-BR')}] Reinício pedido pelo site por ${user.username}${update.changed ? ' (com atualização)' : ''}.`);
        send(res, 200, { restarting: true, startedAt: STARTED_AT, update });
        // Dá tempo da resposta chegar ao navegador antes de sair.
        setTimeout(() => process.exit(RESTART_EXIT_CODE), 700);
        return;
    }

    if (p === '/api/admin/users' && m === 'GET') return send(res, 200, { users: listUsers(), sectors: listSectors(), modules: MODULES });

    // --- Setores de acesso ---
    if (p === '/api/admin/sectors' && m === 'POST') {
        const b = await readJson(req);
        const name = String(b.name || '').trim();
        if (!name) return send(res, 400, { error: 'Informe o nome do setor.' });
        if (db.prepare('SELECT 1 FROM sectors WHERE name = ?').get(name)) return send(res, 400, { error: 'Já existe um setor com esse nome.' });
        db.prepare('INSERT INTO sectors(name, modules) VALUES(?, ?)').run(name, JSON.stringify(sanitizeModules(b.modules)));
        return send(res, 200, { sectors: listSectors(), users: listUsers() });
    }

    const sectorMatch = p.match(/^\/api\/admin\/sectors\/(\d+)$/);
    if (sectorMatch && m === 'PUT') {
        const id = Number(sectorMatch[1]);
        const row = db.prepare('SELECT * FROM sectors WHERE id = ?').get(id);
        if (!row) return send(res, 404, { error: 'Setor não encontrado.' });
        const b = await readJson(req);
        const name = b.name !== undefined ? String(b.name).trim() : row.name;
        if (!name) return send(res, 400, { error: 'Informe o nome do setor.' });
        if (db.prepare('SELECT 1 FROM sectors WHERE name = ? AND id != ?').get(name, id)) return send(res, 400, { error: 'Já existe um setor com esse nome.' });
        const modules = b.modules !== undefined ? JSON.stringify(sanitizeModules(b.modules)) : row.modules;
        db.prepare('UPDATE sectors SET name = ?, modules = ? WHERE id = ?').run(name, modules, id);
        return send(res, 200, { sectors: listSectors(), users: listUsers() });
    }

    if (sectorMatch && m === 'DELETE') {
        const id = Number(sectorMatch[1]);
        db.prepare('UPDATE users SET sector_id = NULL WHERE sector_id = ?').run(id);
        db.prepare('DELETE FROM sectors WHERE id = ?').run(id);
        return send(res, 200, { sectors: listSectors(), users: listUsers() });
    }

    if (p === '/api/admin/users' && m === 'POST') {
        const b = await readJson(req);
        const username = String(b.username || '').trim();
        const name = String(b.name || '').trim();
        if (!/^[a-zA-Z0-9._-]{3,32}$/.test(username)) return send(res, 400, { error: 'Usuário: 3 a 32 caracteres (letras, números, ponto, hífen).' });
        if (!name) return send(res, 400, { error: 'Informe o nome.' });
        if (String(b.password || '').length < 6) return send(res, 400, { error: 'A senha precisa ter pelo menos 6 caracteres.' });
        if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(username)) return send(res, 400, { error: 'Esse usuário já existe.' });
        db.prepare('INSERT INTO users(username, name, password_hash, is_admin, modules, sector_id) VALUES(?, ?, ?, ?, ?, ?)')
            .run(username, name, hashPassword(String(b.password)), b.isAdmin ? 1 : 0, JSON.stringify(sanitizeModules(b.modules)), validSectorId(b.sectorId));
        return send(res, 200, { users: listUsers() });
    }

    const userMatch = p.match(/^\/api\/admin\/users\/(\d+)$/);
    if (userMatch && m === 'PUT') {
        const id = Number(userMatch[1]);
        const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
        if (!row) return send(res, 404, { error: 'Usuário não encontrado.' });
        const b = await readJson(req);
        if (b.password && String(b.password).length < 6) return send(res, 400, { error: 'A senha precisa ter pelo menos 6 caracteres.' });
        const isAdmin = b.isAdmin !== undefined ? !!b.isAdmin : !!row.is_admin;
        const active = b.active !== undefined ? !!b.active : !!row.active;
        if ((!isAdmin || !active) && row.is_admin && adminCount(id) === 0) {
            return send(res, 400, { error: 'É preciso manter pelo menos um administrador ativo.' });
        }
        const name = b.name !== undefined ? String(b.name).trim() || row.name : row.name;
        const modules = b.modules !== undefined ? JSON.stringify(sanitizeModules(b.modules)) : row.modules;
        const sectorId = b.sectorId !== undefined ? validSectorId(b.sectorId) : row.sector_id;
        db.prepare('UPDATE users SET name = ?, is_admin = ?, active = ?, modules = ?, sector_id = ? WHERE id = ?')
            .run(name, isAdmin ? 1 : 0, active ? 1 : 0, modules, sectorId, id);
        if (b.password) {
            db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(String(b.password)), id);
            db.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?').run(id, parseCookies(req).tt_session || '');
        }
        if (!active) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
        return send(res, 200, { users: listUsers() });
    }

    if (userMatch && m === 'DELETE') {
        const id = Number(userMatch[1]);
        if (id === user.id) return send(res, 400, { error: 'Você não pode excluir o próprio usuário.' });
        const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
        if (!row) return send(res, 404, { error: 'Usuário não encontrado.' });
        if (row.is_admin && adminCount(id) === 0) return send(res, 400, { error: 'É preciso manter pelo menos um administrador ativo.' });
        db.prepare('DELETE FROM users WHERE id = ?').run(id);
        return send(res, 200, { users: listUsers() });
    }

    return send(res, 404, { error: 'Rota não encontrada.' });
}


// ---------------------------------------------------------------------------
// Sistema: versão (git) e reinício pelo site
// ---------------------------------------------------------------------------
// O INICIAR.bat roda o servidor dentro de deploy/servidor.bat, que define
// TT_SUPERVISOR=1 e reabre o servidor quando ele sai. Código 75 = reinício
// pedido pelo site (a atualização já foi baixada aqui antes de sair).
const SUPERVISED = process.env.TT_SUPERVISOR === '1';
const RESTART_EXIT_CODE = 75;
const STARTED_AT = Date.now();
let restarting = false;

function git(args, timeout = 20000) {
    return new Promise(resolve => {
        execFile(process.env.GIT || 'git', args, {
            cwd: __dirname, timeout, windowsHide: true,
            env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }
        }, (err, stdout, stderr) => resolve({ ok: !err, out: String(stdout || '').trim(), err: String(stderr || (err && err.message) || '').trim() }));
    });
}

const SEP = '\x1f';
function parseCommits(out) {
    return out ? out.split('\n').map(line => { const [hash, date, ...rest] = line.split(SEP); return { hash, date, subject: rest.join(' ') }; }) : [];
}

async function systemInfo(checkUpdates) {
    const info = { supervised: SUPERVISED, startedAt: STARTED_AT, node: process.version, version: null, pending: null, warning: null };
    const head = await git(['log', '-1', `--format=%h${SEP}%cI${SEP}%s`]);
    if (!head.ok || !head.out) {
        info.warning = 'Esta pasta não está ligada ao GitHub (sem git): não dá para atualizar por aqui.';
        return info;
    }
    info.version = parseCommits(head.out)[0];
    if (checkUpdates) {
        const fetch = await git(['fetch', '-q'], 30000);
        if (!fetch.ok) info.warning = 'Não foi possível verificar atualizações agora (sem internet?).';
        else {
            const log = await git(['log', 'HEAD..@{u}', `--format=%h${SEP}%cI${SEP}%s`]);
            info.pending = log.ok ? parseCommits(log.out) : null;
        }
    }
    return info;
}

async function pullUpdate() {
    const before = await git(['rev-parse', 'HEAD']);
    if (!before.ok) return { ok: false, changed: false, error: 'Sem git nesta pasta; reiniciando com a versão atual.' };
    const pull = await git(['pull', '--ff-only', '-q'], 90000);
    const after = await git(['rev-parse', 'HEAD']);
    return {
        ok: pull.ok,
        changed: after.ok && after.out !== before.out,
        error: pull.ok ? null : 'Não foi possível baixar a atualização (sem internet?); reiniciando com a versão atual.'
    };
}

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const p = decodeURIComponent(url.pathname);
    try {
        const user = userFromRequest(req);

        if (p.startsWith('/api/')) return await handleApi(req, res, url, user);

        if (p === '/login' || p === '/login.html') {
            if (user) return redirect(res, '/');
            return serveFile(res, path.join(PUBLIC_DIR, 'login.html'), { 'Cache-Control': 'no-store' });
        }

        if (p.startsWith('/uploads/')) {
            if (!user) return send(res, 401, 'Não autorizado');
            const name = path.basename(p);
            return serveFile(res, path.join(UPLOAD_DIR, name), { 'Cache-Control': 'private, max-age=31536000, immutable' });
        }

        if (p === '/' || p === '/index.html') {
            if (!user) return redirect(res, '/login');
            return serveFile(res, path.join(PUBLIC_DIR, 'index.html'), { 'Cache-Control': 'no-store' });
        }

        // Demais arquivos estáticos de /public (scripts do app). Bloqueia path traversal.
        const filePath = path.join(PUBLIC_DIR, path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
        if (!filePath.startsWith(PUBLIC_DIR + path.sep)) return send(res, 404, 'Não encontrado');
        return serveFile(res, filePath, { 'Cache-Control': 'no-cache' });
    } catch (err) {
        const status = err.status || 500;
        if (status === 500) console.error(err);
        if (!res.headersSent) send(res, status, { error: status === 500 ? 'Erro interno do servidor.' : err.message });
    }
});

// ---------------------------------------------------------------------------
// Linha de comando: node server.js create-admin <usuario> <senha> [Nome]
// ---------------------------------------------------------------------------
if (process.argv[2] === 'create-admin') {
    const [, , , username, password, ...nameParts] = process.argv;
    if (!username || !password || password.length < 6) {
        console.log('Uso: node server.js create-admin <usuario> <senha (mín. 6)> [Nome Completo]');
        process.exit(1);
    }
    const name = nameParts.join(' ') || username;
    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (existing) {
        db.prepare('UPDATE users SET password_hash = ?, is_admin = 1, active = 1 WHERE id = ?').run(hashPassword(password), existing.id);
        console.log(`Usuário "${username}" atualizado como administrador.`);
    } else {
        db.prepare('INSERT INTO users(username, name, password_hash, is_admin, modules) VALUES(?, ?, ?, 1, ?)')
            .run(username, name, hashPassword(password), JSON.stringify(MODULES));
        console.log(`Administrador "${username}" criado.`);
    }
    process.exit(0);
}

if (process.argv[2] === 'backup') {
    const dir = path.resolve(process.argv[3] || path.join(DATA_DIR, 'backups'));
    fs.mkdirSync(dir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
    const dest = path.join(dir, `totaltransfer-${stamp}.db`);
    db.exec(`VACUUM INTO '${dest.replace(/'/g, "''")}'`);
    console.log(`Banco salvo em ${dest}`);

    // Imagens/arquivos das artes: copia só os que ainda não estão no backup.
    const upDest = path.join(dir, 'uploads');
    fs.mkdirSync(upDest, { recursive: true });
    let copied = 0;
    for (const f of fs.readdirSync(UPLOAD_DIR)) {
        const target = path.join(upDest, f);
        if (!fs.existsSync(target)) { fs.copyFileSync(path.join(UPLOAD_DIR, f), target); copied++; }
    }
    console.log(`${copied} arquivo(s) novo(s) copiado(s) para ${upDest}`);

    // Mantém só os 30 backups de banco mais recentes.
    const old = fs.readdirSync(dir).filter(f => /^totaltransfer-.*\.db$/.test(f)).sort().slice(0, -30);
    old.forEach(f => fs.unlinkSync(path.join(dir, f)));
    if (old.length) console.log(`${old.length} backup(s) antigo(s) removido(s)`);
    process.exit(0);
}

// ---------------------------------------------------------------------------
// node server.js setup — cria o primeiro administrador de forma interativa
// (usado pelo INICIAR.bat). Não faz nada se já houver usuários.
// ---------------------------------------------------------------------------
async function runSetup() {
    if (db.prepare('SELECT COUNT(*) n FROM users').get().n > 0) return;
    const readline = require('node:readline/promises');
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    console.log('\n=== Primeiro acesso: crie o usuário ADMINISTRADOR ===\n');
    let username = '';
    while (!/^[a-zA-Z0-9._-]{3,32}$/.test(username)) {
        username = (await rl.question('Login do admin (ex.: admin): ')).trim();
        if (!/^[a-zA-Z0-9._-]{3,32}$/.test(username)) console.log('  Use 3 a 32 letras/números, sem espaços.');
    }
    const name = (await rl.question('Nome para exibir (ex.: Saul): ')).trim() || username;
    let password = '';
    while (password.length < 6) {
        password = await rl.question('Senha (mín. 6 caracteres): ');
        if (password.length < 6) console.log('  Senha curta demais.');
    }
    rl.close();
    db.prepare('INSERT INTO users(username, name, password_hash, is_admin, modules) VALUES(?, ?, ?, 1, ?)')
        .run(username, name, hashPassword(password), JSON.stringify(MODULES));
    console.log(`\nAdministrador "${username}" criado! Use esse login para entrar.\n`);
}

if (process.argv[2] === 'setup') {
    runSetup().then(() => process.exit(0));
} else {
    startServer();
}

function startServer() {
if (db.prepare('SELECT COUNT(*) n FROM users').get().n === 0) {
    console.log('\n⚠  Nenhum usuário cadastrado. Crie o primeiro administrador com:');
    console.log('   node server.js create-admin <usuario> <senha> [Nome]\n');
}

// Limpa sessões expiradas a cada hora.
setInterval(() => db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now()), 3600 * 1000).unref();

server.on('error', err => {
    if (err.code === 'EADDRINUSE') {
        console.error(`\n✖ A porta ${PORT} já está em uso por outro programa. Troque PORT no arquivo .env.\n`);
        process.exit(1);
    }
    throw err;
});

server.listen(PORT, HOST, () => {
    console.log(`Total Transfer BOL rodando em http://localhost:${PORT}`);
    console.log(`Dados em ${DATA_DIR}`);
});
}
