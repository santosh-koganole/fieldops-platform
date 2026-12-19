const apiUrl: string = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';

export const config = {
  apiUrl,
  /** For server-relative URLs such as /uploads/<file>.jpg. */
  serverOrigin: new URL(apiUrl).origin,
} as const;
