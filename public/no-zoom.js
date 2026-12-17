// Faz o sistema se comportar como aplicativo: sem zoom de pinça nem de toque duplo.
(() => {
    const css = document.createElement('style');
    css.textContent = 'html{touch-action:manipulation;-webkit-text-size-adjust:100%;text-size-adjust:100%}';
    document.head.appendChild(css);

    const stop = (e) => e.preventDefault();
    // O iPhone ignora user-scalable=no; a pinça é barrada por estes eventos.
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((t) => document.addEventListener(t, stop, { passive: false }));
    document.addEventListener('touchmove', (e) => {
        if (e.touches.length > 1 || (e.scale !== undefined && e.scale !== 1)) e.preventDefault();
    }, { passive: false });

    // No app instalado no PC, bloqueia Ctrl + roda do mouse e Ctrl +/-/0.
    const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    document.addEventListener('wheel', (e) => { if (e.ctrlKey && installed()) e.preventDefault(); }, { passive: false });
    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && ['+', '-', '=', '0'].includes(e.key) && installed()) e.preventDefault();
    });
})();
