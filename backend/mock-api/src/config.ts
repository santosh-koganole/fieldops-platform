import path from 'node:path';

// Node 21.7+ built-in .env loader: no dotenv dependency. The file is optional.
try {
  process.loadEnvFile();
} catch {
  /* no .env: fall back to defaults */
}

if (process.env.NODE_ENV === 'production' && !process.env.TOKEN_SECRET) {
  throw new Error('TOKEN_SECRET must be set in production');
}

const dataDir = process.env.DATA_DIR ?? path.resolve(__dirname, '../data');

export const config = {
  port: Number(process.env.PORT ?? 4000),
  // 0.0.0.0 so the Android emulator (10.0.2.2) and phones on your Wi-Fi can reach it.
  host: process.env.HOST ?? '0.0.0.0',
  tokenSecret: process.env.TOKEN_SECRET ?? 'dev-only-secret-change-me',
  tokenTtlSeconds: Number(process.env.TOKEN_TTL_SECONDS ?? 60 * 60 * 8),
  dataDir,
  uploadsDir: path.join(dataDir, 'uploads'),
} as const;