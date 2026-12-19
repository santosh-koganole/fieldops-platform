import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * In development the API runs on the same PC as the Expo dev server, whose address the app already
 * knows because it was loaded from there. That makes real phones work without typing in an IP.
 */
function devApiHost(): string {
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  if (host && /^\d+(\.\d+){3}$/.test(host) && host !== '127.0.0.1') return host;
  // The Android emulator reaches the PC as 10.0.2.2; the iOS simulator shares the Mac's localhost.
  return Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
}

/**
 * Expo inlines EXPO_PUBLIC_* variables at bundle time (from the shell or a .env file).
 * Set EXPO_PUBLIC_API_URL to use any other server, e.g. in production or with `expo start --tunnel`.
 */
const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? `http://${devApiHost()}:4000/api/v1`;

export const config = {
  apiUrl,
  /** For server-relative URLs such as /uploads/<file>.jpg. (RN's URL polyfill lacks .origin, so strip the path.) */
  serverOrigin: apiUrl.replace(/\/api\/v1\/?$/, ''),
} as const;
