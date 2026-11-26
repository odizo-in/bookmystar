import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/env';
import { callService } from '../services/call.service';

interface CallParticipant {
  socketId: string;
  userId: string;
  role: 'fan' | 'creator' | 'admin';
  bookingRef: string;
  joinedAt: Date;
}

interface RoomState {
  roomName: string;
  bookingRef: string;
  durationMinutes: number;
  participants: Map<string, CallParticipant>; // socketId -> participant
  callStartedAt?: Date;
  timerHandle?: NodeJS.Timeout;
  reconnectGraceTimer?: NodeJS.Timeout;
}

const activeRooms: Map<string, RoomState> = new Map();
let globalCallNamespace: any = null;

export const broadcastBookingCreatedEvent = (booking: any) => {
  if (globalCallNamespace) {
    console.log(`[Call Socket] Server broadcasting booking:created for ${booking?.bookingRef}`);
    globalCallNamespace.emit('booking:created', { booking });
  }
};

export const setupCallSockets = (io: Server) => {
  const callNamespace = io.of('/calls');
  globalCallNamespace = callNamespace;

  // Authenticate socket handshake using JWT with fallback for notification/alert listeners
  callNamespace.use((socket, next) => {
    const auth = socket.handshake.auth || {};
    let decoded: any = {};
    const token = auth.token || socket.handshake.headers?.token;
    if (token) {
      try {
        decoded = jwt.verify(token as string, ENV.JWT.ACCESS_SECRET) as any;
      } catch {
        // Fallback for dev / expired token
      }
    }

    socket.data.user = {
      userId: decoded?.id || decoded?.userId || auth.userId || socket.id,
      influencerId: decoded?.profileId || auth.influencerId,
      role: auth.role || (decoded?.role ? String(decoded.role).toLowerCase() : 'user'),
      roomName: auth.roomName,
      bookingRef: auth.bookingRef,
      durationMinutes: auth.durationMinutes || 15,
      ...(decoded || {}),
      // Always preserve WebRTC room params from handshake auth
      ...(auth.roomName ? { roomName: auth.roomName } : {}),
      ...(auth.bookingRef ? { bookingRef: auth.bookingRef } : {}),
      ...(auth.influencerId ? { influencerId: auth.influencerId } : {}),
      ...(auth.userId ? { userId: auth.userId } : {}),
    };
    next();
  });

  callNamespace.on('connection', (socket: Socket) => {
    const user = socket.data.user || {};
    const roomName = user?.roomName || socket.handshake.auth?.roomName;
    const bookingRef = user?.bookingRef || socket.handshake.auth?.bookingRef;
    const durationMinutes = user?.durationMinutes || socket.handshake.auth?.durationMinutes || 15;
    const influencerId = socket.handshake.auth?.influencerId || user?.influencerId;

    // Join creator alert room if influencer
    if (influencerId) {
      socket.join(`influencer:${influencerId}`);
      socket.join(`creator:${influencerId}`);
      console.log(`[Call Socket] Creator subscribed to incoming calls: ${influencerId}`);
    }

    // Subscribe creator dynamically
    socket.on('call:subscribe-creator', (data: { influencerId: string }) => {
      if (data?.influencerId) {
        socket.join(`influencer:${data.influencerId}`);
        socket.join(`creator:${data.influencerId}`);
        console.log(`[Call Socket] Socket ${socket.id} subscribed to incoming calls for creator: ${data.influencerId}`);
      }
    });

    // Real-time call signaling across clients
    socket.on('call:initiate', (payload: { booking: any; initiatedAt?: number }) => {
      console.log(`[Call Socket] Call initiated for booking ${payload.booking?.bookingRef} to influencer: ${payload.booking?.influencerId}`);
      if (payload.booking?.influencerId) {
        socket.to(`influencer:${payload.booking.influencerId}`).emit('call:incoming', payload);
        socket.to(`creator:${payload.booking.influencerId}`).emit('call:incoming', payload);
      }
      socket.broadcast.emit('call:incoming', payload);
    });

    socket.on('call:accept', (payload: { bookingRef: string; booking: any }) => {
      console.log(`[Call Socket] Call accepted for booking: ${payload.bookingRef}`);
      callNamespace.emit('call:accepted', payload);
    });

    socket.on('call:decline', (payload: { bookingRef: string; reason?: string }) => {
      console.log(`[Call Socket] Call declined for booking: ${payload.bookingRef}`);
      callNamespace.emit('call:declined', payload);
    });

    socket.on('call:cancel', (payload: { bookingRef: string }) => {
      console.log(`[Call Socket] Call cancelled for booking: ${payload.bookingRef}`);
      callNamespace.emit('call:cancelled', payload);
    });

    socket.on('booking:created', (payload: { booking: any }) => {
      console.log(`[Call Socket] New booking created: ${payload.booking?.bookingRef} for creator: ${payload.booking?.influencerId}`);
      if (payload.booking?.influencerId) {
        socket.to(`influencer:${payload.booking.influencerId}`).emit('booking:created', payload);
        socket.to(`creator:${payload.booking.influencerId}`).emit('booking:created', payload);
      }
      socket.broadcast.emit('booking:created', payload);
    });

    // If socket is NOT connecting to a specific WebRTC room, keep connection open for alerts
    if (!roomName || !bookingRef) {
      return;
    }

    console.log(`[Call Socket] User ${user.userId} (${user.role}) connected to room: ${roomName}`);

    // Retrieve or initialize room state
    let room = activeRooms.get(roomName);
    if (!room) {
      room = {
        roomName,
        bookingRef,
        durationMinutes,
        participants: new Map(),
      };
      activeRooms.set(roomName, room);
    }

    // Clear reconnect grace timer if active
    if (room.reconnectGraceTimer) {
      clearTimeout(room.reconnectGraceTimer);
      room.reconnectGraceTimer = undefined;
      console.log(`[Call Socket] Reconnection grace timer cleared for room: ${roomName}`);
    }

    // Clean up any stale participant entry with the same userId or same socketId
    for (const [sId, p] of room.participants.entries()) {
      if (p.userId === user.userId || sId === socket.id) {
        room.participants.delete(sId);
      }
    }

    // Prevent unauthorized 3rd participant from joining a 1-to-1 session
    if (room.participants.size >= 2 && !room.participants.has(socket.id)) {
      socket.emit('call:error', { message: 'Call room is at maximum capacity (1-to-1 session).' });
      socket.disconnect();
      return;
    }

    // Join Socket.IO room
    socket.join(roomName);

    const participant: CallParticipant = {
      socketId: socket.id,
      userId: user.userId,
      role: user.role,
      bookingRef,
      joinedAt: new Date(),
    };
    room.participants.set(socket.id, participant);

    // ================= 1. CALL:JOIN & PEER DISCOVERY =================
    socket.on('call:join', () => {
      socket.emit('call:joined', {
        roomName,
        bookingRef,
        peerCount: room!.participants.size,
        durationMinutes: room!.durationMinutes,
      });

      // Notify other participant in the room
      socket.to(roomName).emit('call:peer-joined', {
        peerId: socket.id,
        userId: user.userId,
        role: user.role,
      });
      socket.to(roomName).emit('peer-joined', {
        peerId: socket.id,
        userId: user.userId,
        role: user.role,
      });

      // If both participants are present, signal that call is ready for WebRTC negotiation!
      if (room!.participants.size >= 2) {
        console.log(`[Call Socket] Both participants present in ${roomName}. Emitting call:ready.`);
        callNamespace.to(roomName).emit('call:ready', {
          roomName,
          bookingRef,
          initiatorId: socket.id, // latest joiner triggers the offer
        });

        // Start server-side call duration countdown if not started yet
        if (!room!.callStartedAt) {
          room!.callStartedAt = new Date();
          const totalDurationSec = room!.durationMinutes * 60;

          // Emit call start timestamp to synchronize frontend timers with backend
          callNamespace.to(roomName).emit('call:started', {
            startedAt: room!.callStartedAt.toISOString(),
            durationSeconds: totalDurationSec,
          });

          // Server-controlled expiration watchdog
          room!.timerHandle = setTimeout(async () => {
            console.log(`[Call Socket] Session ${roomName} duration expired (${totalDurationSec}s). Auto-terminating.`);
            callNamespace.to(roomName).emit('call:timeout', {
              message: 'Booked call duration has expired.',
              actualDurationSec: totalDurationSec,
            });

            try {
              await callService.endCallSession(roomName, totalDurationSec, 'TIME_EXPIRED');
            } catch (err) {
              console.warn('[Call Socket] Error auto-terminating call session:', (err as Error).message);
            }

            activeRooms.delete(roomName);
          }, totalDurationSec * 1000);
        }
      }
    });

    // Auto-fire call:join on connection
    socket.emit('call:joined', {
      roomName,
      bookingRef,
      peerCount: room.participants.size,
      durationMinutes: room.durationMinutes,
    });

    if (room.participants.size >= 2) {
      callNamespace.to(roomName).emit('call:ready', {
        roomName,
        bookingRef,
        initiatorId: socket.id,
      });
    }

    // ================= 2. WEBRTC SIGNALING: OFFER =================
    socket.on('call:offer', (data: { sdp: any; to?: string }) => {
      socket.to(roomName).emit('call:offer', {
        sdp: data.sdp,
        from: socket.id,
      });
      // Backward compatibility alias
      socket.to(roomName).emit('offer', {
        sdp: data.sdp,
        from: socket.id,
      });
    });

    socket.on('offer', (data: { sdp: any }) => {
      socket.to(roomName).emit('call:offer', { sdp: data.sdp, from: socket.id });
      socket.to(roomName).emit('offer', { sdp: data.sdp, from: socket.id });
    });

    // ================= 3. WEBRTC SIGNALING: ANSWER =================
    socket.on('call:answer', (data: { sdp: any; to?: string }) => {
      socket.to(roomName).emit('call:answer', {
        sdp: data.sdp,
        from: socket.id,
      });
      // Backward compatibility alias
      socket.to(roomName).emit('answer', {
        sdp: data.sdp,
        from: socket.id,
      });
    });

    socket.on('answer', (data: { sdp: any }) => {
      socket.to(roomName).emit('call:answer', { sdp: data.sdp, from: socket.id });
      socket.to(roomName).emit('answer', { sdp: data.sdp, from: socket.id });
    });

    // ================= 4. WEBRTC SIGNALING: ICE CANDIDATES =================
    socket.on('call:ice-candidate', (data: { candidate: any; to?: string }) => {
      socket.to(roomName).emit('call:ice-candidate', {
        candidate: data.candidate,
        from: socket.id,
      });
      // Backward compatibility alias
      socket.to(roomName).emit('ice-candidate', {
        candidate: data.candidate,
        from: socket.id,
      });
    });

    socket.on('ice-candidate', (data: { candidate: any }) => {
      socket.to(roomName).emit('call:ice-candidate', { candidate: data.candidate, from: socket.id });
      socket.to(roomName).emit('ice-candidate', { candidate: data.candidate, from: socket.id });
    });

    // ================= 5. MEDIA CONTROLS SYNC =================
    socket.on('call:media-toggle', (data: { type: 'audio' | 'video'; enabled: boolean }) => {
      socket.to(roomName).emit('call:peer-media-toggle', {
        from: socket.id,
        type: data.type,
        enabled: data.enabled,
      });
      socket.to(roomName).emit('peer-media-toggle', {
        from: socket.id,
        type: data.type,
        enabled: data.enabled,
      });
    });

    socket.on('media-toggle', (data: { type: 'audio' | 'video'; enabled: boolean }) => {
      socket.to(roomName).emit('call:peer-media-toggle', { from: socket.id, type: data.type, enabled: data.enabled });
      socket.to(roomName).emit('peer-media-toggle', { from: socket.id, type: data.type, enabled: data.enabled });
    });

    // ================= 6. CALL:REJECT =================
    socket.on('call:reject', (data: { reason?: string }) => {
      console.log(`[Call Socket] Call in ${roomName} rejected by ${user.userId}: ${data.reason}`);
      socket.to(roomName).emit('call:rejected', {
        by: user.userId,
        reason: data.reason || 'Call was declined by participant.',
      });
      if (room!.timerHandle) clearTimeout(room!.timerHandle);
      activeRooms.delete(roomName);
    });

    // ================= 7. CALL:END =================
    socket.on('call:end', async (data: { reason?: string; durationSec?: number }) => {
      console.log(`[Call Socket] User ${user.userId} ended call in room: ${roomName}`);
      const actualDuration = data.durationSec || (room?.callStartedAt ? Math.round((Date.now() - room.callStartedAt.getTime()) / 1000) : 0);

      socket.to(roomName).emit('call:ended', {
        by: user.userId,
        reason: data.reason || 'User ended call session.',
        actualDurationSec: actualDuration,
      });

      if (room?.timerHandle) clearTimeout(room.timerHandle);

      try {
        await callService.endCallSession(roomName, actualDuration, data.reason || 'NORMAL_COMPLETION');
      } catch (err) {
        console.warn('[Call Socket] Error concluding session on call:end:', (err as Error).message);
      }

      activeRooms.delete(roomName);
    });

    // ================= 8. CALL:RECONNECT =================
    socket.on('call:reconnect', () => {
      console.log(`[Call Socket] User ${user.userId} requested reconnect in room: ${roomName}`);
      socket.to(roomName).emit('call:reconnected', {
        peerId: socket.id,
        userId: user.userId,
      });
    });

    // ================= 9. DISCONNECT & RECONNECTION GRACE PERIOD =================
    socket.on('disconnect', () => {
      console.log(`[Call Socket] User ${user.userId} disconnected from room: ${roomName}`);
      room?.participants.delete(socket.id);

      socket.to(roomName).emit('call:reconnecting', {
        peerId: socket.id,
        userId: user.userId,
        gracePeriodSeconds: 30,
      });
      socket.to(roomName).emit('peer-left', {
        peerId: socket.id,
        userId: user.userId,
      });

      // Start 30-second grace period for temporary drops/wifi reconnections
      if (room && room.participants.size === 0) {
        room.reconnectGraceTimer = setTimeout(async () => {
          console.log(`[Call Socket] Reconnection grace period expired for room: ${roomName}. Cleaning up.`);
          if (room.timerHandle) clearTimeout(room.timerHandle);

          const actualDuration = room.callStartedAt ? Math.round((Date.now() - room.callStartedAt.getTime()) / 1000) : 0;
          try {
            await callService.endCallSession(roomName, actualDuration, 'DISCONNECTED');
          } catch (err) {
            console.warn('[Call Socket] Error cleaning up disconnected room:', (err as Error).message);
          }

          activeRooms.delete(roomName);
        }, 30000);
      }
    });
  });
};
