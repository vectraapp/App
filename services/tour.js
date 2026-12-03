import AsyncStorage from '@react-native-async-storage/async-storage';

const tourKey = (userId) => `tour_done_${userId || 'anon'}`;

/** Marks the walkthrough as seen for this account on this phone. */
export async function markTourDone(userId) {
  await AsyncStorage.setItem(tourKey(userId), 'true').catch(() => {});
}

/**
 * Where a signed-in user goes next: the short walkthrough the first time, then My Courses.
 * The walkthrough shows once per account on each phone.
 */
export async function entryRoute(userId) {
  try {
    const done = await AsyncStorage.getItem(tourKey(userId));
    return done === 'true' ? '/(tabs)/my-courses' : '/(auth)/tour';
  } catch {
    return '/(tabs)/my-courses';
  }
}
