import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const port = Number(env.VITE_PORT || 4035);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('VITE_PORT must be an integer between 1 and 65535.');
  }

  return {
    plugins: [react()],
    base: '/workspace/business/',
    server: {
      host: '0.0.0.0',
      port,
      strictPort: true,
      // Workspace pages are served through the Website rewrite; HMR must connect directly to Vite.
      hmr: { host: 'localhost', protocol: 'ws', clientPort: port },
    },
    preview: { host: '0.0.0.0', port, strictPort: true },
  };
});
