import { Request, Response, NextFunction } from 'express';
import { bookingService } from '../services/booking.service';

export class BookingController {
  async lockSlot(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const fanId = req.user?.profileId;
      if (!fanId) {
        res.status(403).json({ success: false, message: 'Fan profile required to lock slots.' });
        return;
      }

      const { creatorId, scheduledDate, scheduledTime } = req.body;
      const result = await bookingService.lockSlot({
        creatorId,
        scheduledDate,
        scheduledTime,
        fanId,
      });

      res.status(200).json({
        success: true,
        message: 'Slot locked for 10 minutes.',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async releaseSlot(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const fanId = req.user?.profileId;
      if (!fanId) {
        res.status(403).json({ success: false, message: 'Unauthorized' });
        return;
      }

      const { creatorId, scheduledDate, scheduledTime } = req.body;
      await bookingService.releaseSlotLock(creatorId, scheduledDate, scheduledTime, fanId);

      res.status(200).json({
        success: true,
        message: 'Slot lock released.',
      });
    } catch (error) {
      next(error);
    }
  }

  async calculatePrice(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { creatorId, callType, durationMinutes } = req.query;
      const financials = await bookingService.calculatePrice(
        creatorId as string,
        (callType as any) || 'VIDEO',
        parseInt((durationMinutes as string) || '15', 10)
      );

      res.status(200).json({
        success: true,
        data: financials,
      });
    } catch (error) {
      next(error);
    }
  }

  async checkout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const fanId = req.user?.profileId;
      if (!fanId || req.user?.role !== 'FAN') {
        res.status(403).json({ success: false, message: 'Authenticated fan profile required for checkout.' });
        return;
      }

      const { amount: _ignoredAmount, fanId: _ignoredFanId, ...safeBody } = req.body;
      const result = await bookingService.createBooking({
        ...safeBody,
        fanId,
      });

      res.status(201).json({
        success: true,
        message: 'Booking created. Complete payment verification to confirm.',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getCreatorBookings(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { creatorId } = req.params;
      const bookings = await bookingService.getCreatorBookings(creatorId);
      res.status(200).json({ success: true, data: bookings });
    } catch (error) {
      next(error);
    }
  }

  async getMyBookings(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const profileId = req.user?.profileId;
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }

      if (req.user.role === 'ADMIN') {
        const creatorParam = (req.query.creatorId as string) || (req.query.influencerId as string);
        if (creatorParam) {
          const bookings = await bookingService.getCreatorBookings(creatorParam);
          res.status(200).json({ success: true, data: bookings });
          return;
        }
        const fanParam = req.query.fanId as string;
        if (fanParam) {
          const bookings = await bookingService.getFanBookings(fanParam);
          res.status(200).json({ success: true, data: bookings });
          return;
        }
      }

      if (!profileId) {
        res.status(403).json({ success: false, message: 'Profile not found for current user.' });
        return;
      }

      if (req.user.role === 'FAN') {
        const bookings = await bookingService.getFanBookings(profileId);
        res.status(200).json({ success: true, data: bookings });
      } else {
        const bookings = await bookingService.getCreatorBookings(profileId);
        res.status(200).json({ success: true, data: bookings });
      }
    } catch (error) {
      next(error);
    }
  }

  async acceptBooking(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const creatorId = req.user?.profileId;
      if (!creatorId || req.user?.role !== 'CREATOR') {
        res.status(403).json({ success: false, message: 'Creator authentication required.' });
        return;
      }
      const result = await bookingService.acceptBooking(id, creatorId);
      res.status(200).json(result);
    } catch (error: any) {
      next(error);
    }
  }

  async rejectBooking(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const creatorId = req.user?.profileId;
      if (!creatorId || req.user?.role !== 'CREATOR') {
        res.status(403).json({ success: false, message: 'Creator authentication required.' });
        return;
      }
      const reason = req.body?.reason;
      const result = await bookingService.rejectBooking(id, creatorId, reason);
      res.status(200).json(result);
    } catch (error: any) {
      next(error);
    }
  }

  async updateBookingStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { status, reason } = req.body;
      const result = await bookingService.updateBookingStatus(id, status, reason, {
        userId: req.user?.id || '',
        profileId: req.user?.profileId,
        role: req.user?.role || '',
      });
      res.status(200).json(result);
    } catch (error: any) {
      next(error);
    }
  }
}

export const bookingController = new BookingController();
