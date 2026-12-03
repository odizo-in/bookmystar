import http from 'http';
import { Server } from 'socket.io';
import app from './app';
import { ENV } from './config/env';
import { setupCallSockets } from './sockets/call.socket';
import { setupNotificationSockets } from './sockets/notification.socket';

const server = http.createServer(app);

// Initialize Socket.IO with CORS
const io = new Server(server, {
  cors: {
    origin: ENV.NODE_ENV !== 'production' ? true : [ENV.FRONTEND_URL, 'http://localhost:3000', 'http://127.0.0.1:3000'],
    credentials: true,
  },
  transports: ['websocket', 'polling'],
});

// Attach WebRTC & Notification Sockets
setupCallSockets(io);
setupNotificationSockets(io);

// Start HTTP & WebSocket Server
server.listen(ENV.PORT, () => {
  console.log('====================================================');
  console.log(`⭐ BookMyStar Production Backend Engine Online`);
  console.log(`📡 HTTP Server: http://localhost:${ENV.PORT}`);
  console.log(`🔌 WebRTC Signaling: ws://localhost:${ENV.PORT}/calls`);
  console.log(`🛡️  Environment: ${ENV.NODE_ENV}`);
  console.log(`🌐 Allowed Frontend Origin: ${ENV.FRONTEND_URL}`);
  console.log('====================================================');
});

// Graceful Shutdown
const handleShutdown = () => {
  console.log('\nGracefully shutting down BookMyStar backend...');
  server.close(() => {
    console.log('HTTP & WebSocket server closed.');
    process.exit(0);
  });
};

process.on('SIGTERM', handleShutdown);
process.on('SIGINT', handleShutdown);
