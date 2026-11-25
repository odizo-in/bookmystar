import { prisma } from '../config/prisma';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/env';

export class CallService {
  /**
   * Validate user can join call session and return WebRTC access token
   */
  async getRoomToken(bookingRef: string, userId: string, role: string) {
    const booking = await prisma.booking.findUnique({
      where: { bookingRef },
      include: {
        fan: { include: { user: true } },
        creator: { include: { user: true } },
        callSession: true,
      },
    });

    if (!booking) {
      throw new Error('Booking not found.');
    }

    if (booking.bookingStatus !== 'CONFIRMED' && booking.bookingStatus !== 'COMPLETED') {
      throw new Error(`Cannot join call. Booking status is ${booking.bookingStatus}.`);
    }

    // Verify authorized participant
    const isFan = booking.fan.userId === userId;
    const isCreator = booking.creator.userId === userId;
    const isAdmin = role === 'ADMIN';

    if (!isFan && !isCreator && !isAdmin) {
      throw new Error('Unauthorized. You are not a participant in this scheduled call session.');
    }

    let roomName = booking.callSession?.roomName;
    if (!roomName) {
      roomName = `room-${booking.bookingRef.toLowerCase()}`;
      try {
        await prisma.callSession.upsert({
          where: { roomName },
          update: {},
          create: {
            bookingId: booking.id,
            roomName,
            startedAt: new Date(),
          },
        });
      } catch (err) {
        console.warn('[CallService] Notice on CallSession init:', (err as Error).message);
      }
    }

    // Generate session JWT token
    const callToken = jwt.sign(
      {
        bookingRef,
        roomName,
        userId,
        role: isCreator ? 'creator' : isFan ? 'fan' : 'admin',
        durationMinutes: booking.durationMinutes,
      },
      ENV.JWT.ACCESS_SECRET,
      { expiresIn: `${booking.durationMinutes + 30}m` }
    );

    return {
      roomName,
      callToken,
      booking: {
        id: booking.id,
        bookingRef: booking.bookingRef,
        durationMinutes: booking.durationMinutes,
        callType: booking.callType,
        creatorName: booking.creator.name,
        fanName: booking.fan.name,
      },
      iceServers: [
        { urls: ENV.WEBRTC.STUN_SERVER_URL },
        ...(ENV.WEBRTC.TURN_SERVER_URL
          ? [
              {
                urls: ENV.WEBRTC.TURN_SERVER_URL,
                username: ENV.WEBRTC.TURN_USERNAME,
                credential: ENV.WEBRTC.TURN_PASSWORD,
              },
            ]
          : []),
      ],
    };
  }

  /**
   * End call session and record actual duration
   */
  async endCallSession(roomName: string, actualDurationSec: number, terminationReason?: string) {
    const session = await prisma.callSession.findUnique({
      where: { roomName },
    });

    if (!session) return null;

    const endedAt = new Date();
    const updated = await prisma.callSession.update({
      where: { id: session.id },
      data: {
        endedAt,
        actualDurationSec,
        terminationReason: terminationReason || 'NORMAL_COMPLETION',
      },
    });

    // Mark booking as completed
    await prisma.booking.update({
      where: { id: session.bookingId },
      data: {
        bookingStatus: 'COMPLETED',
      },
    });

    // Disburse funds from escrow to creator's available wallet balance
    const escrow = await prisma.escrowTransaction.findUnique({
      where: { bookingId: session.bookingId },
    });

    if (escrow && escrow.status === 'HELD') {
      await prisma.$transaction([
        prisma.escrowTransaction.update({
          where: { id: escrow.id },
          data: { status: 'DISBURSED', releaseDate: endedAt },
        }),
        prisma.creatorWallet.update({
          where: { creatorId: escrow.creatorId },
          data: {
            escrowBalance: { decrement: escrow.netCreatorAmount },
            availableBalance: { increment: escrow.netCreatorAmount },
          },
        }),
      ]);
    }

    return updated;
  }
}

export const callService = new CallService();
