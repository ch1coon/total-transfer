// Total Transfer BOL — interface de usuário logado, permissões e gestão de usuários.
(function () {
    'use strict';

    const MODULE_LABELS = {
        dashboard: '1. Dashboard & Caixa',
        calculator: '2. Calculadora / Nova Ordem',
        orders: '3. Ordens de Pedido',
        romaneio: '4. Romaneio 2 Vias',
        daily_report: '5. Relatório Diário',
        clients: '6. CRM Clientes',
        products: '7. Catálogo de Produtos',
        tasks: '8. Tarefas & Setores',
        whatsapp: '9. Central WhatsApp',
        caixa: '10. Fluxo de Caixa'
    };

    function esc(s) {
        return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function toast(msg, type) {
        if (typeof window.showToast === 'function') window.showToast(msg, type);
        else alert(msg);
    }

    function canAccess(tab) {
        const u = window.TTSync && TTSync.user;
        return !!u && (u.isAdmin || u.modules.includes(tab));
    }

    function firstAllowedTab() {
        return Object.keys(MODULE_LABELS).find(canAccess) || null;
    }

    // Esconde módulos e atalhos sem permissão; esconde ações só de administrador.
    function applyPermissions() {
        const u = TTSync.user;
        Object.keys(MODULE_LABELS).forEach(tab => {
            const nav = document.getElementById(`nav-${tab}`);
            if (nav) nav.style.display = canAccess(tab) ? '' : 'none';
        });
        document.querySelectorAll('header [onclick^="switchTab("]').forEach(btn => {
            const m = btn.getAttribute('onclick').match(/switchTab\('([a-z_]+)'\)/);
            if (m) btn.style.display = canAccess(m[1]) ? '' : 'none';
        });
        document.querySelectorAll('[data-admin-only]').forEach(el => {
            el.style.display = u.isAdmin ? '' : 'none';
        });
    }

    function renderUserBox() {
        const box = document.getElementById('tt-user-box');
        if (!box) return;
        const u = TTSync.user;
        box.innerHTML = `
            <div class="bg-bol-card border border-bol-border rounded-xl p-3 space-y-2">
                <div class="flex items-center justify-between gap-2">
                    <div class="min-w-0">
                        <p class="text-xs font-bold text-white truncate">${esc(u.name)}</p>
                        <p class="text-[11px] text-bol-muted truncate">@${esc(u.username)}${u.isAdmin ? ' • Administrador' : ''}</p>
                    </div>
                    <button onclick="TTSync.logout()" title="Sair" class="p-1.5 rounded-lg hover:bg-rose-500/15 text-bol-muted hover:text-rose-300 transition">
                        <i data-lucide="log-out" class="w-4 h-4"></i>
                    </button>
                </div>
                <div id="tt-sync-status" class="flex items-center gap-1.5 text-[11px] text-bol-muted"></div>
                <div class="grid ${u.isAdmin ? 'grid-cols-2' : 'grid-cols-1'} gap-2">
                    ${u.isAdmin ? `<button onclick="TTUI.openUsers()" class="py-1.5 rounded-lg bg-bol-black hover:bg-bol-hover border border-bol-border text-[11px] font-semibold text-slate-200 flex items-center justify-center gap-1"><i data-lucide="users-round" class="w-3.5 h-3.5 text-bol-cyan"></i>Usuários</button>` : ''}
                    <button onclick="TTUI.openPassword()" class="py-1.5 rounded-lg bg-bol-black hover:bg-bol-hover border border-bol-border text-[11px] font-semibold text-slate-200 flex items-center justify-center gap-1"><i data-lucide="key-round" class="w-3.5 h-3.5 text-bol-gold"></i>Senha</button>
                </div>
                ${u.isAdmin ? `<button onclick="TTUI.openSystem()" class="w-full py-1.5 rounded-lg bg-bol-black hover:bg-bol-hover border border-bol-border text-[11px] font-semibold text-slate-200 flex items-center justify-center gap-1"><i data-lucide="refresh-cw" class="w-3.5 h-3.5 text-emerald-400"></i>Atualizar sistema</button>` : ''}
                <button data-install-app onclick="TTPWA.install()" class="hidden w-full py-1.5 rounded-lg bg-bol-cyan/15 hover:bg-bol-cyan/25 border border-bol-cyan/40 text-[11px] font-bold text-bol-cyan flex items-center justify-center gap-1"><i data-lucide="download" class="w-3.5 h-3.5"></i>Instalar app</button>
            </div>`;
        TTSync.setStatus('ok');
        window.TTPWA?.refresh();
    }

    // -----------------------------------------------------------------------
    // Modal genérico
    // -----------------------------------------------------------------------
    function ensureModal() {
        let modal = document.getElementById('tt-admin-modal');
        if (modal) return modal;
        modal = document.createElement('div');
        modal.id = 'tt-admin-modal';
        modal.className = 'fixed inset-0 z-50 hidden items-center justify-center bg-black/80 backdrop-blur-sm p-4';
        modal.innerHTML = `
            <div class="bg-bol-surface border border-bol-border rounded-2xl w-full max-w-3xl shadow-2xl">
                <div class="flex items-center justify-between px-6 py-4 border-b border-bol-border">
                    <h3 id="tt-admin-title" class="text-base font-extrabold text-white"></h3>
                    <button onclick="TTUI.close()" class="p-1.5 rounded-lg hover:bg-bol-hover text-bol-muted"><i data-lucide="x" class="w-5 h-5"></i></button>
                </div>
                <div id="tt-admin-body" class="p-6 max-h-[80vh] overflow-y-auto text-sm"></div>
            </div>`;
        document.body.appendChild(modal);
        return modal;
    }

    function open(title, html) {
        const modal = ensureModal();
        document.getElementById('tt-admin-title').textContent = title;
        document.getElementById('tt-admin-body').innerHTML = html;
        modal.classList.remove('hidden');
        modal.classList.add('flex');
        if (window.lucide) lucide.createIcons();
    }

    function close() {
        const modal = document.getElementById('tt-admin-modal');
        if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
    }

    const inputCls = 'w-full px-3 py-2 rounded-lg bg-bol-black border border-bol-border text-white text-sm focus:border-bol-cyan outline-none';

    // -----------------------------------------------------------------------
    // Troca de senha
    // -----------------------------------------------------------------------
    function openPassword() {
        open('Trocar minha senha', `
            <form onsubmit="TTUI.submitPassword(event)" class="space-y-3 max-w-sm">
                <label class="block text-xs text-bol-muted">Senha atual<input type="password" name="current" required class="${inputCls} mt-1"></label>
                <label class="block text-xs text-bol-muted">Nova senha (mín. 6)<input type="password" name="next" minlength="6" required class="${inputCls} mt-1"></label>
                <button class="px-4 py-2 rounded-xl bg-bol-cyan hover:bg-bol-cyanHover text-white text-xs font-bold">Salvar nova senha</button>
            </form>`);
    }

    async function submitPassword(e) {
        e.preventDefault();
        const f = e.target;
        try {
            await TTSync.api('/api/me/password', { method: 'POST', body: { current: f.current.value, next: f.next.value } });
            close();
            toast('Senha alterada com sucesso!', 'success');
        } catch (err) {
            toast(err.message, 'warning');
        }
    }

    // -----------------------------------------------------------------------
    // Gestão de usuários e setores de acesso (admin)
    // -----------------------------------------------------------------------
    let users = [];
    let sectors = [];
    let adminTab = 'users';

    const btnPrimary = 'px-3 py-1.5 rounded-xl bg-bol-cyan hover:bg-bol-cyanHover text-white text-xs font-bold whitespace-nowrap';
    const btnGhost = 'px-2.5 py-1 rounded-lg bg-bol-card hover:bg-bol-hover border border-bol-border text-xs';
    const btnDanger = 'px-2.5 py-1 rounded-lg hover:bg-rose-500/15 text-rose-300 text-xs';

    function moduleNames(list) {
        return list.map(m => MODULE_LABELS[m]).filter(Boolean).join(', ');
    }

    function tabsHeader() {
        const tab = (key, label, count) => `
            <button onclick="TTUI.showAdminTab('${key}')" class="px-4 py-2 rounded-xl text-xs font-bold border ${adminTab === key ? 'bg-bol-cyan/15 border-bol-cyan/50 text-bol-cyan' : 'bg-bol-card border-bol-border text-bol-muted hover:text-white'}">
                ${label}${count === undefined ? '' : ` <span class="opacity-70">(${count})</span>`}
            </button>`;
        return `<div class="flex flex-wrap gap-2 mb-5">${tab('users', 'Usuários', users.length)}${tab('sectors', 'Setores de acesso', sectors.length)}${tab('system', 'Sistema')}</div>`;
    }

    function renderUsers() {
        const rows = users.map(u => {
            let access;
            if (u.isAdmin) {
                access = '<span class="text-bol-gold font-bold">Administrador (tudo)</span>';
            } else {
                const extras = u.extraModules.filter(m => !u.sectorModules.includes(m));
                access = `${u.sectorName ? `<span class="text-bol-cyan font-semibold">${esc(u.sectorName)}</span>` : '<span class="text-bol-muted">Sem setor</span>'}
                    ${extras.length ? `<span class="text-emerald-400"> + ${esc(moduleNames(extras))}</span>` : ''}
                    ${u.modules.length ? '' : '<p class="text-rose-300">Nenhum módulo liberado</p>'}`;
            }
            return `
            <tr class="border-b border-bol-border/60 align-top">
                <td class="py-2.5 pr-3"><p class="font-bold text-white">${esc(u.name)}</p><p class="text-[11px] text-bol-muted">@${esc(u.username)}</p></td>
                <td class="py-2.5 pr-3 text-xs">${access}</td>
                <td class="py-2.5 pr-3 text-xs">${u.active ? '<span class="text-emerald-400">Ativo</span>' : '<span class="text-rose-400">Bloqueado</span>'}</td>
                <td class="py-2.5 text-right whitespace-nowrap">
                    <button onclick="TTUI.editUser(${u.id})" class="${btnGhost}">Editar</button>
                    ${u.id !== TTSync.user.id ? `<button onclick="TTUI.deleteUser(${u.id})" class="${btnDanger}">Excluir</button>` : ''}
                </td>
            </tr>`;
        }).join('');
        open('Usuários e permissões', `
            ${tabsHeader()}
            <div class="flex items-center justify-between gap-4 mb-4">
                <p class="text-xs text-bol-muted">O usuário acessa os módulos do <b class="text-slate-300">setor</b> dele + os <b class="text-emerald-400">extras</b> liberados individualmente. Administradores acessam tudo.</p>
                <button onclick="TTUI.editUser(null)" class="${btnPrimary}">+ Novo usuário</button>
            </div>
            <table class="w-full text-left"><tbody>${rows}</tbody></table>`);
    }

    function renderSectors() {
        const rows = sectors.map(s => `
            <tr class="border-b border-bol-border/60 align-top">
                <td class="py-2.5 pr-3"><p class="font-bold text-white">${esc(s.name)}</p><p class="text-[11px] text-bol-muted">${s.userCount} usuário(s)</p></td>
                <td class="py-2.5 pr-3 text-xs text-slate-300">${esc(moduleNames(s.modules)) || '<span class="text-rose-300">Nenhum módulo</span>'}</td>
                <td class="py-2.5 text-right whitespace-nowrap">
                    <button onclick="TTUI.editSector(${s.id})" class="${btnGhost}">Editar</button>
                    <button onclick="TTUI.deleteSector(${s.id})" class="${btnDanger}">Excluir</button>
                </td>
            </tr>`).join('');
        open('Usuários e permissões', `
            ${tabsHeader()}
            <div class="flex items-center justify-between gap-4 mb-4">
                <p class="text-xs text-bol-muted">Defina quais módulos cada setor acessa. Ao mudar um setor, todos os usuários dele são afetados.</p>
                <button onclick="TTUI.editSector(null)" class="${btnPrimary}">+ Novo setor</button>
            </div>
            ${sectors.length ? `<table class="w-full text-left"><tbody>${rows}</tbody></table>` : '<p class="text-sm text-bol-muted py-6 text-center">Nenhum setor criado ainda. Ex.: Atendimento, Produção, Financeiro.</p>'}`);
    }

    function showAdminTab(tab) {
        adminTab = tab;
        if (tab === 'system') { renderSystem(); if (!sysInfo) loadSystem(false); return; }
        tab === 'sectors' ? renderSectors() : renderUsers();
    }

    function setData(r) {
        if (r.users) users = r.users;
        if (r.sectors) sectors = r.sectors;
    }

    async function openUsers() {
        try {
            setData(await TTSync.api('/api/admin/users'));
            showAdminTab(adminTab);
        } catch (err) {
            toast(err.message, 'warning');
        }
    }

    // --- Setor ---
    function editSector(id) {
        const s = sectors.find(x => x.id === id) || { id: null, name: '', modules: [] };
        const isNew = s.id === null;
        open(isNew ? 'Novo setor de acesso' : `Editar setor ${s.name}`, `
            <form onsubmit="TTUI.submitSector(event, ${isNew ? 'null' : s.id})" class="space-y-4">
                <label class="block text-xs text-bol-muted max-w-sm">Nome do setor<input name="name" value="${esc(s.name)}" required placeholder="Ex.: Atendimento" class="${inputCls} mt-1"></label>
                <fieldset class="border border-bol-border rounded-xl p-4">
                    <legend class="px-2 text-xs font-bold text-bol-gold">Módulos que este setor acessa</legend>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        ${Object.entries(MODULE_LABELS).map(([k, label]) => `
                            <label class="flex items-center gap-2 text-xs text-slate-200">
                                <input type="checkbox" name="modules" value="${k}" ${s.modules.includes(k) ? 'checked' : ''} class="accent-cyan-500"> ${esc(label)}
                            </label>`).join('')}
                    </div>
                </fieldset>
                <div class="flex gap-2">
                    <button class="px-4 py-2 rounded-xl bg-bol-cyan hover:bg-bol-cyanHover text-white text-xs font-bold">Salvar</button>
                    <button type="button" onclick="TTUI.showAdminTab('sectors')" class="px-4 py-2 rounded-xl bg-bol-card border border-bol-border text-xs">Voltar</button>
                </div>
            </form>`);
    }

    async function submitSector(e, id) {
        e.preventDefault();
        const f = e.target;
        const body = { name: f.name.value, modules: [...f.querySelectorAll('input[name="modules"]:checked')].map(i => i.value) };
        try {
            setData(id === null
                ? await TTSync.api('/api/admin/sectors', { method: 'POST', body })
                : await TTSync.api(`/api/admin/sectors/${id}`, { method: 'PUT', body }));
            toast('Setor salvo! Usuários conectados veem a mudança ao recarregar a página.', 'success');
            showAdminTab('sectors');
        } catch (err) {
            toast(err.message, 'warning');
        }
    }

    async function deleteSector(id) {
        const s = sectors.find(x => x.id === id);
        if (!s) return;
        const msg = s.userCount
            ? `Excluir o setor ${s.name}? Os ${s.userCount} usuário(s) dele ficarão sem setor (mantêm só os acessos extras).`
            : `Excluir o setor ${s.name}?`;
        if (!confirm(msg)) return;
        try {
            setData(await TTSync.api(`/api/admin/sectors/${id}`, { method: 'DELETE' }));
            showAdminTab('sectors');
        } catch (err) {
            toast(err.message, 'warning');
        }
    }

    // --- Usuário ---
    // Módulos do setor aparecem marcados e travados; os demais podem ser liberados como extra.
    function renderUserModules() {
        const form = document.querySelector('#tt-admin-body form');
        if (!form) return;
        const sector = sectors.find(s => String(s.id) === form.sectorId.value);
        const fromSector = sector ? sector.modules : [];
        form.querySelectorAll('input[name="modules"]').forEach(cb => {
            const inSector = fromSector.includes(cb.value);
            if (inSector) {
                if (!cb.disabled) cb.dataset.extra = cb.checked ? '1' : '';
                cb.checked = true;
                cb.disabled = true;
            } else if (cb.disabled) {
                cb.disabled = false;
                cb.checked = cb.dataset.extra === '1';
            }
            const tag = cb.parentElement.querySelector('.tt-origin');
            tag.textContent = inSector ? 'pelo setor' : (cb.checked ? 'extra' : '');
            tag.className = `tt-origin ml-auto text-[10px] font-bold ${inSector ? 'text-bol-cyan' : 'text-emerald-400'}`;
        });
    }

    function editUser(id) {
        const u = users.find(x => x.id === id) || { id: null, username: '', name: '', isAdmin: false, active: true, sectorId: null, extraModules: [] };
        const isNew = u.id === null;
        open(isNew ? 'Novo usuário' : `Editar ${u.name}`, `
            <form onsubmit="TTUI.submitUser(event, ${isNew ? 'null' : u.id})" class="space-y-4">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label class="block text-xs text-bol-muted">Nome<input name="name" value="${esc(u.name)}" required class="${inputCls} mt-1"></label>
                    <label class="block text-xs text-bol-muted">Usuário (login)<input name="username" value="${esc(u.username)}" ${isNew ? 'required' : 'disabled'} pattern="[a-zA-Z0-9._\-]{3,32}" class="${inputCls} mt-1"></label>
                    <label class="block text-xs text-bol-muted">${isNew ? 'Senha (mín. 6)' : 'Nova senha (deixe vazio p/ manter)'}<input type="password" name="password" ${isNew ? 'required' : ''} minlength="6" autocomplete="new-password" class="${inputCls} mt-1"></label>
                    <label class="block text-xs text-bol-muted">Setor
                        <select name="sectorId" onchange="TTUI.renderUserModules()" class="${inputCls} mt-1">
                            <option value="">— Sem setor —</option>
                            ${sectors.map(s => `<option value="${s.id}" ${u.sectorId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
                        </select>
                    </label>
                </div>
                <div class="flex flex-wrap gap-5">
                    <label class="flex items-center gap-2 text-xs text-slate-200"><input type="checkbox" name="isAdmin" ${u.isAdmin ? 'checked' : ''} onchange="TTUI.toggleAdminBox(this)" class="accent-amber-500"> Administrador (acesso total)</label>
                    <label class="flex items-center gap-2 text-xs text-slate-200"><input type="checkbox" name="active" ${u.active ? 'checked' : ''} class="accent-emerald-500"> Ativo (pode entrar)</label>
                </div>
                <fieldset id="tt-modules-box" class="border border-bol-border rounded-xl p-4 ${u.isAdmin ? 'opacity-50 pointer-events-none' : ''}">
                    <legend class="px-2 text-xs font-bold text-bol-gold">Módulos — marque os acessos extras além do setor</legend>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        ${Object.entries(MODULE_LABELS).map(([k, label]) => `
                            <label class="flex items-center gap-2 text-xs text-slate-200">
                                <input type="checkbox" name="modules" value="${k}" ${u.extraModules.includes(k) ? 'checked' : ''} onchange="TTUI.renderUserModules()" class="accent-emerald-500">
                                ${esc(label)}<span class="tt-origin"></span>
                            </label>`).join('')}
                    </div>
                    ${sectors.length ? '' : '<p class="text-[11px] text-bol-muted mt-3">Dica: crie setores na aba "Setores de acesso" para não precisar marcar módulo por módulo.</p>'}
                </fieldset>
                <div class="flex gap-2">
                    <button class="px-4 py-2 rounded-xl bg-bol-cyan hover:bg-bol-cyanHover text-white text-xs font-bold">Salvar</button>
                    <button type="button" onclick="TTUI.showAdminTab('users')" class="px-4 py-2 rounded-xl bg-bol-card border border-bol-border text-xs">Voltar</button>
                </div>
            </form>`);
        renderUserModules();
    }

    function toggleAdminBox(cb) {
        const box = document.getElementById('tt-modules-box');
        box.classList.toggle('opacity-50', cb.checked);
        box.classList.toggle('pointer-events-none', cb.checked);
    }

    async function submitUser(e, id) {
        e.preventDefault();
        const f = e.target;
        const body = {
            name: f.name.value,
            isAdmin: f.isAdmin.checked,
            active: f.active.checked,
            sectorId: f.sectorId.value ? Number(f.sectorId.value) : null,
            // Só os extras: módulos travados (vindos do setor) não são gravados no usuário.
            modules: [...f.querySelectorAll('input[name="modules"]:checked:not(:disabled)')].map(i => i.value)
        };
        if (f.password.value) body.password = f.password.value;
        try {
            if (id === null) {
                body.username = f.username.value;
                setData(await TTSync.api('/api/admin/users', { method: 'POST', body }));
            } else {
                setData(await TTSync.api(`/api/admin/users/${id}`, { method: 'PUT', body }));
            }
            toast('Usuário salvo!', 'success');
            showAdminTab('users');
        } catch (err) {
            toast(err.message, 'warning');
        }
    }

    async function deleteUser(id) {
        const u = users.find(x => x.id === id);
        if (!u || !confirm(`Excluir o usuário ${u.name}? Essa ação não pode ser desfeita.`)) return;
        try {
            setData(await TTSync.api(`/api/admin/users/${id}`, { method: 'DELETE' }));
            showAdminTab('users');
        } catch (err) {
            toast(err.message, 'warning');
        }
    }


    // -----------------------------------------------------------------------
    // Sistema: versão, atualizações e reinício pelo site
    // -----------------------------------------------------------------------
    let sysInfo = null;
    let sysChecking = false;

    function fmtDate(iso) {
        const d = new Date(iso);
        return isNaN(d) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    }

    function renderSystem() {
        const i = sysInfo;
        let body;
        if (!i) {
            body = '<p class="text-sm text-bol-muted py-6 text-center">Carregando...</p>';
        } else {
            const pending = i.pending;
            const updates = sysChecking
                ? '<p class="text-xs text-bol-muted">Verificando no GitHub...</p>'
                : pending === null
                    ? '<p class="text-xs text-bol-muted">Clique em "Verificar atualizações" para ver se há versão nova.</p>'
                    : pending.length
                        ? `<p class="text-xs font-bold text-emerald-400 mb-1">${pending.length} atualização(ões) disponível(is):</p>
                           <ul class="text-xs text-slate-300 space-y-0.5 max-h-40 overflow-y-auto">${pending.map(c => `<li>• ${esc(c.subject)} <span class="text-bol-muted">(${esc(fmtDate(c.date))})</span></li>`).join('')}</ul>`
                        : '<p class="text-xs text-emerald-400 font-semibold">O sistema já está na versão mais recente.</p>';
            body = `
                <div class="space-y-4">
                    <div class="bg-bol-card border border-bol-border rounded-xl p-4 space-y-1 text-xs">
                        <p><span class="text-bol-muted">Versão instalada:</span> <b class="text-white">${i.version ? `${esc(i.version.subject)}` : '—'}</b></p>
                        ${i.version ? `<p class="text-bol-muted">Código ${esc(i.version.hash)} · ${esc(fmtDate(i.version.date))}</p>` : ''}
                        <p><span class="text-bol-muted">Ligado desde:</span> <span class="text-slate-200">${esc(fmtDate(new Date(i.startedAt).toISOString()))}</span></p>
                    </div>
                    ${i.warning ? `<p class="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">${esc(i.warning)}</p>` : ''}
                    <div class="bg-bol-card border border-bol-border rounded-xl p-4 space-y-2">
                        <div class="flex items-center justify-between gap-3">
                            <p class="text-sm font-bold text-white">Atualizações</p>
                            <button onclick="TTUI.checkUpdates()" ${sysChecking ? 'disabled' : ''} class="${btnGhost} disabled:opacity-50">Verificar atualizações</button>
                        </div>
                        ${updates}
                    </div>
                    <div class="bg-bol-card border border-bol-border rounded-xl p-4 space-y-2">
                        <p class="text-sm font-bold text-white">Atualizar e reiniciar</p>
                        <p class="text-xs text-bol-muted">Baixa a versão mais nova (se houver) e reinicia o sistema no PC da loja. Leva poucos segundos; quem estiver usando só precisa esperar a tela voltar. Nada do que foi salvo se perde.</p>
                        ${i.supervised
                            ? `<button onclick="TTUI.restartSystem()" class="${btnPrimary}">Atualizar e reiniciar agora</button>`
                            : '<p class="text-xs text-amber-300">Para liberar este botão, feche o sistema no PC da loja (S + Enter na janela) e abra de novo pelo INICIAR.bat. Só é preciso fazer isso uma vez.</p>'}
                    </div>
                </div>`;
        }
        open('Usuários e permissões', tabsHeader() + body);
    }

    async function loadSystem(check) {
        try {
            if (check) { sysChecking = true; if (adminTab === 'system') renderSystem(); }
            sysInfo = await TTSync.api('/api/admin/system' + (check ? '?check=1' : ''));
        } catch (err) {
            toast(err.message, 'warning');
        } finally {
            sysChecking = false;
            if (adminTab === 'system' && document.getElementById('tt-admin-modal')?.classList.contains('flex')) renderSystem();
        }
    }

    function checkUpdates() { return loadSystem(true); }

    // Atalho do quadro do usuário: abre direto a aba Sistema e já verifica.
    async function openSystem() {
        adminTab = 'system';
        try {
            setData(await TTSync.api('/api/admin/users'));
        } catch (err) {
            return toast(err.message, 'warning');
        }
        renderSystem();
        loadSystem(true);
    }

    function restartOverlay(text) {
        let el = document.getElementById('tt-restart-overlay');
        if (!el) {
            el = document.createElement('div');
            el.id = 'tt-restart-overlay';
            el.className = 'fixed inset-0 z-[60] flex items-center justify-center bg-black/85 backdrop-blur-sm p-6';
            document.body.appendChild(el);
        }
        el.innerHTML = `<div class="bg-bol-surface border border-bol-border rounded-2xl p-6 max-w-sm w-full text-center space-y-3">
            <div class="mx-auto w-10 h-10 rounded-full border-4 border-bol-cyan/30 border-t-bol-cyan animate-spin"></div>
            <p class="text-sm font-bold text-white">${esc(text)}</p>
            <p id="tt-restart-sub" class="text-xs text-bol-muted">A tela volta sozinha quando o sistema estiver pronto.</p>
        </div>`;
    }

    async function restartSystem() {
        if (!confirm('Atualizar e reiniciar o sistema agora?\n\nQuem estiver usando vai ver uma tela de espera por alguns segundos.')) return;
        restartOverlay('Baixando atualização e reiniciando...');
        let r;
        try {
            r = await TTSync.api('/api/admin/system/restart', { method: 'POST' });
        } catch (err) {
            document.getElementById('tt-restart-overlay')?.remove();
            return toast(err.message, 'warning');
        }
        restartOverlay(r.update?.changed ? 'Versão nova baixada. Reiniciando...' : 'Reiniciando o sistema...');
        if (r.update?.error) document.getElementById('tt-restart-sub').textContent = r.update.error;
        const oldStart = r.startedAt;
        const deadline = Date.now() + 120000;
        await new Promise(res => setTimeout(res, 2500));
        while (Date.now() < deadline) {
            try {
                const res = await fetch('/api/admin/system', { credentials: 'same-origin', cache: 'no-store', headers: { 'X-Requested-With': 'TTSync' } });
                if (res.ok) {
                    const info = await res.json();
                    if (info.startedAt !== oldStart) { location.reload(); return; }
                }
            } catch { /* servidor ainda reiniciando */ }
            await new Promise(res => setTimeout(res, 2000));
        }
        document.getElementById('tt-restart-sub').textContent = 'Está demorando mais que o normal. Aguarde mais um pouco e atualize a página (F5). Se não voltar, confira o PC da loja.';
    }

    window.TTUI = {
        canAccess, firstAllowedTab, applyPermissions, renderUserBox,
        openUsers, showAdminTab, editUser, submitUser, deleteUser, toggleAdminBox, renderUserModules,
        editSector, submitSector, deleteSector,
        openPassword, submitPassword, close,
        checkUpdates, restartSystem, openSystem
    };
})();
