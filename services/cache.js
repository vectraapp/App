/**
 * Saved server responses. A screen shows what is saved straight away, then
 * refreshes it in the background only when it is older than maxAgeMs.
 * Requests for the same data share one fetch, and saved data is kept on the phone.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from './api';

const PREFIX = 'cache:v1:';
const DEFAULT_MAX_AGE_MS = 10 * 60 * 1000;
const memory = new Map();   // key -> { body, at }
const inFlight = new Map(); // key -> Promise

async function readEntry(key) {
  if (memory.has(key)) return memory.get(key);
  try {
    const raw = await AsyncStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    memory.set(key, entry);
    return entry;
  } catch {
    return null;
  }
}

async function writeEntry(key, body) {
  const entry = { body, at: Date.now() };
  memory.set(key, entry);
  AsyncStorage.setItem(PREFIX + key, JSON.stringify(entry)).catch(() => {});
}

function fetchFresh(key, path) {
  if (inFlight.has(key)) return inFlight.get(key);
  const request = api.get(path)
    .then(async (body) => {
      await writeEntry(key, body);
      return body;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}

/**
 * Returns the saved response if there is one (refreshing it quietly when it is old),
 * otherwise fetches it once and saves it.
 */
export async function cachedGet(key, path, { maxAgeMs = DEFAULT_MAX_AGE_MS } = {}) {
  const entry = await readEntry(key);
  if (entry) {
    if (Date.now() - entry.at > maxAgeMs) {
      fetchFresh(key, path).catch(() => {});
    }
    return entry.body;
  }
  return fetchFresh(key, path);
}

/** Loads data into the saved copy without waiting for it. Failures are ignored. */
export function prefetch(key, path, options) {
  return cachedGet(key, path, options).catch(() => null);
}

/** Removes everything saved for this phone, e.g. on sign-out. */
export async function clearCache() {
  memory.clear();
  try {
    const keys = await AsyncStorage.getAllKeys();
    await AsyncStorage.multiRemove(keys.filter((k) => k.startsWith(PREFIX)));
  } catch {
    // nothing to clear
  }
}
