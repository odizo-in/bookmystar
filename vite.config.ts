import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const certPath = path.resolve(__dirname, '.certs/dev-cert.pem');
const keyPath = path.resolve(__dirname, '.certs/dev-key.pem');

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const useHttps =
    mode !== 'http' &&
    process.env.VITE_HTTPS !== 'false' &&
    fs.existsSync(certPath) &&
    fs.existsSync(keyPath);

  return {
    plugins: [react()],
    server: {
      port: 3000,
      host: '0.0.0.0',
      allowedHosts: true,
      https: useHttps
        ? {
            key: fs.readFileSync(keyPath),
            cert: fs.readFileSync(certPath),
          }
        : undefined,
      proxy: {
        '/api': {
          target: 'http://localhost:5000',
          changeOrigin: true,
          secure: false,
        },
        '/socket.io': {
          target: 'http://localhost:5000',
          ws: true,
          changeOrigin: true,
          secure: false,
        },
      },
    },
  };
});

