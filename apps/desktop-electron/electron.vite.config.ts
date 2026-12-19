import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';
import { loadEnv, type Plugin } from 'vite';

/**
 * Injects a Content-Security-Policy <meta> tag.
 * Production builds get a strict policy. Dev also allows Vite's inline HMR script and websocket.
 */
function contentSecurityPolicy(apiOrigin: string): Plugin {
  return {
    name: 'fieldops-csp',
    transformIndexHtml(_html, ctx) {
      const dev = Boolean(ctx.server);
      const policy = [
        "default-src 'self'",
        `script-src 'self'${dev ? " 'unsafe-inline'" : ''}`,
        "style-src 'self' 'unsafe-inline'",
        `img-src 'self' data: ${apiOrigin} https://tile.openstreetmap.org`,
        `connect-src 'self' ${apiOrigin}${dev ? ' ws://localhost:*' : ''}`,
        "object-src 'none'",
        "base-uri 'none'",
      ].join('; ');
      return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: policy }, injectTo: 'head-prepend' }];
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const apiOrigin = new URL(env.VITE_API_URL ?? 'http://localhost:4000/api/v1').origin;

  return {
    // Defaults: src/main/index.ts -> out/main, src/preload/index.ts -> out/preload (CommonJS, required for sandboxed preloads)
    main: {},
    preload: {},
    // Default root: src/renderer (index.html) -> out/renderer
    renderer: {
      envPrefix: 'VITE_',
      plugins: [react(), contentSecurityPolicy(apiOrigin)],
    },
  };
});
