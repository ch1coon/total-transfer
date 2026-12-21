// Total Transfer BOL — módulo 10: Fluxo de Caixa.
// Lançamentos de entrada e saída (pagos ou pendentes), KPIs, gráficos,
// filtros e exportação CSV. Os lançamentos ficam na coleção "cashflow"
// do servidor (appState.cashflow) e sincronizam entre os usuários.
(function () {
    'use strict';

    const CATEGORIES = {
        Entrada: ['DTF Têxtil', 'DTF Glitter', 'DTF UV Alto Relevo', 'Silicone / Puff', 'Strass / Corte Laser', 'Silk-screen', 'Aplicação', 'Outras receitas'],
        'Saída': ['Insumos / Tintas / Filme', 'Aluguel / Energia / Água', 'Folha / Mão de Obra', 'Manutenção', 'Impostos / Taxas', 'Frete / Entrega', 'Outras despesas']
    };
    const PAYMENTS = ['Pix', 'Dinheiro', 'Cartão de Crédito', 'Cartão de Débito', 'Transferência', 'Boleto'];
    const CAT_COLORS = ['#22d3ee', '#10b981', '#f59e0b', '#f43f5e', '#a78bfa', '#38bdf8', '#fb923c', '#94a3b8'];
    const PERIODS = [['all', 'Tudo'], ['today', 'Hoje'], ['7d', 'Últimos 7 dias'], ['30d', 'Últimos 30 dias'], ['month', 'Este mês'], ['lastmonth', 'Mês passado']];

    const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const money = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const todayISO = () => new Date().toLocaleDateString('sv-SE');
    const fmtDate = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(iso || '') ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '—');
    const parseMoney = (s) => {
        const t = String(s || '').trim().replace(/[R$\s]/g, '');
        // "1.234,56" -> 1234.56 ; "1234.56" -> 1234.56 ; "10,5" -> 10.5
        const n = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
        return Math.round((parseFloat(n) || 0) * 100) / 100;
    };
    const list = () => (Array.isArray(appState.cashflow) ? appState.cashflow : (appState.cashflow = []));
    const filters = () => {
        appState.cashFilters = appState.cashFilters || { q: '', type: 'all', status: 'all', category: 'all', period: 'month', chartType: 'Saída' };
        appState.cashFilters.source = appState.cashFilters.source || 'all';
        return appState.cashFilters;
    };

    // Pendente com data já passada = vencido (só lançamentos manuais: pedido em aberto não tem vencimento).
    const isOverdue = (t) => !t.auto && t.status === 'Pendente' && t.date && t.date < todayISO();

    // "28/11/2026 09:15" ou ISO -> "2026-11-28"
    function toISODate(v) {
        const s = String(v || '');
        const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
        if (br) return `${br[3]}-${br[2]}-${br[1]}`;
        return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
    }

    // Lançamentos automáticos, calculados na hora (não ficam gravados, então nunca duplicam
    // nem ficam desatualizados):
    //  - cada ordem de pedido = uma entrada no valor do pedido, Pago/Pendente conforme o pedido;
    //  - cada romaneio avulso/balcão (sem pedido) = entrada do valor pago + entrada pendente do saldo.
    function autoEntries() {
        const out = [];
        for (const o of appState.orders || []) {
            const amount = Number(o.totalValue) || 0;
            if (!(amount > 0)) continue;
            const paid = o.payStatus === 'Pago';
            out.push({
                id: `auto:order:${o.id}`, auto: 'pedido', sourceId: o.id,
                type: 'Entrada', status: paid ? 'Pago' : 'Pendente', amount,
                desc: `Pedido ${o.id} — ${o.productName || o.technique || 'pedido'}`,
                category: o.technique || 'Pedidos', entity: o.clientName || '',
                payment: o.paymentMethod || '',
                date: (paid && toISODate(o.paidAt)) || toISODate(o.createdAt) || '',
                notes: paid ? '' : 'A receber — marque o pedido como Pago quando receber'
            });
        }
        for (const a of appState.romaneioArchive || []) {
            if (a.mode !== 'avulso' || (Array.isArray(a.orders) && a.orders.length)) continue;
            const date = toISODate(a.issuedAt || a.savedAt);
            const base = { auto: 'romaneio', sourceId: a.archiveCode, type: 'Entrada', category: 'Romaneio avulso / balcão', entity: a.clientName || '', payment: a.paymentMethod || '', date };
            if (Number(a.paidAmount) > 0) out.push({ ...base, id: `auto:rom:${a.archiveCode}:pago`, status: 'Pago', amount: Number(a.paidAmount), desc: `Romaneio ${a.archiveCode}${Number(a.balanceDue) > 0 ? ' — sinal' : ''}` });
            if (Number(a.balanceDue) > 0) out.push({ ...base, id: `auto:rom:${a.archiveCode}:saldo`, status: 'Pendente', amount: Number(a.balanceDue), desc: `Romaneio ${a.archiveCode} — saldo a receber` });
        }
        return out;
    }

    const allEntries = () => {
        const src = filters().source;
        const manual = src === 'auto' ? [] : list();
        const auto = src === 'manual' ? [] : autoEntries().filter(t => src === 'all' || src === 'auto' || t.auto === src);
        return [...manual, ...auto];
    };

    function inPeriod(date, period) {
        if (period === 'all') return true;
        if (!date) return false;
        const today = todayISO();
        if (period === 'today') return date === today;
        const d = new Date(`${today}T12:00:00`);
        if (period === '7d' || period === '30d') {
            d.setDate(d.getDate() - (period === '7d' ? 7 : 30));
            return date >= d.toLocaleDateString('sv-SE') && date <= today;
        }
        if (period === 'month') return date.slice(0, 7) === today.slice(0, 7);
        if (period === 'lastmonth') {
            d.setDate(1);
            d.setMonth(d.getMonth() - 1);
            return date.slice(0, 7) === d.toLocaleDateString('sv-SE').slice(0, 7);
        }
        return true;
    }

    function filtered() {
        const f = filters();
        const q = f.q.trim().toLowerCase();
        return allEntries().filter(t => {
            if (f.type !== 'all' && t.type !== f.type) return false;
            if (f.status === 'Vencido' ? !isOverdue(t) : (f.status !== 'all' && t.status !== f.status)) return false;
            if (f.category !== 'all' && t.category !== f.category) return false;
            if (!inPeriod(t.date, f.period)) return false;
            if (q && !`${t.desc} ${t.entity} ${t.category} ${t.notes} ${t.payment}`.toLowerCase().includes(q)) return false;
            return true;
        }).sort((a, b) => (b.date || '').localeCompare(a.date || '') || String(b.id).localeCompare(String(a.id)));
    }

    function persist() {
        TTSync.save('cashflow');
        if (typeof updateSidebarBadges === 'function') updateSidebarBadges();
    }

    const sum = (arr) => arr.reduce((s, t) => s + (Number(t.amount) || 0), 0);

    // -----------------------------------------------------------------------
    // Tela
    // -----------------------------------------------------------------------
    function kpi(label, value, sub, color, icon) {
        return `
            <div class="bg-bol-surface border border-bol-border rounded-2xl p-4 flex items-start justify-between min-w-0">
                <div class="min-w-0">
                    <span class="text-[11px] font-bold uppercase tracking-wider text-bol-muted">${label}</span>
                    <div class="text-xl sm:text-2xl font-black mt-1.5 tabular-nums ${color} break-words">${value}</div>
                    <div class="text-[11px] text-bol-muted font-semibold mt-1">${sub}</div>
                </div>
                <i data-lucide="${icon}" class="w-5 h-5 shrink-0 ${color}"></i>
            </div>`;
    }

    function monthlyChart() {
        // Últimos 6 meses (pagos): entradas x saídas por mês.
        const months = [];
        const d = new Date(`${todayISO()}T12:00:00`);
        d.setDate(1);
        for (let i = 5; i >= 0; i--) {
            const m = new Date(d);
            m.setMonth(d.getMonth() - i);
            months.push(m.toLocaleDateString('sv-SE').slice(0, 7));
        }
        const paid = allEntries().filter(t => t.status === 'Pago');
        const rows = months.map(m => {
            const ofMonth = paid.filter(t => (t.date || '').slice(0, 7) === m);
            return { m, inn: sum(ofMonth.filter(t => t.type === 'Entrada')), out: sum(ofMonth.filter(t => t.type === 'Saída')) };
        });
        const max = Math.max(1, ...rows.flatMap(r => [r.inn, r.out]));
        const label = (m) => new Date(`${m}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
        return `
            <div class="flex items-end justify-between gap-2 h-48 pt-2">
                ${rows.map(r => `
                    <div class="flex-1 min-w-0 flex flex-col items-center gap-1.5 h-full">
                        <div class="flex-1 w-full flex items-end justify-center gap-1">
                            <div class="w-1/3 max-w-[22px] rounded-t-md bg-emerald-400" style="height:${r.inn ? Math.max(3, Math.round(r.inn / max * 100)) : 0}%" title="Entradas ${money(r.inn)}"></div>
                            <div class="w-1/3 max-w-[22px] rounded-t-md bg-rose-400" style="height:${r.out ? Math.max(3, Math.round(r.out / max * 100)) : 0}%" title="Saídas ${money(r.out)}"></div>
                        </div>
                        <div class="text-[10px] font-bold uppercase text-bol-muted">${label(r.m)}</div>
                        <div class="text-[10px] font-mono tabular-nums ${r.inn - r.out >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${money(r.inn - r.out).replace('R$', '').trim()}</div>
                    </div>`).join('')}
            </div>
            <div class="flex items-center gap-4 text-[11px] text-bol-muted font-semibold">
                <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-emerald-400"></span>Entradas pagas</span>
                <span class="flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-sm bg-rose-400"></span>Saídas pagas</span>
                <span>Embaixo: saldo do mês</span>
            </div>`;
    }

    function categoryChart(rows) {
        const f = filters();
        const byCat = {};
        rows.filter(t => t.type === f.chartType).forEach(t => { byCat[t.category || 'Sem categoria'] = (byCat[t.category || 'Sem categoria'] || 0) + (Number(t.amount) || 0); });
        const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
        const total = cats.reduce((s, [, v]) => s + v, 0);
        if (!cats.length) return '<div class="text-xs text-bol-muted py-10 text-center">Nenhum lançamento nesse filtro.</div>';
        return `<div class="space-y-2.5">${cats.map(([c, v], i) => {
            const pct = total ? Math.round(v / total * 100) : 0;
            const color = CAT_COLORS[i % CAT_COLORS.length];
            return `
                <div class="space-y-1">
                    <div class="flex items-center justify-between gap-2 text-xs">
                        <span class="font-bold text-slate-200 flex items-center gap-2 min-w-0"><span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${color}"></span><span class="truncate">${esc(c)}</span></span>
                        <span class="font-mono font-bold text-white tabular-nums whitespace-nowrap">${money(v)} <span class="text-bol-muted font-normal">${pct}%</span></span>
                    </div>
                    <div class="w-full h-2 bg-bol-black rounded-full overflow-hidden border border-bol-border/60">
                        <div class="h-full rounded-full" style="width:${Math.max(2, pct)}%;background:${color}"></div>
                    </div>
                </div>`;
        }).join('')}</div>`;
    }

    const selCls = 'bg-bol-black border border-bol-border rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-bol-cyan';

    function renderCaixaModule() {
        const f = filters();
        const all = allEntries();
        const rows = filtered();
        const paidIn = sum(all.filter(t => t.type === 'Entrada' && t.status === 'Pago'));
        const paidOut = sum(all.filter(t => t.type === 'Saída' && t.status === 'Pago'));
        const toReceive = all.filter(t => t.type === 'Entrada' && t.status === 'Pendente');
        const toPay = all.filter(t => t.type === 'Saída' && t.status === 'Pendente');
        const lateIn = toReceive.filter(isOverdue);
        const lateOut = toPay.filter(isOverdue);
        const fIn = sum(rows.filter(t => t.type === 'Entrada'));
        const fOut = sum(rows.filter(t => t.type === 'Saída'));
        const cats = [...new Set([...CATEGORIES.Entrada, ...CATEGORIES['Saída'], ...all.map(t => t.category).filter(Boolean)])];

        return `
            <div class="space-y-6 animate-fade-in">
                <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
                    <div class="bg-gradient-to-br from-bol-cyan/20 to-bol-surface border border-bol-cyan/40 rounded-2xl p-4 min-w-0">
                        <div class="flex items-center justify-between">
                            <span class="text-[11px] font-bold uppercase tracking-wider text-bol-muted">Saldo Atual</span>
                            <i data-lucide="landmark" class="w-5 h-5 text-bol-cyan"></i>
                        </div>
                        <div class="text-2xl font-black mt-1.5 tabular-nums ${paidIn - paidOut >= 0 ? 'text-white' : 'text-rose-400'} break-words">${money(paidIn - paidOut)}</div>
                        <div class="text-[11px] text-bol-muted font-semibold mt-1">Entradas pagas − saídas pagas</div>
                    </div>
                    ${kpi('Entradas (pagas)', money(paidIn), 'Receita confirmada', 'text-emerald-400', 'trending-up')}
                    ${kpi('Saídas (pagas)', money(paidOut), 'Despesas quitadas', 'text-rose-400', 'trending-down')}
                    ${kpi('A receber', money(sum(toReceive)), `${toReceive.length} pendente(s)${lateIn.length ? ` • <span class="text-rose-400">${lateIn.length} vencido(s)</span>` : ''}`, 'text-amber-400', 'clock')}
                    ${kpi('A pagar', money(sum(toPay)), `${toPay.length} pendente(s)${lateOut.length ? ` • <span class="text-rose-400">${lateOut.length} vencido(s)</span>` : ''}`, 'text-orange-400', 'alert-circle')}
                </div>

                <div class="grid grid-cols-1 xl:grid-cols-12 gap-6">
                    <div class="xl:col-span-7 bg-bol-surface border border-bol-border rounded-2xl p-5 space-y-3 min-w-0">
                        <h3 class="text-base font-bold text-white flex items-center gap-2"><i data-lucide="bar-chart-3" class="w-5 h-5 text-bol-cyan"></i> Entradas x Saídas — últimos 6 meses</h3>
                        ${monthlyChart()}
                    </div>
                    <div class="xl:col-span-5 bg-bol-surface border border-bol-border rounded-2xl p-5 space-y-3 min-w-0">
                        <div class="flex items-center justify-between gap-2">
                            <h3 class="text-base font-bold text-white flex items-center gap-2"><i data-lucide="pie-chart" class="w-5 h-5 text-bol-gold"></i> Por categoria</h3>
                            <select onchange="caixaSetFilter('chartType', this.value)" class="${selCls}">
                                <option value="Saída" ${f.chartType === 'Saída' ? 'selected' : ''}>Despesas</option>
                                <option value="Entrada" ${f.chartType === 'Entrada' ? 'selected' : ''}>Receitas</option>
                            </select>
                        </div>
                        <p class="text-[11px] text-bol-muted -mt-1">Conforme os filtros abaixo.</p>
                        ${categoryChart(rows)}
                    </div>
                </div>

                <div class="bg-bol-surface border border-bol-border rounded-2xl p-4 space-y-3">
                    <div class="flex flex-col lg:flex-row lg:items-center gap-3">
                        <div class="grid grid-cols-2 lg:grid-cols-6 gap-2.5 flex-1">
                            <div class="relative col-span-2 lg:col-span-1">
                                <i data-lucide="search" class="w-4 h-4 text-bol-muted absolute left-3 top-1/2 -translate-y-1/2"></i>
                                <input type="text" value="${esc(f.q)}" oninput="caixaSetFilter('q', this.value)" placeholder="Buscar descrição, cliente..." class="${selCls} w-full pl-9">
                            </div>
                            <select onchange="caixaSetFilter('type', this.value)" class="${selCls}">
                                ${[['all', 'Tipo: Todos'], ['Entrada', 'Entradas'], ['Saída', 'Saídas']].map(([v, l]) => `<option value="${v}" ${f.type === v ? 'selected' : ''}>${l}</option>`).join('')}
                            </select>
                            <select onchange="caixaSetFilter('status', this.value)" class="${selCls}">
                                ${[['all', 'Status: Todos'], ['Pago', 'Pago'], ['Pendente', 'Pendente'], ['Vencido', 'Vencido']].map(([v, l]) => `<option value="${v}" ${f.status === v ? 'selected' : ''}>${l}</option>`).join('')}
                            </select>
                            <select onchange="caixaSetFilter('category', this.value)" class="${selCls}">
                                <option value="all">Categoria: Todas</option>
                                ${cats.map(c => `<option value="${esc(c)}" ${f.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
                            </select>
                            <select onchange="caixaSetFilter('period', this.value)" class="${selCls}">
                                ${PERIODS.map(([v, l]) => `<option value="${v}" ${f.period === v ? 'selected' : ''}>Período: ${l}</option>`).join('')}
                            </select>
                            <select onchange="caixaSetFilter('source', this.value)" class="${selCls}">
                                ${[['all', 'Origem: Todas'], ['manual', 'Lançados à mão'], ['auto', 'Automáticos'], ['pedido', 'Pedidos'], ['romaneio', 'Romaneios avulsos']].map(([v, l]) => `<option value="${v}" ${f.source === v ? 'selected' : ''}>${l}</option>`).join('')}
                            </select>
                        </div>
                        <div class="flex items-center gap-2 shrink-0">
                            <button type="button" onclick="caixaExportCSV()" class="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl bg-bol-card border border-bol-border text-slate-200 hover:text-white">
                                <i data-lucide="file-spreadsheet" class="w-4 h-4 text-emerald-400"></i> CSV
                            </button>
                            <button type="button" onclick="openCaixaModal()" class="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-bol-cyan text-white hover:opacity-90">
                                <i data-lucide="plus" class="w-4 h-4"></i> Novo lançamento
                            </button>
                        </div>
                    </div>
                </div>

                <div class="bg-bol-surface border border-bol-border rounded-2xl overflow-hidden">
                    <div class="px-5 py-3.5 border-b border-bol-border flex flex-wrap items-center justify-between gap-2">
                        <h3 class="text-sm font-bold text-white">Lançamentos financeiros</h3>
                        <span class="text-xs text-bol-muted font-semibold">${rows.length} registro(s) •
                            <span class="text-emerald-400">+ ${money(fIn)}</span> •
                            <span class="text-rose-400">− ${money(fOut)}</span> •
                            <span class="${fIn - fOut >= 0 ? 'text-white' : 'text-rose-400'}">= ${money(fIn - fOut)}</span></span>
                    </div>
                    ${rows.length ? `
                    <div class="sm:hidden divide-y divide-bol-border/60">
                        ${rows.map(t => {
                            const isIn = t.type === 'Entrada';
                            const late = isOverdue(t);
                            const badge = t.status === 'Pago'
                                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                : late ? 'bg-rose-500/15 text-rose-400 border-rose-500/30' : 'bg-amber-500/15 text-amber-400 border-amber-500/30';
                            return `
                            <div class="px-4 py-3 flex items-start gap-3">
                                <div class="flex-1 min-w-0" onclick="caixaOpen('${esc(t.id)}')">
                                    <div class="font-semibold text-white text-sm">${autoBadge(t)}${esc(t.desc)}</div>
                                    <div class="text-[11px] text-bol-muted mt-0.5">${fmtDate(t.date)} • ${esc(t.category || '—')}${t.entity ? ` • ${esc(t.entity)}` : ''}${t.payment ? ` • ${esc(t.payment)}` : ''}</div>
                                    ${t.notes ? `<div class="text-[11px] text-bol-muted">${esc(t.notes)}</div>` : ''}
                                </div>
                                <div class="text-right shrink-0 space-y-1">
                                    <div class="font-mono font-extrabold text-sm tabular-nums ${isIn ? 'text-emerald-400' : 'text-rose-400'}">${isIn ? '+' : '−'} ${money(t.amount)}</div>
                                    <button type="button" onclick="caixaToggleStatus('${esc(t.id)}')" class="px-2 py-0.5 rounded-full text-[11px] font-bold border ${badge}">${late ? 'Vencido' : esc(t.status)}</button>
                                </div>
                            </div>`;
                        }).join('')}
                    </div>
                    <div class="hidden sm:block overflow-x-auto">
                        <table class="w-full text-left border-collapse min-w-[760px]">
                            <thead>
                                <tr class="bg-bol-black/40 border-b border-bol-border text-[11px] font-bold uppercase tracking-wider text-bol-muted">
                                    <th class="py-3 px-4">Data</th>
                                    <th class="py-3 px-4">Descrição</th>
                                    <th class="py-3 px-4">Categoria</th>
                                    <th class="py-3 px-4">Cliente / Fornecedor</th>
                                    <th class="py-3 px-4">Pagamento</th>
                                    <th class="py-3 px-4 text-right">Valor</th>
                                    <th class="py-3 px-4 text-center">Status</th>
                                    <th class="py-3 px-4 text-center">Ações</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-bol-border/60 text-xs sm:text-sm">
                                ${rows.map(t => {
                                    const isIn = t.type === 'Entrada';
                                    const late = isOverdue(t);
                                    const badge = t.status === 'Pago'
                                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                        : late ? 'bg-rose-500/15 text-rose-400 border-rose-500/30' : 'bg-amber-500/15 text-amber-400 border-amber-500/30';
                                    return `
                                    <tr class="hover:bg-bol-card/50">
                                        <td class="py-3 px-4 whitespace-nowrap text-slate-300">${fmtDate(t.date)}</td>
                                        <td class="py-3 px-4">
                                            <div class="font-semibold text-white">${autoBadge(t)}${esc(t.desc)}</div>
                                            ${t.notes ? `<div class="text-[11px] text-bol-muted">${esc(t.notes)}</div>` : ''}
                                        </td>
                                        <td class="py-3 px-4"><span class="px-2 py-0.5 rounded-md bg-bol-card border border-bol-border text-slate-300 text-[11px] font-semibold whitespace-nowrap">${esc(t.category || '—')}</span></td>
                                        <td class="py-3 px-4 text-slate-300">${esc(t.entity || '—')}</td>
                                        <td class="py-3 px-4 text-slate-400">${esc(t.payment || '—')}</td>
                                        <td class="py-3 px-4 text-right font-mono font-extrabold whitespace-nowrap tabular-nums ${isIn ? 'text-emerald-400' : 'text-rose-400'}">${isIn ? '+' : '−'} ${money(t.amount)}</td>
                                        <td class="py-3 px-4 text-center">
                                            <button type="button" onclick="caixaToggleStatus('${esc(t.id)}')" title="Clique para alternar Pago / Pendente"
                                                class="px-2.5 py-1 rounded-full text-[11px] font-bold border whitespace-nowrap ${badge}">${late ? 'Vencido' : esc(t.status)}</button>
                                        </td>
                                        <td class="py-3 px-4 text-center whitespace-nowrap">
                                            ${t.auto
                                                ? `<button type="button" onclick="caixaOpen('${esc(t.id)}')" class="p-1.5 rounded-lg text-bol-muted hover:text-bol-cyan" title="${t.auto === 'pedido' ? 'Abrir o pedido' : 'Abrir romaneios'}"><i data-lucide="external-link" class="w-4 h-4"></i></button>`
                                                : `<button type="button" onclick="openCaixaModal('${esc(t.id)}')" class="p-1.5 rounded-lg text-bol-muted hover:text-bol-gold" title="Editar"><i data-lucide="pencil" class="w-4 h-4"></i></button>
                                            <button type="button" onclick="caixaDelete('${esc(t.id)}')" class="p-1.5 rounded-lg text-bol-muted hover:text-rose-400" title="Excluir"><i data-lucide="trash-2" class="w-4 h-4"></i></button>`}
                                        </td>
                                    </tr>`;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>` : `
                    <div class="py-12 text-center text-xs text-bol-muted">
                        ${all.length ? 'Nenhum lançamento encontrado para os filtros selecionados.' : 'Nenhum lançamento ainda. Clique em <b>Novo lançamento</b> para começar.'}
                    </div>`}
                </div>
            </div>`;
    }

    function autoBadge(t) {
        if (!t.auto) return '';
        return `<span class="inline-block mr-1.5 px-1.5 py-0.5 rounded-md text-[10px] font-bold align-middle bg-bol-cyan/15 text-bol-cyan border border-bol-cyan/30" title="Lançado automaticamente">${t.auto === 'pedido' ? 'PEDIDO' : 'ROMANEIO'}</span>`;
    }

    // Abre o lançamento: manual = edição; automático = abre o pedido / romaneios.
    function caixaOpen(id) {
        if (!String(id).startsWith('auto:')) return openCaixaModal(id);
        const t = autoEntries().find(x => x.id === id);
        if (!t) return;
        if (t.auto === 'pedido' && typeof openOrderManageModal === 'function') openOrderManageModal(t.sourceId);
        else { switchTab('romaneio'); showToast(`Romaneio ${t.sourceId}: veja no histórico de romaneios arquivados.`, 'info'); }
    }

    function caixaSetFilter(key, value) {
        filters()[key] = value;
        renderCurrentView();
    }

    // -----------------------------------------------------------------------
    // Lançamento (modal)
    // -----------------------------------------------------------------------
    const inpCls = 'w-full bg-bol-black border border-bol-border rounded-xl px-3.5 py-2.5 text-white focus:outline-none focus:border-bol-cyan';

    function ensureModal() {
        let m = document.getElementById('caixa-modal');
        if (m) return m;
        m = document.createElement('div');
        m.id = 'caixa-modal';
        m.className = 'fixed inset-0 z-50 hidden items-center justify-center bg-black/80 backdrop-blur-sm p-4';
        m.innerHTML = `
            <div class="bg-bol-surface border border-bol-border rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl animate-fade-in">
                <div class="px-6 py-4 border-b border-bol-border flex items-center justify-between bg-bol-sidebar">
                    <h3 id="caixa-modal-title" class="font-bold text-base text-white">Novo lançamento</h3>
                    <button type="button" onclick="closeCaixaModal()" class="p-1.5 rounded-lg text-bol-muted hover:text-white hover:bg-bol-card">✕</button>
                </div>
                <form id="caixa-form" class="p-6 space-y-4 text-sm max-h-[80vh] overflow-y-auto">
                    <input type="hidden" id="cx-id">
                    <div class="grid grid-cols-2 gap-2" id="cx-type-box">
                        <button type="button" data-type="Entrada" class="cx-type py-2.5 rounded-xl border font-bold text-xs">⬆ Entrada</button>
                        <button type="button" data-type="Saída" class="cx-type py-2.5 rounded-xl border font-bold text-xs">⬇ Saída</button>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold text-bol-muted mb-1">Descrição *</label>
                        <input type="text" id="cx-desc" required placeholder="Ex.: Pedido DTF 58cm — 15m" class="${inpCls}">
                    </div>
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-bol-muted mb-1">Valor (R$) *</label>
                            <input type="text" id="cx-amount" required inputmode="decimal" placeholder="0,00" class="${inpCls}">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-bol-muted mb-1" id="cx-date-label">Data *</label>
                            <input type="date" id="cx-date" required class="${inpCls}">
                        </div>
                    </div>
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-bol-muted mb-1">Categoria *</label>
                            <input type="text" id="cx-category" required list="cx-category-list" placeholder="Escolha ou digite" class="${inpCls}">
                            <datalist id="cx-category-list"></datalist>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-bol-muted mb-1">Status *</label>
                            <select id="cx-status" class="${inpCls}">
                                <option value="Pago">Pago</option>
                                <option value="Pendente">Pendente</option>
                            </select>
                        </div>
                    </div>
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-bol-muted mb-1">Forma de pagamento</label>
                            <select id="cx-payment" class="${inpCls}">${PAYMENTS.map(p => `<option>${p}</option>`).join('')}</select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-bol-muted mb-1">Cliente / Fornecedor</label>
                            <input type="text" id="cx-entity" list="cx-entity-list" placeholder="Nome" class="${inpCls}">
                            <datalist id="cx-entity-list"></datalist>
                        </div>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold text-bol-muted mb-1">Observações</label>
                        <textarea id="cx-notes" rows="2" placeholder="Ex.: NF 4521, parcela 1/3..." class="${inpCls}"></textarea>
                    </div>
                    <div class="pt-3 border-t border-bol-border flex justify-end gap-2">
                        <button type="button" id="cx-delete" onclick="caixaDelete(document.getElementById('cx-id').value)" class="mr-auto px-4 py-2 text-xs font-bold rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400">Excluir</button>
                        <button type="button" onclick="closeCaixaModal()" class="px-4 py-2 text-xs font-bold rounded-xl bg-bol-card border border-bol-border text-slate-300">Cancelar</button>
                        <button type="submit" class="px-5 py-2 text-xs font-bold rounded-xl bg-bol-cyan text-white">Salvar</button>
                    </div>
                </form>
            </div>`;
        document.body.appendChild(m);
        m.addEventListener('click', (e) => { if (e.target === m) closeCaixaModal(); });
        m.querySelector('#cx-type-box').addEventListener('click', (e) => {
            const b = e.target.closest('.cx-type');
            if (b) setType(b.dataset.type);
        });
        m.querySelector('#caixa-form').addEventListener('submit', saveCaixa);
        return m;
    }

    function setType(type) {
        const m = ensureModal();
        m.dataset.type = type;
        m.querySelectorAll('.cx-type').forEach(b => {
            const on = b.dataset.type === type;
            b.className = `cx-type py-2.5 rounded-xl border font-bold text-xs ${on
                ? (type === 'Entrada' ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300' : 'bg-rose-500/20 border-rose-500/60 text-rose-300')
                : 'bg-bol-black border-bol-border text-bol-muted'}`;
        });
        const used = allEntries().filter(t => t.type === type).map(t => t.category).filter(Boolean);
        m.querySelector('#cx-category-list').innerHTML = [...new Set([...CATEGORIES[type], ...used])].map(c => `<option value="${esc(c)}">`).join('');
        const entities = type === 'Entrada'
            ? [...(appState.clients || []).map(c => c.name), ...list().filter(t => t.type === type).map(t => t.entity)]
            : list().filter(t => t.type === type).map(t => t.entity);
        m.querySelector('#cx-entity-list').innerHTML = [...new Set(entities.filter(Boolean))].sort().map(c => `<option value="${esc(c)}">`).join('');
        m.querySelector('#cx-entity').placeholder = type === 'Entrada' ? 'Nome do cliente' : 'Nome do fornecedor';
    }

    function openCaixaModal(id = null) {
        const m = ensureModal();
        const t = id ? list().find(x => x.id === id) : null;
        if (id && !t) return;
        m.querySelector('#caixa-modal-title').textContent = t ? 'Editar lançamento' : 'Novo lançamento';
        m.querySelector('#cx-id').value = t ? t.id : '';
        m.querySelector('#cx-delete').hidden = !t;
        setType(t ? t.type : (filters().type === 'Saída' ? 'Saída' : 'Entrada'));
        m.querySelector('#cx-desc').value = t ? t.desc : '';
        m.querySelector('#cx-amount').value = t ? String(t.amount).replace('.', ',') : '';
        m.querySelector('#cx-date').value = t ? t.date : todayISO();
        m.querySelector('#cx-category').value = t ? t.category : '';
        m.querySelector('#cx-status').value = t ? t.status : 'Pago';
        m.querySelector('#cx-payment').value = t ? (t.payment || 'Pix') : 'Pix';
        m.querySelector('#cx-entity').value = t ? (t.entity || '') : '';
        m.querySelector('#cx-notes').value = t ? (t.notes || '') : '';
        m.classList.remove('hidden');
        m.classList.add('flex');
        if (matchMedia('(pointer: fine)').matches) m.querySelector('#cx-desc').focus();
    }

    function closeCaixaModal() {
        const m = document.getElementById('caixa-modal');
        if (!m) return;
        m.classList.add('hidden');
        m.classList.remove('flex');
    }

    async function saveCaixa(e) {
        e.preventDefault();
        const m = ensureModal();
        const id = m.querySelector('#cx-id').value;
        const amount = parseMoney(m.querySelector('#cx-amount').value);
        if (!(amount > 0)) { showToast('Informe um valor maior que zero.', 'warning'); m.querySelector('#cx-amount').focus(); return; }
        const btn = m.querySelector('[type=submit]');
        btn.disabled = true;
        try {
            const old = id ? list().find(x => x.id === id) : null;
            const rec = {
                ...(old || {}),
                id: id || await TTSync.reserveId('FLX', 1, 4),
                type: m.dataset.type || 'Entrada',
                desc: m.querySelector('#cx-desc').value.trim(),
                amount,
                date: m.querySelector('#cx-date').value || todayISO(),
                category: m.querySelector('#cx-category').value.trim() || (m.dataset.type === 'Saída' ? 'Outras despesas' : 'Outras receitas'),
                status: m.querySelector('#cx-status').value,
                payment: m.querySelector('#cx-payment').value,
                entity: m.querySelector('#cx-entity').value.trim(),
                notes: m.querySelector('#cx-notes').value.trim(),
                updatedAt: new Date().toISOString(),
                updatedBy: TTSync.user ? TTSync.user.name : ''
            };
            if (!old) { rec.createdAt = rec.updatedAt; rec.createdBy = rec.updatedBy; }
            if (old) {
                const i = list().findIndex(x => x.id === id);
                list()[i] = rec;
            } else {
                list().unshift(rec);
            }
            persist();
            closeCaixaModal();
            showToast(old ? 'Lançamento atualizado!' : 'Lançamento adicionado!', 'success');
            renderCurrentView();
        } catch (err) {
            /* reserveId já avisou */
        } finally {
            btn.disabled = false;
        }
    }

    function caixaToggleStatus(id) {
        if (String(id).startsWith('auto:')) {
            const a = autoEntries().find(x => x.id === id);
            if (a && a.auto === 'pedido' && typeof toggleOrderPayment === 'function') toggleOrderPayment(a.sourceId);
            else showToast('O pagamento do romaneio é alterado no próprio romaneio.', 'info');
            return;
        }
        const t = list().find(x => x.id === id);
        if (!t) return;
        t.status = t.status === 'Pago' ? 'Pendente' : 'Pago';
        t.updatedAt = new Date().toISOString();
        t.updatedBy = TTSync.user ? TTSync.user.name : '';
        persist();
        showToast(`Status alterado para ${t.status}.`, 'info');
        renderCurrentView();
    }

    function caixaDelete(id) {
        const t = list().find(x => x.id === id);
        if (!t || !confirm(`Excluir o lançamento "${t.desc}" de ${money(t.amount)}?`)) return;
        appState.cashflow = list().filter(x => x.id !== id);
        persist();
        closeCaixaModal();
        showToast('Lançamento excluído.', 'warning');
        renderCurrentView();
    }

    function caixaExportCSV() {
        const rows = filtered();
        if (!rows.length) { showToast('Nenhum registro para exportar.', 'warning'); return; }
        const head = ['Data', 'Tipo', 'Status', 'Descricao', 'Categoria', 'Cliente_Fornecedor', 'Pagamento', 'Valor', 'Observacoes'];
        const lines = rows.map(t => [fmtDate(t.date), t.type, isOverdue(t) ? 'Vencido' : t.status, t.desc, t.category, t.entity, t.payment,
            (Number(t.amount) || 0).toFixed(2).replace('.', ','), t.notes]
            .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';'));
        const blob = new Blob(['\uFEFF' + head.join(';') + '\n' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `fluxo-caixa-total-transfer-bol-${todayISO()}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        showToast('CSV exportado!', 'success');
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeCaixaModal();
    });

    Object.assign(window, { caixaOpen, renderCaixaModule, caixaSetFilter, openCaixaModal, closeCaixaModal, caixaToggleStatus, caixaDelete, caixaExportCSV });
})();
