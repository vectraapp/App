import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { api } from './api';

// Recordings and photo PDFs wait here until they are saved to the account.
// Each job keeps its progress, so a retry picks up where it stopped.
const QUEUE_KEY = 'sync_queue_v1';
const LOCAL_KEY = 'local_lectures';
const MAX_ATTEMPTS = 50;

async function readQueue() {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

async function writeQueue(queue) {
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

async function markLocalLectureSynced(localId, accountId) {
  const raw = await AsyncStorage.getItem(LOCAL_KEY);
  const list = raw ? JSON.parse(raw) : [];
  const next = list.map((l) => (l.id === localId ? { ...l, id: accountId, _synced: true } : l));
  await AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(next));
}

async function runJob(job) {
  if (!job.accountId) {
    const created = await api.createLecture(job.lecture);
    job.accountId = created.data.id;
  }
  if (!job.audioDone) {
    await api.uploadAudio(job.accountId, { uri: job.audioUri });
    job.audioDone = true;
  }
  if (job.pdfUri && !job.pdfDone) {
    await api.uploadLecturePdf(job.accountId, job.pdfUri);
    job.pdfDone = true;
  }
  await markLocalLectureSynced(job.localId, job.accountId);
}

let running = false;

/** Sends every waiting job, if the phone is online. Safe to call often. */
export async function processQueue() {
  if (running) return;
  const net = await NetInfo.fetch();
  if (!net.isConnected || net.isInternetReachable === false) return;

  running = true;
  try {
    const queue = await readQueue();
    for (const job of queue) {
      if (job.done || job.failed) continue;
      try {
        await runJob(job);
        job.done = true;
      } catch (err) {
        job.attempts = (job.attempts || 0) + 1;
        job.lastError = err.message;
        if (job.attempts >= MAX_ATTEMPTS) job.failed = true;
        await writeQueue(queue);
        break; // stop and try the rest later, in order
      }
      await writeQueue(queue);
    }
    await writeQueue(queue.filter((j) => !j.done));
  } finally {
    running = false;
  }
}

/** Adds a recording (and optional photo PDF) to the queue and tries to send it now. */
export async function enqueueLecture({ localId, lecture, audioUri, pdfUri }) {
  const queue = await readQueue();
  queue.push({ localId, lecture, audioUri, pdfUri: pdfUri || null, accountId: null, audioDone: false, pdfDone: false, attempts: 0 });
  await writeQueue(queue);
  processQueue().catch(() => {});
}

/** How many recordings are still waiting to be saved to the account. */
export async function pendingCount() {
  const queue = await readQueue();
  return queue.filter((j) => !j.done && !j.failed).length;
}

/** Start the queue on launch and whenever the phone reconnects. */
export function startQueueWatcher() {
  processQueue().catch(() => {});
  return NetInfo.addEventListener((state) => {
    if (state.isConnected && state.isInternetReachable !== false) processQueue().catch(() => {});
  });
}
