/* Puts the site chat on welcome.html once the browser is idle. Only that page loads this file, so the chat can
   never appear in the app or over a workout. An external module: the Content-Security-Policy blocks inline scripts. */
const root = document.documentElement;
const phoneDark = matchMedia('(prefers-color-scheme: dark)');
// landing.css follows the phone unless a theme was picked in the app (data-theme); the chat reads this class.
const theme = () => root.classList.toggle('chat-dark', root.dataset.theme ? root.dataset.theme === 'dark' : phoneDark.matches);

async function start() {
  try {
    const [{ mountSiteChat }, { default: config }] = await Promise.all([import('./site-chat.js'), import('./chat.config.js')]);
    theme();
    phoneDark.addEventListener('change', theme);
    // the shared chat only turns an address that starts with / into a link; here it may be /formpilot/privacy.html
    const chat = mountSiteChat({ ...config, privacyUrl: new URL(config.privacyUrl, document.baseURI).pathname });
    // a link to a part of this page: on a phone the open chat would cover it
    addEventListener('hashchange', () => { if (matchMedia('(max-width: 560px)').matches) chat.close(); });
  } catch (e) { /* the page works without the chat */ }
}
if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 4000 });
else setTimeout(start, 1500);
