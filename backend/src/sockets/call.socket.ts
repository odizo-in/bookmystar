import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/env';

interface CallParticipant {
  socketId: string;
  userId: string;
  role: string;
  joinedAt: Date;
}

const activeRooms: Map<string, Map<string, CallParticipant>> = new Map();

export const setupCallSockets = (io: Server) => {
  const callNamespace = io.of('/calls');

  // Authenticate socket handshake using JWT
  callNamespace.use((socket, next) => {
    const token = socket.handshake.auth.token || socket.handshake.headers.token;
    if (!token) {
      return next(new Error('Authentication token required for call room'));
    }

    try {
      const decoded = jwt.verify(token as string, ENV.JWT.ACCESS_SECRET) as any;
      socket.data.user = decoded;
      next();
    } catch {
      next(new Error('Invalid or expired call token'));
    }
  });

  callNamespace.on('connection', (socket: Socket) => {
    const user = socket.data.user;
    const roomName = user?.roomName;

    if (!roomName) {
      socket.disconnect();
      return;
    }

    console.log(`[Call Socket] User ${user.userId} (${user.role}) connected to room: ${roomName}`);

    // Join room
    socket.join(roomName);

    if (!activeRooms.has(roomName)) {
      activeRooms.set(roomName, new Map());
    }
    const roomParticipants = activeRooms.get(roomName)!;
    roomParticipants.set(socket.id, {
      socketId: socket.id,
      userId: user.userId,
      role: user.role,
      joinedAt: new Date(),
    });

    // Notify other peers in the room that a participant joined
    socket.to(roomName).emit('peer-joined', {
      peerId: socket.id,
      userId: user.userId,
      role: user.role,
    });

    // WebRTC Signaling: Forward offer to peer
    socket.on('offer', (data: { sdp: any }) => {
      socket.to(roomName).emit('offer', {
        sdp: data.sdp,
        from: socket.id,
      });
    });

    // WebRTC Signaling: Forward answer to peer
    socket.on('answer', (data: { sdp: any }) => {
      socket.to(roomName).emit('answer', {
        sdp: data.sdp,
        from: socket.id,
      });
    });

    // WebRTC Signaling: Forward ICE candidate
    socket.on('ice-candidate', (data: { candidate: any }) => {
      socket.to(roomName).emit('ice-candidate', {
        candidate: data.candidate,
        from: socket.id,
      });
    });

    // Media Controls Sync
    socket.on('media-toggle', (data: { type: 'audio' | 'video'; enabled: boolean }) => {
      socket.to(roomName).emit('peer-media-toggle', {
        from: socket.id,
        type: data.type,
        enabled: data.enabled,
      });
    });

    // Disconnect cleanup
    socket.on('disconnect', () => {
      console.log(`[Call Socket] User ${user.userId} left room ${roomName}`);
      roomParticipants.delete(socket.id);

      socket.to(roomName).emit('peer-left', {
        peerId: socket.id,
        userId: user.userId,
      });

      if (roomParticipants.size === 0) {
        activeRooms.delete(roomName);
      }
    });
  });
};
