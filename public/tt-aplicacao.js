// =========================================================================
// SETORES DO PEDIDO + ENTRADA DE APLICAÇÃO
// A ordem pode passar por vários setores (checkbox). Quando o setor de
// Aplicação está marcado aparece a "Entrada de Aplicação": foto da peça,
// status, quantidade, valor, cor, tamanho e a posição marcada no desenho
// da peça. O valor da aplicação soma no total do pedido.
// Fica em appState.calc.application (Nova Ordem) e em order.application.
// Usa funções do index.html: escAttr, shrinkPhoto, openImageViewer,
// openOrderManageModal, renderCurrentView, saveOrdersToStorage, showToast.
// =========================================================================
const APP_SECTOR = 'Aplicação & Injeção Silicone';
const APP_STATUSES = ['Aguardando', 'Em Aplicação', 'Concluído'];
const APP_COLORS = ['Preto', 'Branco', 'Vermelho', 'Azul Marinho', 'Mescla', 'Bege', 'Rosa', 'Verde', 'Amarelo', 'Dourado', 'Prata', 'Neon'];
const APP_SIZES = ['P', 'M', 'G', 'GG', 'XG', 'Infantil', 'Único', '5×5 cm', '8×8 cm', '10×12 cm', '20×28 cm'];
const APP_MEASURES = ['A 3 dedos da gola', 'A 7 cm da gola', 'A 20 cm do ombro', 'Alinhado com a cava', 'Centralizado', 'A 5 cm da barra'];

const APP_GARMENTS = {
    camiseta: {
        name: 'Camiseta (Frente / Costas)',
        icon: 'shirt',
        viewBox: '0 0 460 230',
        art: `
          <g transform="translate(10, 10)">
            <text x="100" y="10" text-anchor="middle" font-size="11" font-weight="800" fill="#475569">FRENTE</text>
            <path d="M72 24 C85 38, 115 38, 128 24 L158 32 L192 66 L168 92 L152 76 L152 204 L48 204 L48 76 L32 92 L8 66 L42 32 Z" fill="#f8fafc" stroke="#334155" stroke-width="2.2" stroke-linejoin="round"/>
            <path d="M72 24 C85 34, 115 34, 128 24" fill="none" stroke="#64748b" stroke-width="1.5"/>
          </g>
          <g transform="translate(240, 10)">
            <text x="100" y="10" text-anchor="middle" font-size="11" font-weight="800" fill="#475569">COSTAS</text>
            <path d="M74 24 C88 30, 112 30, 126 24 L158 32 L192 66 L168 92 L152 76 L152 204 L48 204 L48 76 L32 92 L8 66 L42 32 Z" fill="#f8fafc" stroke="#334155" stroke-width="2.2" stroke-linejoin="round"/>
          </g>`,
        zones: [
            { id: 'cam_peito_dir', label: 'Peito Direito (Frente)', short: 'Peito Dir.', x: 64, y: 66, w: 38, h: 28 },
            { id: 'cam_peito_esq', label: 'Peito Esquerdo (Frente)', short: 'Peito Esq.', x: 118, y: 66, w: 38, h: 28 },
            { id: 'cam_centro_frente', label: 'Centro Peito (Frente)', short: 'Centro Peito', x: 70, y: 100, w: 80, h: 52 },
            { id: 'cam_barra_frente', label: 'Barra Frente', short: 'Barra Frente', x: 68, y: 168, w: 84, h: 28 },
            { id: 'cam_costas_sup', label: 'Costas Superior / Gola', short: 'Gola / Nuca', x: 312, y: 46, w: 56, h: 22 },
            { id: 'cam_costas_centro', label: 'Costas Centro', short: 'Costas Centro', x: 300, y: 78, w: 80, h: 74 },
            { id: 'cam_costas_barra', label: 'Costas Barra', short: 'Barra Costas', x: 298, y: 168, w: 84, h: 28 }
        ]
    },
    calca: {
        name: 'Calça / Bermuda (Frente / Costas)',
        icon: 'scissors',
        viewBox: '0 0 460 230',
        art: `
          <g transform="translate(10, 10)">
            <text x="100" y="10" text-anchor="middle" font-size="11" font-weight="800" fill="#475569">FRENTE</text>
            <path d="M52 24 L148 24 L158 202 L114 202 L100 84 L86 202 L42 202 Z" fill="#f8fafc" stroke="#334155" stroke-width="2.2" stroke-linejoin="round"/>
            <line x1="52" y1="36" x2="148" y2="36" stroke="#64748b" stroke-width="1.5"/>
          </g>
          <g transform="translate(240, 10)">
            <text x="100" y="10" text-anchor="middle" font-size="11" font-weight="800" fill="#475569">COSTAS</text>
            <path d="M52 24 L148 24 L158 202 L114 202 L100 84 L86 202 L42 202 Z" fill="#f8fafc" stroke="#334155" stroke-width="2.2" stroke-linejoin="round"/>
            <line x1="52" y1="36" x2="148" y2="36" stroke="#64748b" stroke-width="1.5"/>
          </g>`,
        zones: [
            { id: 'cal_perna_dir_sup', label: 'Perna Direita Superior (Frente)', short: 'Perna Dir.', x: 62, y: 66, w: 38, h: 48 },
            { id: 'cal_perna_esq_sup', label: 'Perna Esquerda Superior (Frente)', short: 'Perna Esq.', x: 118, y: 66, w: 38, h: 48 },
            { id: 'cal_perna_dir_inf', label: 'Barra Perna Direita (Frente)', short: 'Barra Dir.', x: 56, y: 146, w: 38, h: 44 },
            { id: 'cal_perna_esq_inf', label: 'Barra Perna Esquerda (Frente)', short: 'Barra Esq.', x: 124, y: 146, w: 38, h: 44 },
            { id: 'cal_bolso_esq', label: 'Bolso Esquerdo (Costas)', short: 'Bolso Esq.', x: 294, y: 58, w: 36, h: 32 },
            { id: 'cal_bolso_dir', label: 'Bolso Direito (Costas)', short: 'Bolso Dir.', x: 348, y: 58, w: 36, h: 32 },
            { id: 'cal_costas_barra_dir', label: 'Perna Traseira Direita', short: 'Trás Dir.', x: 350, y: 136, w: 38, h: 46 }
        ]
    },
    bone: {
        name: 'Boné / Manga',
        icon: 'hard-hat',
        viewBox: '0 0 460 230',
        art: `
          <g transform="translate(10, 10)">
            <text x="105" y="10" text-anchor="middle" font-size="11" font-weight="800" fill="#475569">BONÉ (FRENTE / LATERAL)</text>
            <path d="M40 120 C40 50, 170 50, 170 120 Z" fill="#f8fafc" stroke="#334155" stroke-width="2.2" stroke-linejoin="round"/>
            <path d="M32 120 Q105 152 178 120 Q105 132 32 120 Z" fill="#e2e8f0" stroke="#334155" stroke-width="2.2" stroke-linejoin="round"/>
          </g>
          <g transform="translate(240, 10)">
            <text x="100" y="10" text-anchor="middle" font-size="11" font-weight="800" fill="#475569">MANGAS</text>
            <path d="M18 52 L88 38 L94 148 L24 148 Z" fill="#f8fafc" stroke="#334155" stroke-width="2.2" stroke-linejoin="round"/>
            <text x="56" y="168" text-anchor="middle" font-size="9" font-weight="700" fill="#64748b">MANGA ESQ.</text>
            <path d="M112 38 L182 52 L176 148 L106 148 Z" fill="#f8fafc" stroke="#334155" stroke-width="2.2" stroke-linejoin="round"/>
            <text x="144" y="168" text-anchor="middle" font-size="9" font-weight="700" fill="#64748b">MANGA DIR.</text>
          </g>`,
        zones: [
            { id: 'bon_frente', label: 'Frente Boné', short: 'Frente Boné', x: 75, y: 74, w: 80, h: 42 },
            { id: 'bon_lateral', label: 'Lateral Boné', short: 'Lateral', x: 146, y: 84, w: 30, h: 32 },
            { id: 'man_esquerda', label: 'Manga Esquerda', short: 'Manga Esq.', x: 268, y: 76, w: 56, h: 52 },
            { id: 'man_direita', label: 'Manga Direita', short: 'Manga Dir.', x: 356, y: 76, w: 56, h: 52 }
        ]
    }
};

function newApplication() {
    return {
        enabled: true, status: 'Aguardando', photo: '',
        quantity: '', unitPrice: '', total: '',
        color: '', size: '',
        garment: 'camiseta', zoneId: '', pin: null,
        position: '', measureRef: '', notes: ''
    };
}

// Pedidos antigos guardavam "entrada de peças + orientações + tamanhos".
// Converte uma vez para o formato novo sem perder nada.
function normalizeApplication(app) {
    if (!app || app.garment) return app;
    const sizes = [];
    const positions = (app.placements || []).map(p => {
        (p.sizes || []).forEach(z => {
            const dims = z.w || z.h ? `${z.w || '?'}x${z.h || '?'}cm` : '';
            const t = [z.label, dims].filter(Boolean).join(' ');
            if (t) sizes.push(t);
        });
        return p.position;
    }).filter(Boolean);
    const images = app.images || [];
    return Object.assign(app, {
        ...newApplication(),
        enabled: app.enabled !== false,
        quantity: app.piecesIn || '',
        size: sizes.join(', '),
        position: positions.join(' | '),
        notes: app.notes || '',
        photo: images[0] || '',
        extraImages: images.slice(1)
    });
}

function appMoney(v) {
    const n = parseFloat(String(v ?? '').replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
}

function applicationTotal(app) {
    if (!app) return 0;
    if (String(app.total ?? '').trim() !== '') return appMoney(app.total);
    return Number((appMoney(app.quantity) * appMoney(app.unitPrice)).toFixed(2));
}

// ---------- Setores ----------
function productHasApplication(productId) {
    const prod = productId && appState.products.find(p => p.id === productId);
    return !!(prod && prod.hasApplication);
}

function orderSectors(order) {
    if (!order) return [];
    if (Array.isArray(order.sectors) && order.sectors.length) return order.sectors;
    return [order.sector].filter(Boolean);
}

function orderHasApplication(order) {
    if (!order) return false;
    if (Array.isArray(order.sectors)) return order.sectors.includes(APP_SECTOR);
    return !!((order.application && order.application.enabled) || productHasApplication(order.productId));
}

function calcSectors() {
    const c = appState.calc;
    if (!Array.isArray(c.sectors) || !c.sectors.length) c.sectors = [c.sector].filter(Boolean);
    return c.sectors;
}

function calcHasApplication() {
    return calcSectors().includes(APP_SECTOR);
}

function shortSectorName(id) {
    const s = SECTORS_CONFIG.find(x => x.id === id);
    return s ? s.shortName : id;
}

// Troca o setor principal (técnica/cliente/produto) mantendo os outros marcados.
function setCalcMainSector(id) {
    const c = appState.calc;
    const rest = calcSectors().filter(s => s !== id && s !== c.sector);
    c.sector = id;
    c.sectors = [id, ...rest];
    c.operator = getDefaultOperatorForSector(id);
}

function addCalcSector(id) {
    const list = calcSectors();
    if (!list.includes(id)) list.push(id);
    if (id === APP_SECTOR) ensureCalcApplication();
}

function ensureCalcApplication() {
    const c = appState.calc;
    if (!c.application) {
        // Começa com a mesma quantidade de peças do pedido (dá para mudar).
        c.application = newApplication();
        c.application.quantity = c.quantity ? String(c.quantity) : '';
    }
    normalizeApplication(c.application);
}

function toggleCalcSector(id, checked) {
    const c = appState.calc;
    let list = calcSectors().filter(s => s !== id);
    if (checked) list.push(id);
    if (!list.length) {
        showToast('O pedido precisa de pelo menos um setor.', 'warning');
        renderCurrentView();
        return;
    }
    c.sectors = list;
    if (c.sector !== list[0]) {
        c.sector = list[0];
        c.operator = getDefaultOperatorForSector(list[0]);
    }
    if (checked && id === APP_SECTOR) ensureCalcApplication();
    renderCurrentView();
}

function renderSectorCheckboxes(selected, onToggle) {
    return `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            ${SECTORS_CONFIG.map(s => {
                const on = selected.includes(s.id);
                return `
                <label class="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border cursor-pointer transition ${on ? 'bg-bol-cyan/10 border-bol-cyan/50' : 'bg-bol-black border-bol-border hover:border-bol-cyan/30'}">
                    <input type="checkbox" ${on ? 'checked' : ''} onchange="${onToggle}('${escAttr(s.id)}', this.checked)"
                        class="w-4 h-4 rounded border-bol-border bg-bol-black text-bol-cyan focus:ring-0 shrink-0">
                    <i data-lucide="${s.icon}" class="w-4 h-4 ${s.accent} shrink-0"></i>
                    <span class="text-xs font-bold ${on ? 'text-white' : 'text-slate-300'} leading-tight">${s.id}</span>
                    ${selected[0] === s.id && selected.length > 1 ? '<span class="ml-auto text-[9px] font-bold uppercase text-bol-cyan">principal</span>' : ''}
                </label>`;
            }).join('')}
        </div>`;
}

function renderCalcSectorsBlock() {
    const list = calcSectors();
    return `
        <div class="bg-bol-surface border border-bol-border rounded-2xl p-4 sm:p-5 space-y-3">
            <div class="flex items-center justify-between gap-2">
                <h3 class="text-sm font-bold text-white flex items-center gap-2">
                    <i data-lucide="factory" class="w-4 h-4 text-bol-cyan"></i>
                    Setores do Pedido
                </h3>
                <span class="text-[10px] text-bol-muted">${list.length} selecionado(s)</span>
            </div>
            ${renderSectorCheckboxes(list, 'toggleCalcSector')}
            ${!list.includes(APP_SECTOR) ? `<p class="text-[11px] text-bol-muted">Marque <strong class="text-bol-cyan">${APP_SECTOR}</strong> para registrar a entrada de aplicação nas peças do cliente.</p>` : ''}
        </div>`;
}

// ---------- Estado da aplicação ----------
function getApplication(scope, create = true) {
    if (scope === 'calc') {
        if (!appState.calc.application && create) appState.calc.application = newApplication();
        return normalizeApplication(appState.calc.application);
    }
    const order = appState.orders.find(o => o.id === scope);
    if (!order) return null;
    if (!order.application && create) order.application = newApplication();
    return normalizeApplication(order.application);
}

function applicationSummary(app) {
    if (!app) return '';
    normalizeApplication(app);
    return [
        app.position,
        app.measureRef,
        app.color,
        app.size,
        app.quantity ? `${app.quantity} pçs` : '',
        app.status && app.status !== 'Aguardando' ? app.status : ''
    ].filter(Boolean).join(' • ');
}

// Total do pedido = impressão + aplicação (se o setor de aplicação estiver marcado).
function recomputeOrderTotal(order) {
    if (order.printValue === undefined) order.printValue = Number(order.totalValue) || 0;
    const app = orderHasApplication(order) ? applicationTotal(order.application) : 0;
    order.applicationValue = app;
    order.totalValue = Number((Number(order.printValue) + app).toFixed(2));
}

let applicationSaveTimer = null;
function persistApplication(scope, now = false) {
    if (scope === 'calc') return;
    const order = appState.orders.find(o => o.id === scope);
    if (order) recomputeOrderTotal(order);
    clearTimeout(applicationSaveTimer);
    const save = () => { saveOrdersToStorage(); renderCurrentView(); };
    if (now) save();
    else applicationSaveTimer = setTimeout(save, 600);
}

function rerenderApplication(scope) {
    if (scope === 'calc') return renderCurrentView();
    openOrderManageModal(scope);
    renderCurrentView();
}

// Digitação: grava o valor. Quantidade/valor unitário recalculam o total na hora.
function appSet(scope, field, el) {
    const app = getApplication(scope);
    if (!app) return;
    let value = el.value;
    if (el.dataset.num) {
        const clean = cleanNumericText(value, el.dataset.num);
        if (clean !== value) {
            const pos = Math.max(0, (el.selectionStart ?? clean.length) - (value.length - clean.length));
            el.value = clean;
            el.setSelectionRange(pos, pos);
        }
        value = clean;
    }
    const order = scope === 'calc' ? null : appState.orders.find(o => o.id === scope);
    if (order && order.printValue === undefined) recomputeOrderTotal(order);
    app[field] = value;

    if (field === 'quantity' || field === 'unitPrice') {
        const t = appMoney(app.quantity) * appMoney(app.unitPrice);
        app.total = t > 0 ? t.toFixed(2) : '';
        const totalEl = document.querySelector(`[data-app-total="${scope}"]`);
        if (totalEl) totalEl.value = app.total;
    }
    if (scope === 'calc' && ['quantity', 'unitPrice', 'total'].includes(field)) {
        // O total da aplicação aparece no valor do pedido: redesenha mantendo o cursor.
        const focus = captureFocusedField(el.value);
        renderCurrentView();
        restoreFocusedField(focus);
        return;
    }
    persistApplication(scope);
}

function appPick(scope, field, value) {
    const app = getApplication(scope);
    if (!app) return;
    if (field === 'measureRef') {
        const cur = String(app.measureRef || '').trim();
        if (!cur) app.measureRef = value;
        else if (!cur.toLowerCase().includes(value.toLowerCase())) app.measureRef = `${cur} | ${value}`;
    } else {
        app[field] = value;
    }
    persistApplication(scope, true);
    rerenderApplication(scope);
}

function appGarment(scope, garment) {
    const app = getApplication(scope);
    if (!app || !APP_GARMENTS[garment]) return;
    app.garment = garment;
    persistApplication(scope, true);
    rerenderApplication(scope);
}

function appZone(event, scope, zoneId) {
    event.stopPropagation();
    const app = getApplication(scope);
    const cfg = APP_GARMENTS[app.garment] || APP_GARMENTS.camiseta;
    const z = cfg.zones.find(x => x.id === zoneId);
    if (!z) return;
    app.zoneId = z.id;
    app.pin = { x: z.x + z.w / 2, y: z.y + z.h / 2 };
    app.position = z.label;
    persistApplication(scope, true);
    rerenderApplication(scope);
}

function appPin(event, scope) {
    const svg = event.currentTarget;
    if (!svg || !svg.getScreenCTM) return;
    const pt = svg.createSVGPoint();
    pt.x = event.clientX;
    pt.y = event.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    const app = getApplication(scope);
    app.pin = { x: Math.round(p.x), y: Math.round(p.y) };
    persistApplication(scope, true);
    rerenderApplication(scope);
}

function appClearPosition(scope) {
    const app = getApplication(scope);
    Object.assign(app, { zoneId: '', pin: null, position: '', measureRef: '' });
    persistApplication(scope, true);
    rerenderApplication(scope);
}

async function appSetPhoto(scope, event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = '';
    if (!file) return;
    const app = getApplication(scope);
    try {
        app.photo = await shrinkPhoto(file, 1200, 0.8);
        persistApplication(scope, true);
        rerenderApplication(scope);
        showToast('Foto da peça anexada!', 'success');
    } catch (err) {
        showToast(err.message, 'warning');
    }
}

function appRemovePhoto(scope) {
    const app = getApplication(scope);
    app.photo = '';
    persistApplication(scope, true);
    rerenderApplication(scope);
}

function appRemoveExtraImage(scope, i) {
    const app = getApplication(scope);
    (app.extraImages || []).splice(i, 1);
    persistApplication(scope, true);
    rerenderApplication(scope);
}

// ---------- Desenho da peça ----------
function applicationSvg(app, scope) {
    const cfg = APP_GARMENTS[app.garment] || APP_GARMENTS.camiseta;
    const S = `'${scope}'`;
    const zones = cfg.zones.map(z => {
        const on = z.id === app.zoneId;
        return `
            <g onclick="appZone(event, ${S}, '${z.id}')" class="tt-app-zone ${on ? 'active' : ''}">
                <rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="6"/>
                <text x="${z.x + z.w / 2}" y="${z.y + z.h / 2}">${z.short}</text>
            </g>`;
    }).join('');
    const pin = app.pin ? `
        <g transform="translate(${app.pin.x}, ${app.pin.y})" style="pointer-events:none">
            <circle r="10" fill="rgba(220,38,38,0.2)"/>
            <circle r="5.5" fill="#dc2626" stroke="#ffffff" stroke-width="2"/>
            <circle r="1.8" fill="#ffffff"/>
        </g>` : '';
    return `
        <svg viewBox="${cfg.viewBox}" onclick="appPin(event, ${S})" class="w-full max-w-[520px] h-auto select-none cursor-crosshair">
            ${cfg.art}
            ${zones}
            ${pin}
        </svg>`;
}

// Miniatura (lista de pedidos / romaneio): peça com a zona e o pino.
function applicationMiniSvg(app, cls = 'w-24 h-12') {
    if (!app) return '';
    normalizeApplication(app);
    const cfg = APP_GARMENTS[app.garment] || APP_GARMENTS.camiseta;
    const z = cfg.zones.find(x => x.id === app.zoneId);
    return `
        <svg viewBox="${cfg.viewBox}" class="${cls} bg-slate-50 border border-slate-300 rounded-lg shrink-0">
            ${cfg.art}
            ${z ? `<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="6" fill="rgba(249,115,22,0.5)" stroke="#ea580c" stroke-width="4"/>` : ''}
            ${app.pin ? `<circle cx="${app.pin.x}" cy="${app.pin.y}" r="11" fill="#dc2626" stroke="#ffffff" stroke-width="3"/>` : ''}
        </svg>`;
}

// ---------- Formulário ----------
function renderApplicationEditor(scope, app) {
    normalizeApplication(app);
    const S = `'${scope}'`;
    const inputCls = 'w-full bg-bol-black border border-bol-border rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-bol-cyan';
    const labelCls = 'block text-[11px] font-bold text-bol-muted uppercase tracking-wide mb-1';
    const chip = 'px-2.5 py-1 rounded-full text-[11px] font-medium border transition active:scale-95';
    const chips = (field, list, current) => list.map(v => `
        <button type="button" onclick="appPick(${S}, '${field}', '${escAttr(v)}')"
            class="${chip} ${current === v ? 'bg-bol-cyan/20 border-bol-cyan/60 text-white' : 'bg-bol-card border-bol-border text-slate-300 hover:border-bol-cyan/40'}">${v}</button>`).join('');
    const extra = (app.extraImages || []).map((src, k) => `
        <div class="relative w-16 h-16 shrink-0">
            <img src="${escAttr(src)}" onclick="openImageViewer(this.src)" alt="Imagem ${k + 2}" class="w-16 h-16 object-cover rounded-lg border border-bol-border cursor-zoom-in">
            <button type="button" onclick="appRemoveExtraImage(${S}, ${k})" title="Remover imagem" class="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white text-xs font-bold flex items-center justify-center shadow">×</button>
        </div>`).join('');

    return `
        <div class="space-y-5">
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <!-- Foto da peça -->
                <div class="lg:col-span-4 space-y-2.5">
                    <label class="${labelCls}">Foto da Peça / Aplicação</label>
                    <div class="relative w-full aspect-[4/3] bg-bol-black border-2 border-dashed border-bol-border rounded-2xl flex items-center justify-center overflow-hidden">
                        ${app.photo ? `
                            <img src="${escAttr(app.photo)}" onclick="openImageViewer(this.src)" alt="Foto da peça" class="w-full h-full object-cover cursor-zoom-in">
                            <button type="button" onclick="appRemovePhoto(${S})" title="Remover foto" class="absolute top-2 right-2 bg-rose-600 hover:bg-rose-700 text-white p-2 rounded-full shadow-lg">
                                <i data-lucide="trash-2" class="w-4 h-4"></i>
                            </button>
                        ` : `
                            <div class="text-center p-4">
                                <i data-lucide="camera" class="w-9 h-9 text-bol-muted mx-auto mb-2"></i>
                                <p class="text-xs font-semibold text-slate-300">Nenhuma foto selecionada</p>
                                <p class="text-[11px] text-bol-muted mt-0.5">Tire foto pelo celular ou escolha da galeria</p>
                            </div>
                        `}
                    </div>
                    <div class="grid grid-cols-2 gap-2">
                        <label class="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-bol-cyan hover:bg-bol-cyanHover text-white text-xs font-bold cursor-pointer transition active:scale-95">
                            <i data-lucide="camera" class="w-4 h-4"></i>
                            Tirar Foto
                            <input type="file" accept="image/*" capture="environment" onchange="appSetPhoto(${S}, event)" class="hidden">
                        </label>
                        <label class="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-bol-card hover:bg-bol-hover border border-bol-border text-white text-xs font-bold cursor-pointer transition active:scale-95">
                            <i data-lucide="image" class="w-4 h-4 text-bol-gold"></i>
                            Galeria
                            <input type="file" accept="image/*" onchange="appSetPhoto(${S}, event)" class="hidden">
                        </label>
                    </div>
                    ${extra ? `<div class="flex flex-wrap gap-2 pt-1">${extra}</div>` : ''}
                </div>

                <!-- Dados principais -->
                <div class="lg:col-span-8 space-y-4">
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div class="col-span-2 sm:col-span-1">
                            <label class="${labelCls}">Status</label>
                            <select onchange="appPick(${S}, 'status', this.value)" class="${inputCls} !px-3 font-semibold">
                                ${APP_STATUSES.map(st => `<option value="${st}" ${app.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                            </select>
                        </div>
                        <div>
                            <label class="${labelCls}">Quantidade</label>
                            <input type="text" inputmode="numeric" data-num="int" autocomplete="off" value="${escAttr(app.quantity)}" oninput="appSet(${S}, 'quantity', this)" placeholder="Ex: 50" class="${inputCls} font-bold">
                        </div>
                        <div>
                            <label class="${labelCls}">Valor Unit. (R$)</label>
                            <input type="text" inputmode="decimal" data-num="dec" autocomplete="off" value="${escAttr(app.unitPrice)}" oninput="appSet(${S}, 'unitPrice', this)" placeholder="Ex: 4.50" class="${inputCls} font-bold">
                        </div>
                        <div class="col-span-2 sm:col-span-1">
                            <label class="block text-[11px] font-bold text-emerald-400 uppercase tracking-wide mb-1">Valor Total (R$)</label>
                            <input type="text" inputmode="decimal" data-num="dec" autocomplete="off" data-app-total="${scope}" value="${escAttr(app.total)}" oninput="appSet(${S}, 'total', this)" placeholder="0.00"
                                class="w-full bg-emerald-500/10 border-2 border-emerald-500/50 rounded-xl px-3.5 py-2.5 text-sm font-extrabold text-emerald-300 focus:outline-none focus:border-emerald-400">
                        </div>
                    </div>

                    <div>
                        <label class="${labelCls}">Cor</label>
                        <input type="text" value="${escAttr(app.color)}" oninput="appSet(${S}, 'color', this)" placeholder="Digite ou selecione abaixo..." class="${inputCls}">
                        <div class="flex flex-wrap gap-1.5 mt-2">${chips('color', APP_COLORS, app.color)}</div>
                    </div>

                    <div>
                        <label class="${labelCls}">Tamanho / Medida</label>
                        <input type="text" value="${escAttr(app.size)}" oninput="appSet(${S}, 'size', this)" placeholder="Ex: M, GG ou 10×12 cm" class="${inputCls}">
                        <div class="flex flex-wrap gap-1.5 mt-2">${chips('size', APP_SIZES, app.size)}</div>
                    </div>
                </div>
            </div>

            <!-- Referência visual da posição -->
            <div class="bg-bol-black/60 border border-bol-border rounded-2xl p-4 space-y-4">
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div class="flex items-center gap-2">
                        <div class="bg-orange-500 text-white p-1.5 rounded-lg shrink-0"><i data-lucide="crosshair" class="w-4 h-4"></i></div>
                        <div>
                            <h4 class="text-sm font-extrabold text-white">Referência Visual da Posição da Aplicação</h4>
                            <p class="text-[11px] text-bol-muted">Toque numa zona da peça ou em qualquer ponto para fixar o pino vermelho.</p>
                        </div>
                    </div>
                    <button type="button" onclick="appClearPosition(${S})" class="self-start sm:self-auto text-xs font-semibold text-slate-300 hover:text-rose-400 bg-bol-card border border-bol-border px-3 py-1.5 rounded-lg transition">Limpar Marcação</button>
                </div>

                <div class="flex flex-wrap gap-2">
                    ${Object.entries(APP_GARMENTS).map(([key, g]) => `
                        <button type="button" onclick="appGarment(${S}, '${key}')"
                            class="px-3.5 py-2 rounded-xl text-xs font-bold border transition inline-flex items-center gap-1.5 ${app.garment === key ? 'bg-white text-slate-900 border-white' : 'bg-bol-card text-slate-300 border-bol-border hover:text-white'}">
                            <i data-lucide="${g.icon}" class="w-4 h-4"></i> ${g.name}
                        </button>`).join('')}
                </div>

                <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                    <div class="lg:col-span-7 bg-white rounded-2xl p-3">
                        <div class="w-full flex items-center justify-center">${applicationSvg(app, scope)}</div>
                        <div class="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 border-t border-slate-100 pt-2">
                            <span class="inline-flex items-center gap-1.5"><span class="w-3 h-3 rounded-sm bg-orange-400/40 border border-orange-600 inline-block"></span> Zona selecionada</span>
                            <span class="inline-flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full bg-red-600 border border-white shadow inline-block"></span> Pino de precisão</span>
                            <span class="font-mono text-slate-400">${app.pin ? `Pino: X=${Math.round(app.pin.x)}, Y=${Math.round(app.pin.y)}` : 'Sem pino fixado'}</span>
                        </div>
                    </div>

                    <div class="lg:col-span-5 space-y-4">
                        <div>
                            <label class="${labelCls}">Posição da Aplicação</label>
                            <div class="relative">
                                <i data-lucide="map-pin" class="w-4 h-4 text-orange-400 absolute left-3 top-1/2 -translate-y-1/2"></i>
                                <input type="text" value="${escAttr(app.position)}" oninput="appSet(${S}, 'position', this)" placeholder="Ex: Peito Esquerdo (Frente)"
                                    class="w-full pl-9 pr-3 py-2.5 rounded-xl border-2 border-orange-500/50 bg-orange-500/10 text-white text-sm font-bold focus:outline-none focus:border-orange-400">
                            </div>
                        </div>
                        <div>
                            <label class="${labelCls}">Medida de Referência (Prensa)</label>
                            <input type="text" value="${escAttr(app.measureRef)}" oninput="appSet(${S}, 'measureRef', this)" placeholder="Ex: a 7 cm da gola, centralizado..." class="${inputCls}">
                            <div class="flex flex-wrap gap-1.5 mt-2">
                                ${APP_MEASURES.map(v => `<button type="button" onclick="appPick(${S}, 'measureRef', '${escAttr(v)}')" class="${chip} border-orange-500/30 bg-orange-500/10 text-orange-300 hover:bg-orange-500/20">+ ${v}</button>`).join('')}
                            </div>
                        </div>
                        <div>
                            <label class="${labelCls}">Observações Extras</label>
                            <textarea rows="2" oninput="appSet(${S}, 'notes', this)" placeholder="Ex: cuidado com zíper, usar folha de teflon, 165°C..." class="${inputCls} resize-none">${escAttr(app.notes)}</textarea>
                        </div>
                    </div>
                </div>
            </div>
        </div>`;
}

function renderCalcApplicationBlock() {
    if (!calcHasApplication()) return '';
    ensureCalcApplication();
    const app = appState.calc.application;
    const total = applicationTotal(app);
    return `
        <div class="bg-bol-surface border border-orange-500/40 rounded-2xl p-4 sm:p-5 space-y-4">
            <div class="flex items-center justify-between gap-2">
                <h3 class="text-sm font-bold text-white flex items-center gap-2">
                    <i data-lucide="shirt" class="w-5 h-5 text-orange-400"></i>
                    Entrada de Aplicação
                </h3>
                ${total > 0 ? `<span class="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">+ ${formatCurrency(total)} no pedido</span>` : ''}
            </div>
            ${renderApplicationEditor('calc', app)}
        </div>`;
}

function renderOrderApplicationSection(order) {
    if (!orderHasApplication(order)) return '';
    const app = getApplication(order.id);
    return `
        <div class="bg-bol-black border border-orange-500/40 rounded-xl p-4 space-y-3">
            <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-bold text-white flex items-center gap-1.5"><i data-lucide="shirt" class="w-4 h-4 text-orange-400"></i>Entrada de Aplicação</span>
                ${applicationTotal(app) > 0 ? `<span class="text-[11px] font-bold text-emerald-300">${formatCurrency(applicationTotal(app))}</span>` : ''}
            </div>
            ${renderApplicationEditor(order.id, app)}
        </div>`;
}

// ---------- Setores na ordem já salva ----------
function toggleOrderSector(orderId, id, checked) {
    const order = appState.orders.find(o => o.id === orderId);
    if (!order) return;
    const had = orderHasApplication(order);
    if (order.printValue === undefined) recomputeOrderTotal(order);
    let list = orderSectors(order).filter(s => s !== id);
    if (had && !Array.isArray(order.sectors) && !list.includes(APP_SECTOR) && id !== APP_SECTOR) list.push(APP_SECTOR);
    if (checked) list.push(id);
    if (!list.length) {
        showToast('O pedido precisa de pelo menos um setor.', 'warning');
        openOrderManageModal(orderId);
        return;
    }
    order.sectors = list;
    order.sector = list[0];
    if (id === APP_SECTOR && checked) getApplication(order.id);
    recomputeOrderTotal(order);
    saveOrdersToStorage();
    openOrderManageModal(orderId);
    renderCurrentView();
    showToast(`Ordem ${order.id} atualizada!`, 'info');
}

function renderOrderSectorsField(order) {
    const list = orderSectors(order).slice();
    if (orderHasApplication(order) && !list.includes(APP_SECTOR)) list.push(APP_SECTOR);
    return `
        <div>
            <label class="block text-xs font-semibold text-bol-muted mb-1.5">Setores do Pedido</label>
            ${renderSectorCheckboxes(list, `toggleOrderSector.bind(null, '${order.id}')`)}
        </div>`;
}
