/** Enregistre le service worker (/sw.js) : appli installable, notifications push, mode hors ligne minimal. */
export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  const register = () => navigator.serviceWorker.register('/sw.js', { scope: '/' })
    .catch(err => console.warn('Service worker non enregistré', err));
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
