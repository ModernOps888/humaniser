/**
 * History Manager - Manages humanisation history in localStorage with bounded per-entry caps and quota recovery.
 */

const STORAGE_KEY = 'humaniser_history';
const MAX_ENTRIES = 20;
const MAX_ENTRY_CHARS = 50_000;

function capHistoryText(value) {
  const str = typeof value === 'string' ? value : String(value ?? '');
  if (str.length <= MAX_ENTRY_CHARS) return str;
  return str.slice(0, MAX_ENTRY_CHARS);
}

function isValidEntry(entry) {
  return (
    Boolean(entry) &&
    typeof entry === 'object' &&
    typeof entry.id === 'string' &&
    typeof entry.timestamp === 'number' &&
    Number.isFinite(entry.timestamp) &&
    typeof entry.originalText === 'string' &&
    typeof entry.humanisedText === 'string'
  );
}

function persistEntriesWithQuotaFallback(entries) {
  const list = entries.slice(0, MAX_ENTRIES);
  while (list.length > 0) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      return true;
    } catch {
      list.pop();
    }
  }
  return false;
}

/**
 * Saves a new entry to the history in localStorage.
 * @param {Object} data
 */
export function saveEntry({ originalText, humanisedText, originalScore, humanisedScore, mode, style }) {
  try {
    const entries = getEntries();

    const newEntry = {
      id: crypto.randomUUID(),
      timestamp: Date.now(),
      originalText: capHistoryText(originalText),
      humanisedText: capHistoryText(humanisedText),
      originalScore: Number(originalScore) || 0,
      humanisedScore: humanisedScore != null ? Number(humanisedScore) : null,
      mode: typeof mode === 'string' ? mode : 'Quick Fix',
      style: typeof style === 'string' ? style : 'chat',
    };

    entries.unshift(newEntry);
    if (entries.length > MAX_ENTRIES) {
      entries.length = MAX_ENTRIES;
    }

    persistEntriesWithQuotaFallback(entries);
  } catch (e) {
    console.error('Failed to save history entry:', e);
  }
}

/**
 * Retrieves all history entries, sorted newest first.
 */
export function getEntries() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];

    const entries = JSON.parse(raw);
    if (!Array.isArray(entries)) return [];

    return entries.filter(isValidEntry).sort((a, b) => b.timestamp - a.timestamp);
  } catch (e) {
    console.error('Failed to retrieve history entries:', e);
    return [];
  }
}

/**
 * Gets a specific entry by its ID.
 * @param {string} id
 */
export function getEntryById(id) {
  try {
    const entries = getEntries();
    return entries.find((entry) => entry.id === id) || null;
  } catch (e) {
    console.error(`Failed to get history entry with id ${id}:`, e);
    return null;
  }
}

/**
 * Deletes a specific entry by its ID.
 * @param {string} id
 */
export function deleteEntry(id) {
  try {
    const entries = getEntries();
    const filtered = entries.filter((entry) => entry.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
  } catch (e) {
    console.error(`Failed to delete history entry with id ${id}:`, e);
  }
}

/**
 * Clears all history entries.
 */
export function clearHistory() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (e) {
    console.error('Failed to clear history:', e);
  }
}
