'use strict';
// App instalável (PWA): registra o service worker e controla os botões "Instalar app"
// (qualquer elemento com o atributo data-install-app).
(function () {
    let deferred = null;
    const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    if ('serviceWorker' in navigator && window.isSecureContext) {
        addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
    }

    const canInstall = () => !standalone() && (!!deferred || isIOS);

    function refresh() {
        const show = canInstall();
        document.querySelectorAll('[data-install-app]').forEach((el) => el.classList.toggle('hidden', !show));
    }

    addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault(); // o app mostra o próprio botão
        deferred = e;
        refresh();
    });
    addEventListener('appinstalled', () => { deferred = null; refresh(); });
    document.addEventListener('DOMContentLoaded', refresh);

    async function install() {
        if (deferred) {
            const ev = deferred;
            deferred = null;
            ev.prompt();
            await ev.userChoice.catch(() => null);
            refresh();
            return;
        }
        if (isIOS) showIOSHelp();
    }

    // iPhone/iPad não têm instalação automática: mostra o passo a passo.
    function showIOSHelp() {
        if (document.getElementById('tt-ios-help')) return;
        const box = document.createElement('div');
        box.id = 'tt-ios-help';
        box.setAttribute('style', 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.7);display:flex;align-items:flex-end;justify-content:center;padding:16px;font-family:Inter,system-ui,sans-serif');
        box.innerHTML = `
            <div style="width:100%;max-width:380px;background:#18181c;border:1px solid #27272a;border-radius:18px;padding:22px;color:#f4f4f5">
                <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px">
                    <img src="/icons/icon-192.png" alt="" style="width:44px;height:44px;border-radius:11px">
                    <b style="font-size:16px">Instalar o Total Transfer</b>
                </div>
                <ol style="margin:0 0 18px;padding-left:20px;font-size:14px;line-height:1.7;color:#d4d4d8">
                    <li>No Safari, toque no botão <b>Compartilhar</b> (o quadrado com a seta para cima).</li>
                    <li>Role e toque em <b>Adicionar à Tela de Início</b>.</li>
                    <li>Toque em <b>Adicionar</b>.</li>
                </ol>
                <button type="button" style="width:100%;padding:12px;border:0;border-radius:12px;background:#0099ff;color:#fff;font-weight:800;font-size:14px">Entendi</button>
            </div>`;
        box.addEventListener('click', (e) => { if (e.target === box || e.target.tagName === 'BUTTON') box.remove(); });
        document.body.appendChild(box);
    }

    window.TTPWA = { install, refresh };
})();
