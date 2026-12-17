import { Platform } from 'react-native';

/**
 * Expo inlines EXPO_PUBLIC_* variables at bundle time (from the shell or a .env file).
 * Defaults: the Android emulator reaches the PC as 10.0.2.2; the iOS simulator shares the Mac's localhost.
 * On a real phone set EXPO_PUBLIC_API_URL=http://<your PC's LAN IP>:4000/api/v1.
 */
const defaultApiUrl = Platform.OS === 'android' ? 'http://10.0.2.2:4000/api/v1' : 'http://localhost:4000/api/v1';

const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? defaultApiUrl;

export const config = {
  apiUrl,
  /** For server-relative URLs such as /uploads/<file>.jpg. (RN's URL polyfill lacks .origin, so strip the path.) */
  serverOrigin: apiUrl.replace(/\/api\/v1\/?$/, ''),
} as const;
