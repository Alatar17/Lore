const LAST_RELOAD_KEY = 'lore_update_reload_at';
const TIMEOUT_MS = 1000;
const RELOAD_COOLDOWN_MS = 60_000;

const mainScriptName = (text: string) => text.match(/assets\/index-[\w-]+\.js/)?.[0];

/**
 * GitHub Pages lets the browser keep the old page for up to 10 minutes. Looks at the published page and
 * reloads once if it has a newer build. Must run before the app renders (no data read or written yet).
 * Returns true when a reload has started; a late, failed or offline check returns false.
 */
export async function reloadIfNewVersion(): Promise<boolean> {
  const controller = new AbortController();
  // Aborting also discards a late answer, so the page is never reloaded while the app is in use
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const current = mainScriptName(
      document.querySelector<HTMLScriptElement>('script[src*="assets/index-"]')?.src ?? '',
    );
    if (!current) return false;
    // The CDN may briefly mix old and new pages after a release: at most one reload per minute
    const lastReload = Number(sessionStorage.getItem(LAST_RELOAD_KEY)) || 0;
    if (Date.now() - lastReload < RELOAD_COOLDOWN_MS) return false;

    const response = await fetch(`./?yeni=${Date.now()}`, { cache: 'no-store', signal: controller.signal });
    if (!response.ok) return false;
    const published = mainScriptName(await response.text());
    if (!published || published === current || controller.signal.aborted) return false;

    sessionStorage.setItem(LAST_RELOAD_KEY, String(Date.now()));
    const url = new URL(window.location.href);
    url.searchParams.set('v', String(Date.now()));
    window.location.replace(url.href);
    return true;
  } catch {
    // Offline, too slow or storage blocked: continue with the current version
    return false;
  } finally {
    clearTimeout(timer);
  }
}
