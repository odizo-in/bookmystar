import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/env';

export const setupNotificationSockets = (io: Server) => {
  const notifNamespace = io.of('/notifications');

  notifNamespace.use((socket, next) => {
    const token = socket.handshake.auth.token || socket.handshake.headers.token;
    if (!token) return next(new Error('Token required'));

    try {
      const decoded = jwt.verify(token as string, ENV.JWT.ACCESS_SECRET) as any;
      socket.data.user = decoded;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  notifNamespace.on('connection', (socket: Socket) => {
    const userId = socket.data.user?.id;
    if (userId) {
      socket.join(`user:${userId}`);
    }
  });
};
