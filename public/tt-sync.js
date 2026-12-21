// Total Transfer BOL — camada de sincronização com o servidor.
// Substitui o localStorage: envia apenas os registros alterados e busca
// periodicamente as alterações feitas pelos outros usuários.
(function () {
    'use strict';

    // propriedade do appState -> coleção no servidor
    const COLLECTIONS = {
        clients: { prop: 'clients', key: 'id' },
        products: { prop: 'products', key: 'id' },
        orders: { prop: 'orders', key: 'id' },
        tasks: { prop: 'tasks', key: 'id' },
        romaneios: { prop: 'romaneioArchive', key: 'archiveCode' },
        wa_templates: { prop: 'waTemplates', key: 'id' },
        wa_history: { prop: 'waLogs', key: 'id' },
        cashflow: { prop: 'cashflow', key: 'id' }
    };

    const POLL_VISIBLE_MS = 4000;
    const POLL_HIDDEN_MS = 30000;
    const INLINE_DATA_URL_LIMIT = 2048; // data: URLs maiores que isso viram arquivos no servidor

    let appState = null;
    let lastSeq = 0;
    let epoch = null;
    let onRemoteChange = () => {};
    const snapshot = {};      // coleção -> Map(id -> { json, sort })
    const dirty = new Set();  // coleções com alterações locais pendentes
    const inFlight = new Set();
    let flushTimer = null;
    let retryDelay = 2000;
    let status = 'ok';
    let pollTimer = null;
    let pendingRender = false;

    // -----------------------------------------------------------------------
    // HTTP
    // -----------------------------------------------------------------------
    // Versão das telas: se o servidor foi atualizado com esta página aberta,
    // mostra uma faixa para recarregar (não recarrega sozinho para não perder
    // o que estiver sendo digitado).
    let pageVersion = null;
    function checkVersion(v) {
        if (!v) return;
        if (!pageVersion) { pageVersion = v; return; }
        if (v === pageVersion || document.getElementById('tt-update-bar')) return;
        const bar = document.createElement('div');
        bar.id = 'tt-update-bar';
        bar.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:70;display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:14px;background:#0f2a1c;border:1px solid #10b981;color:#d1fae5;font:600 13px system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5);max-width:calc(100vw - 24px)';
        bar.innerHTML = '<span>O sistema foi atualizado.</span><button type="button" style="padding:6px 12px;border-radius:10px;background:#10b981;color:#04130b;font-weight:800;border:0;cursor:pointer">Recarregar</button>';
        bar.querySelector('button').onclick = () => location.reload();
        document.body.appendChild(bar);
    }

    async function api(path, options = {}) {
        const res = await fetch(path, {
            method: options.method || 'GET',
            credentials: 'same-origin',
            headers: {
                'X-Requested-With': 'TTSync',
                ...(options.body && !(options.body instanceof Blob) ? { 'Content-Type': 'application/json' } : {}),
                ...(options.headers || {})
            },
            body: options.body instanceof Blob ? options.body : options.body ? JSON.stringify(options.body) : undefined
        });
        checkVersion(res.headers.get('X-TT-Version'));
        if (res.status === 401) {
            window.location.href = '/login';
            throw new Error('Sessão expirada');
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw Object.assign(new Error(data.error || `Erro ${res.status}`), { status: res.status });
        return data;
    }

    // -----------------------------------------------------------------------
    // Status visual
    // -----------------------------------------------------------------------
    function setStatus(s) {
        status = s;
        const el = document.getElementById('tt-sync-status');
        if (!el) return;
        const map = {
            ok: ['bg-emerald-400', 'Sincronizado'],
            saving: ['bg-amber-400 animate-pulse', 'Salvando…'],
            offline: ['bg-rose-500 animate-pulse', 'Sem conexão — alterações pendentes']
        };
        const [dot, text] = map[s] || map.ok;
        el.innerHTML = `<span class="w-2 h-2 rounded-full ${dot} shrink-0"></span><span>${text}</span>`;
    }

    // -----------------------------------------------------------------------
    // Snapshot / diff
    // -----------------------------------------------------------------------
    function list(collection) {
        const arr = appState[COLLECTIONS[collection].prop];
        return Array.isArray(arr) ? arr : [];
    }

    function keyOf(collection, rec) {
        const k = rec && rec[COLLECTIONS[collection].key];
        return k === undefined || k === null || k === '' ? null : String(k);
    }

    // Calcula a ordem (maior = mais acima na lista) para registros novos.
    function computeSorts(collection) {
        const snap = snapshot[collection];
        const arr = list(collection);
        const sorts = new Array(arr.length);
        for (let i = 0; i < arr.length; i++) {
            const k = keyOf(collection, arr[i]);
            const known = k !== null && snap.get(k);
            if (known) { sorts[i] = known.sort; continue; }
            const prev = i > 0 ? sorts[i - 1] : null;
            let next = null;
            for (let j = i + 1; j < arr.length; j++) {
                const kj = keyOf(collection, arr[j]);
                const sj = kj !== null && snap.get(kj);
                if (sj) { next = sj.sort; break; }
            }
            // Novo no topo: usa a hora atual, que é crescente para todos os usuários.
            if (prev === null) sorts[i] = Math.max(Date.now(), next !== null ? next + 1 : 0);
            else if (next !== null) sorts[i] = (prev + next) / 2;
            else sorts[i] = prev - 1;
        }
        return sorts;
    }

    function diff(collection) {
        const snap = snapshot[collection];
        const arr = list(collection);
        const sorts = computeSorts(collection);
        const upserts = [];
        const seen = new Set();
        arr.forEach((rec, i) => {
            const k = keyOf(collection, rec);
            if (k === null || seen.has(k)) return;
            seen.add(k);
            const json = JSON.stringify(rec);
            const prev = snap.get(k);
            if (!prev || prev.json !== json) upserts.push({ key: k, rec, sort: sorts[i] });
        });
        const deletes = [];
        for (const k of snap.keys()) if (!seen.has(k)) deletes.push(k);
        return { upserts, deletes };
    }

    // -----------------------------------------------------------------------
    // Upload de imagens/arquivos embutidos em base64
    // -----------------------------------------------------------------------
    async function dataUrlToFileUrl(dataUrl) {
        const blob = await (await fetch(dataUrl)).blob();
        const res = await api('/api/uploads', {
            method: 'POST',
            body: blob,
            headers: { 'Content-Type': blob.type || 'application/octet-stream' }
        });
        return res.url;
    }

    async function extractUploads(obj) {
        if (!obj || typeof obj !== 'object') return;
        for (const k of Object.keys(obj)) {
            const v = obj[k];
            if (typeof v === 'string' && v.startsWith('data:') && v.length > INLINE_DATA_URL_LIMIT) {
                obj[k] = await dataUrlToFileUrl(v);
            } else if (v && typeof v === 'object') {
                await extractUploads(v);
            }
        }
    }

    // -----------------------------------------------------------------------
    // Envio
    // -----------------------------------------------------------------------
    function save(collection) {
        if (!COLLECTIONS[collection] || !appState) return;
        dirty.add(collection);
        clearTimeout(flushTimer);
        flushTimer = setTimeout(flushAll, 50);
    }

    async function flushAll() {
        const pending = [...dirty];
        await Promise.all(pending.map(flush));
    }

    async function flush(collection) {
        if (inFlight.has(collection)) return; // será reenviado ao terminar
        dirty.delete(collection);
        inFlight.add(collection);
        setStatus('saving');
        try {
            const { upserts, deletes } = diff(collection);
            if (upserts.length || deletes.length) {
                for (const u of upserts) await extractUploads(u.rec);
                const payload = upserts.map(u => ({ data: JSON.parse(JSON.stringify(u.rec)), sort: u.sort }));
                await api('/api/sync', { method: 'POST', body: { collection, upserts: payload, deletes } });
                const snap = snapshot[collection];
                payload.forEach((p, i) => snap.set(upserts[i].key, { json: JSON.stringify(p.data), sort: p.sort }));
                deletes.forEach(k => snap.delete(k));
            }
            retryDelay = 2000;
        } catch (err) {
            console.error('Falha ao sincronizar', collection, err);
            dirty.add(collection);
            setStatus('offline');
            inFlight.delete(collection);
            setTimeout(flushAll, retryDelay);
            retryDelay = Math.min(retryDelay * 2, 30000);
            return;
        }
        inFlight.delete(collection);
        if (dirty.has(collection)) return flush(collection);
        if (dirty.size === 0 && inFlight.size === 0) setStatus('ok');
    }

    function hasPending() {
        return dirty.size > 0 || inFlight.size > 0;
    }

    // -----------------------------------------------------------------------
    // Recebimento das alterações dos outros usuários
    // -----------------------------------------------------------------------
    function applyChange(ch) {
        const cfg = COLLECTIONS[ch.collection];
        if (!cfg) return false;
        const snap = snapshot[ch.collection];
        const arr = list(ch.collection);
        const idx = arr.findIndex(r => keyOf(ch.collection, r) === ch.id);
        const prev = snap.get(ch.id);

        // Se há alteração local ainda não enviada neste registro, a local prevalece.
        if (idx >= 0 && prev && JSON.stringify(arr[idx]) !== prev.json) return false;

        if (ch.deleted) {
            snap.delete(ch.id);
            if (idx >= 0) { arr.splice(idx, 1); return true; }
            return false;
        }

        const json = JSON.stringify(ch.data);
        snap.set(ch.id, { json, sort: ch.sort });
        if (idx >= 0) {
            if (JSON.stringify(arr[idx]) === json) return false;
            arr[idx] = ch.data;
            return true;
        }
        // Novo registro: insere na posição pela ordem (sort decrescente).
        let pos = arr.length;
        for (let i = 0; i < arr.length; i++) {
            const s = snap.get(keyOf(ch.collection, arr[i]));
            if (s && s.sort < ch.sort) { pos = i; break; }
        }
        arr.splice(pos, 0, ch.data);
        return true;
    }

    function isSafeToRender() {
        if (document.querySelector('[id$="-modal"].flex')) return false;
        const a = document.activeElement;
        if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable)) return false;
        return true;
    }

    async function poll() {
        try {
            const res = await api(`/api/changes?since=${lastSeq}`);
            if (epoch !== null && res.epoch !== epoch) {
                // Um administrador restaurou backup/reset: recarrega tudo do zero.
                window.location.reload();
                return;
            }
            let changed = false;
            for (const ch of res.changes) {
                if (applyChange(ch)) changed = true;
            }
            lastSeq = Math.max(lastSeq, res.seq);
            if (changed) pendingRender = true;
            if (!hasPending()) setStatus('ok');
        } catch (err) {
            if (status !== 'offline') setStatus('offline');
        }
        if (pendingRender && isSafeToRender()) {
            pendingRender = false;
            try { onRemoteChange(); } catch (e) { console.error(e); }
        }
        schedulePoll();
    }

    function schedulePoll() {
        clearTimeout(pollTimer);
        pollTimer = setTimeout(poll, document.hidden ? POLL_HIDDEN_MS : POLL_VISIBLE_MS);
    }

    // -----------------------------------------------------------------------
    // Numeração sequencial (BOL, TSK, CLI, PROD, ARQ-AAAA)
    // -----------------------------------------------------------------------
    function localMax(prefix, start) {
        let max = start - 1;
        for (const c of Object.keys(COLLECTIONS)) {
            for (const rec of list(c)) {
                const k = keyOf(c, rec);
                if (k && k.startsWith(prefix + '-')) {
                    const n = parseInt(k.slice(prefix.length + 1), 10);
                    if (Number.isFinite(n) && n > max) max = n;
                }
            }
        }
        return max;
    }

    function format(prefix, n, pad) {
        return `${prefix}-${String(n).padStart(pad, '0')}`;
    }

    // Provável próximo código — só para pré-visualização, não reserva nada.
    function peekId(prefix, start = 1, pad = 0) {
        return format(prefix, localMax(prefix, start) + 1, pad);
    }

    // Reserva o código no servidor no momento de salvar: dois usuários nunca
    // recebem o mesmo número e não sobram buracos na numeração.
    async function reserveId(prefix, start = 1, pad = 0) {
        try {
            const r = await api('/api/sequence', { method: 'POST', body: { prefix, start } });
            return format(prefix, r.number, pad);
        } catch (err) {
            if (typeof window.showToast === 'function') {
                window.showToast('Sem conexão com o servidor — não foi possível salvar. Tente novamente.', 'warning');
            }
            throw err;
        }
    }

    // Envolve funções de salvar: evita clique duplo enquanto aguarda o servidor.
    function lockSaves(names) {
        names.forEach(name => {
            const fn = window[name];
            if (typeof fn !== 'function') return;
            let busy = false;
            window[name] = async function (...args) {
                if (args[0] && typeof args[0].preventDefault === 'function') args[0].preventDefault();
                if (busy) return;
                busy = true;
                try { return await fn.apply(this, args); }
                catch (err) { console.error(name, err); }
                finally { busy = false; }
            };
        });
    }

    // -----------------------------------------------------------------------
    // Inicialização
    // -----------------------------------------------------------------------
    async function start(options) {
        appState = options.appState;
        onRemoteChange = options.onRemoteChange || onRemoteChange;

        const me = await api('/api/me');
        TTSync.user = me.user;

        let boot = await api('/api/bootstrap');
        if (!boot.seeded && options.defaults) {
            await api('/api/seed', { method: 'POST', body: options.defaults });
            boot = await api('/api/bootstrap');
        }

        lastSeq = boot.seq;
        epoch = boot.epoch;
        for (const [collection, cfg] of Object.entries(COLLECTIONS)) {
            const items = boot.data[collection] || [];
            snapshot[collection] = new Map();
            appState[cfg.prop] = items.map(it => it.data);
            for (const it of items) {
                const k = keyOf(collection, it.data);
                if (k !== null) snapshot[collection].set(k, { json: JSON.stringify(it.data), sort: it.sort });
            }
        }

        window.addEventListener('beforeunload', e => {
            if (hasPending()) { e.preventDefault(); e.returnValue = ''; }
        });
        document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
        setStatus('ok');
        schedulePoll();
        return me.user;
    }

    async function logout() {
        if (hasPending()) await flushAll();
        await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' });
        window.location.href = '/login';
    }

    window.TTSync = { start, save, peekId, reserveId, lockSaves, api, logout, hasPending, setStatus, user: null };
})();
