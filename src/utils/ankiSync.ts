import type { Card } from 'ts-fsrs';
import type { ArchiveItem } from '../types';
import { ensureAnkiCardDates } from './ankiUtils';
import { fromBase64Utf8, toBase64Utf8, type GitHubSyncConfig } from './githubSync';

/**
 * Anki progress sync (phone <-> PC) through a small separate file next to the data file on GitHub.
 * The phone writes only this file, never the main data file, so it cannot overwrite the archive.
 * For every card the most recently studied (or reset) version wins.
 */
const ANKI_PROGRESS_FILE_NAME = 'anki-ilerleme.json';
const MAX_ATTEMPTS = 3;

export type AnkiCardMap = Record<string, Card>;

/** The token cannot write to the repo (or is invalid): retrying will not help, the user must fix it. */
export class AnkiSyncPermissionError extends Error {}

/**
 * When the card was last changed: last study, or for a never studied / reset card its creation time (due).
 * Times in the future come from the Anki time simulator and count as "unknown" so they can never win.
 */
export function getAnkiCardStamp(card?: Card | null, now: number = Date.now()): number {
  if (!card) return 0;
  const raw = card.last_review || (card.state === 0 ? card.due : undefined);
  const time = raw ? new Date(raw).getTime() : 0;
  if (!Number.isFinite(time) || time > now + 10 * 60 * 1000) return 0;
  return time;
}

/** Returns `candidate` only if it is newer than `current`; otherwise keeps `current`. */
export function pickNewerAnkiCard(current?: Card | null, candidate?: Card | null): Card | undefined {
  const winner = getAnkiCardStamp(candidate) > getAnkiCardStamp(current) ? candidate : current || candidate;
  return ensureAnkiCardDates(winner);
}

/** Applies newer progress to the items. Returns the same array if nothing changed. */
export function applyNewerAnkiCards(items: ArchiveItem[], cards: AnkiCardMap): ArchiveItem[] {
  let changed = false;
  const result = items.map((item) => {
    const incoming = cards[item.id];
    if (!item.anki || !incoming || getAnkiCardStamp(incoming) <= getAnkiCardStamp(item.ankiCard)) return item;
    changed = true;
    return { ...item, ankiCard: ensureAnkiCardDates(incoming) };
  });
  return changed ? result : items;
}

/** Adds local progress that is newer than the file. Never studied cards are not added. */
export function collectNewerAnkiCards(items: ArchiveItem[], remote: AnkiCardMap): AnkiCardMap | null {
  const merged: AnkiCardMap = { ...remote };
  let changed = false;
  for (const item of items) {
    if (!item.anki || !item.ankiCard) continue;
    if (!item.ankiCard.last_review && !remote[item.id]) continue;
    if (getAnkiCardStamp(item.ankiCard) <= getAnkiCardStamp(remote[item.id])) continue;
    merged[item.id] = item.ankiCard;
    changed = true;
  }
  return changed ? merged : null;
}

/**
 * Reads the progress file and, when `upload` is true, writes local progress that is newer.
 * Returns all known progress; the caller applies it with applyNewerAnkiCards.
 */
export async function syncAnkiProgress(
  config: GitHubSyncConfig,
  items: ArchiveItem[],
  upload: boolean
): Promise<AnkiCardMap> {
  const branch = config.branch || 'main';
  const folder = config.filePath.includes('/') ? config.filePath.slice(0, config.filePath.lastIndexOf('/') + 1) : '';
  const url = `https://api.github.com/repos/${config.owner}/${config.repo}/contents/${folder}${ANKI_PROGRESS_FILE_NAME}`;
  const headers = {
    Authorization: `Bearer ${config.token}`,
    Accept: 'application/vnd.github.v3+json',
  };

  for (let attempt = 1; ; attempt++) {
    const getRes = await fetch(`${url}?ref=${encodeURIComponent(branch)}&_nocache=${Date.now()}`, { headers });
    if (getRes.status === 401) throw new AnkiSyncPermissionError('GitHub token geçersiz veya süresi dolmuş.');
    // 404: the file does not exist yet (first use)
    if (!getRes.ok && getRes.status !== 404) throw new Error(`Anki ilerlemesi okunamadı (${getRes.status})`);

    let sha: string | undefined;
    let remote: AnkiCardMap = {};
    if (getRes.ok) {
      const file = await getRes.json();
      sha = file.sha;
      // An unreadable file throws here on purpose: it must not be replaced with partial progress
      const parsed = JSON.parse(fromBase64Utf8(file.content || ''));
      if (!parsed || typeof parsed.cards !== 'object' || !parsed.cards) throw new Error('Anki ilerleme dosyası bozuk.');
      remote = parsed.cards;
    }

    const merged = upload ? collectNewerAnkiCards(items, remote) : null;
    if (!merged) return remote;

    const putRes = await fetch(url, {
      method: 'PUT',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Anki ilerlemesi [skip ci]',
        content: toBase64Utf8(JSON.stringify({ version: 1, cards: merged }, null, 2)),
        branch,
        sha,
      }),
    });
    if (putRes.ok) return merged;

    // 409/422: the file changed in between, read it again and merge
    if ((putRes.status === 409 || putRes.status === 422) && attempt < MAX_ATTEMPTS) continue;

    const detail = await putRes.json().then((j) => String(j?.message || '')).catch(() => '');
    if (putRes.status === 401 || putRes.status === 404 || (putRes.status === 403 && !/rate limit/i.test(detail))) {
      throw new AnkiSyncPermissionError('Bu cihazdaki GitHub anahtarının (token) yazma izni yok.');
    }
    throw new Error(`Anki ilerlemesi gönderilemedi (${putRes.status}) ${detail}`);
  }
}
