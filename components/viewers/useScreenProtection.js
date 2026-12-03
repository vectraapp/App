import { useEffect } from 'react';
import { Alert, Platform } from 'react-native';
import {
  preventScreenCaptureAsync,
  allowScreenCaptureAsync,
  enableAppSwitcherProtectionAsync,
  disableAppSwitcherProtectionAsync,
  addScreenshotListener,
  removeScreenshotListener,
} from 'expo-screen-capture';

/**
 * Blocks screenshots and screen recording while `active` is true.
 *   - Android: FLAG_SECURE, so screenshots come out black and the app preview is hidden.
 *   - iOS: screenshots cannot be blocked. We blur the app switcher preview and
 *     warn the user when a screenshot is taken.
 */
export default function useScreenProtection(active, key = 'private-content') {
  useEffect(() => {
    if (!active) return;

    preventScreenCaptureAsync(key).catch(() => {});

    if (Platform.OS !== 'ios') {
      return () => {
        allowScreenCaptureAsync(key).catch(() => {});
      };
    }

    enableAppSwitcherProtectionAsync().catch(() => {});
    const subscription = addScreenshotListener(() => {
      Alert.alert(
        'Screenshots not allowed',
        'Past questions can only be viewed in Vectra and cannot be captured.'
      );
    });

    return () => {
      allowScreenCaptureAsync(key).catch(() => {});
      disableAppSwitcherProtectionAsync().catch(() => {});
      removeScreenshotListener(subscription);
    };
  }, [active, key]);
}
