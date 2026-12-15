import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const configDir = dirname(fileURLToPath(import.meta.url));
const rootEnvDir = resolve(configDir, '../..');

export default defineConfig(({ mode }) => {
  // Read the same root .env file used by the API.
  const env = loadEnv(mode, rootEnvDir, '');
  const port = Number(env.VITE_PORT || 5035);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('VITE_PORT must be an integer between 1 and 65535.');
  }

  return {
    envDir: rootEnvDir,
    base: '/workspace/services/',
    plugins: [react()],
    server: { host: '0.0.0.0', port, strictPort: true },
    preview: { host: '0.0.0.0', port, strictPort: true },
  };
});
