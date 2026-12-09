import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from './api';

// A study session counts only after 10 minutes on one paper, and only once per paper per day.
const MIN_MINUTES = 10;

/** Call when a paper or material is opened. Returns the start time to pass to finishStudy. */
export function startStudy() {
  return Date.now();
}

/** Call when the paper closes. Logs a study session if the student stayed long enough. */
export async function finishStudy(startedAt, courseCode, paperKey) {
  const minutes = (Date.now() - startedAt) / 60000;
  if (!startedAt || minutes < MIN_MINUTES) return;
  const day = new Date().toISOString().slice(0, 10);
  const doneKey = `study_done:${day}:${paperKey}`;
  try {
    if (await AsyncStorage.getItem(doneKey)) return;
    await AsyncStorage.setItem(doneKey, '1');
  } catch {
    // storage failed: still log it, the server limits nothing here
  }
  api
    .post('/streaks/log-activity', { action_type: 'study_session', course_code: courseCode || null })
    .catch(() => {});
}
