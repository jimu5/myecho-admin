import type ArticleLocalCache from '../articleEditCache';

interface DraftKeys { metadata: string; body: string }
const legacyKeys: DraftKeys = { metadata: 'articleEditCache', body: 'vditorvditor' };
const defaults: ArticleLocalCache = { status: 1, visibility: 1, type: 1, content_format: 'markdown' };

export function draftStorageKeys(name: string): DraftKeys | null {
  return name ? { metadata: 'articleEditCache:' + name, body: 'vditorvditor:' + name } : null;
}

function readDraft(keys: DraftKeys) {
  const stored = JSON.parse(localStorage.getItem(keys.metadata) || '{}');
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) throw new Error('草稿格式有误');
  const metadata: ArticleLocalCache = { ...defaults, ...stored };
  return { metadata, body: localStorage.getItem(keys.body) || '' };
}

export function currentDraft(keys: DraftKeys | null) {
  if (keys) {
    try { return readDraft(keys); } catch { /* Leave unreadable data in storage. */ }
  }
  return { metadata: defaults, body: '' };
}

export function clearCurrentDraft(keys: DraftKeys) {
  localStorage.removeItem(keys.metadata);
  localStorage.removeItem(keys.body);
}

export function hasUnconfirmedDraft(keys: DraftKeys | null) {
  try { return Boolean(keys && localStorage.getItem(keys.metadata + ':unconfirmed')); } catch { return false; }
}

export function recordUnconfirmedDraft(keys: DraftKeys | null, unconfirmed: boolean) {
  if (!keys) return;
  const key = keys.metadata + ':unconfirmed';
  try {
    if (unconfirmed) localStorage.setItem(key, '1');
    else localStorage.removeItem(key);
  } catch {
    // The open editor still tracks an uncertain request when storage is unavailable.
  }
}

export function hasLegacyDraft(keys: DraftKeys | null) {
  if (!keys) return false;
  try {
    return localStorage.getItem(keys.metadata) === null && localStorage.getItem(keys.body) === null
      && Boolean(localStorage.getItem(legacyKeys.metadata) || localStorage.getItem(legacyKeys.body));
  } catch {
    return false;
  }
}

export function recoverLegacyDraft(keys: DraftKeys) {
  if (!hasLegacyDraft(keys)) throw new Error('当前账号已有草稿，或旧版草稿已恢复');
  const draft = readDraft(legacyKeys);
  localStorage.setItem(keys.metadata, JSON.stringify(draft.metadata));
  try {
    localStorage.setItem(keys.body, draft.body);
  } catch (error) {
    localStorage.removeItem(keys.metadata);
    throw error;
  }
  localStorage.removeItem(legacyKeys.metadata);
  localStorage.removeItem(legacyKeys.body);
  return draft;
}
