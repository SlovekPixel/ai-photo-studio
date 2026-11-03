import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { defineConfig } from 'vite';
import { VitePluginNode } from 'vite-plugin-node';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });

export default defineConfig({
  server: {
    // Явно IPv4: на Windows Node резолвит localhost в ::1, и dev-сервер слушал бы только IPv6
    host: '127.0.0.1',
    port: Number(process.env.BACKEND_PORT ?? 5500),
    strictPort: true,
  },
  resolve: {
    alias: { '~': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  build: {
    target: 'node22',
    outDir: 'dist',
    emptyOutDir: true,
  },
  plugins: [
    VitePluginNode({
      adapter: 'nest',
      appPath: './src/main.ts',
      exportName: 'viteNodeApp',
      tsCompiler: 'swc',
      outputFormat: 'es',
    }),
  ],
});
