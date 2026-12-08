import { prisma } from '../config/prisma';
import jwt from 'jsonwebtoken';
import { ENV } from '../config/env';
import { HttpError } from '../middleware/error.middleware';
import { getMongoDb, ObjectId } from '../config/mongoDirect';

export class CallService {
  /**
   * Validate user can join call session and return WebRTC access token
   */
  async getRoomToken(bookingRef: string, userId: string, role: string) {
    const mongoDb = await getMongoDb();
    const booking = await mongoDb.collection('Booking').findOne({ bookingRef });

    if (!booking) {
      throw new HttpError('Booking not found.', 404);
    }

    if (!['CONFIRMED', 'ACCEPTED'].includes(booking.bookingStatus)) {
      throw new HttpError(`Cannot join call. Booking status is ${booking.bookingStatus}.`, 400);
    }

    const [fan, creator, callSession] = await Promise.all([
      booking.fanId ? mongoDb.collection('FanProfile').findOne({ _id: new ObjectId(booking.fanId) }) : null,
      booking.creatorId ? mongoDb.collection('CreatorProfile').findOne({ _id: new ObjectId(booking.creatorId) }) : null,
      mongoDb.collection('CallSession').findOne({ bookingId: booking._id }),
    ]);

    // Verify authorized participant
    const isFan = fan?.userId?.toString() === userId;
    const isCreator = creator?.userId?.toString() === userId;
    const isAdmin = role === 'ADMIN';

    if (!isFan && !isCreator && !isAdmin) {
      throw new HttpError('Unauthorized. You are not a participant in this scheduled call session.', 403);
    }

    const bookingIdStr = booking._id.toString();
    let roomName = callSession?.roomName;
    if (!roomName) {
      roomName = `room-${booking.bookingRef.toLowerCase()}`;
      try {
        const now = new Date();
        await mongoDb.collection('CallSession').updateOne(
          { roomName },
          {
            $setOnInsert: {
              bookingId: booking._id,
              roomName,
              startedAt: now,
              actualDurationSec: 0,
              createdAt: now,
              updatedAt: now,
            },
          },
          { upsert: true }
        );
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
        durationMinutes: booking.durationMinutes || 15,
      },
      ENV.JWT.ACCESS_SECRET,
      { expiresIn: `${(booking.durationMinutes || 15) + 30}m` }
    );

    return {
      roomName,
      callToken,
      booking: {
        id: bookingIdStr,
        bookingRef: booking.bookingRef,
        durationMinutes: booking.durationMinutes || 15,
        callType: booking.callType,
        creatorName: creator?.name || 'Creator',
        fanName: fan?.name || 'Fan',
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
  async endCallSession(
    roomName: string,
    actualDurationSec: number,
    terminationReason?: string,
    actor?: { userId: string; role: string }
  ) {
    const mongoDb = await getMongoDb();
    const session = await mongoDb.collection('CallSession').findOne({ roomName });

    if (!session) return null;

    if (actor && actor.role !== 'ADMIN') {
      const booking = session.bookingId ? await mongoDb.collection('Booking').findOne({ _id: new ObjectId(session.bookingId) }) : null;
      const [fan, creator] = await Promise.all([
        booking?.fanId ? mongoDb.collection('FanProfile').findOne({ _id: new ObjectId(booking.fanId) }) : null,
        booking?.creatorId ? mongoDb.collection('CreatorProfile').findOne({ _id: new ObjectId(booking.creatorId) }) : null,
      ]);
      const isFan = fan?.userId?.toString() === actor.userId;
      const isCreator = creator?.userId?.toString() === actor.userId;
      if (!isFan && !isCreator) {
        throw new HttpError('Unauthorized: Only call participants can end this session.', 403);
      }
    }

    const endedAt = new Date();

    await mongoDb.collection('CallSession').updateOne(
      { _id: session._id },
      {
        $set: {
          endedAt,
          actualDurationSec,
          terminationReason: terminationReason || 'NORMAL_COMPLETION',
          updatedAt: endedAt,
        },
      }
    );

    // Mark booking as completed
    await mongoDb.collection('Booking').updateOne(
      { _id: new ObjectId(session.bookingId) },
      {
        $set: {
          bookingStatus: 'COMPLETED',
          updatedAt: endedAt,
        },
      }
    );

    // Idempotently disburse funds from escrow to creator's available wallet balance
    const escrow = await mongoDb.collection('EscrowTransaction').findOne({
      bookingId: new ObjectId(session.bookingId),
    });

    if (escrow && escrow.status === 'HELD') {
      const claimResult = await mongoDb.collection('EscrowTransaction').updateOne(
        { _id: escrow._id, status: 'HELD' },
        {
          $set: {
            status: 'DISBURSED',
            releaseDate: endedAt,
            updatedAt: endedAt,
          },
        }
      );

      if (claimResult.modifiedCount > 0) {
        await mongoDb.collection('CreatorWallet').updateOne(
          { creatorId: new ObjectId(escrow.creatorId) },
          {
            $inc: {
              escrowBalance: -(escrow.netCreatorAmount || 0),
              availableBalance: escrow.netCreatorAmount || 0,
            },
            $set: { updatedAt: endedAt },
          }
        );
      }
    }

    return {
      ...session,
      id: session._id.toString(),
      endedAt,
      actualDurationSec,
      terminationReason: terminationReason || 'NORMAL_COMPLETION',
    };
  }
}

export const callService = new CallService();
