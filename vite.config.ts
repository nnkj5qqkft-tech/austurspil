import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './', // relative asset paths so the build works from any folder or static host
  server: { port: 5173 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
} as never);
