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
      const fanId = req.user?.profileId || req.body?.fanId;

      const result = await bookingService.createBooking({
        fanId,
        ...req.body,
      });

      res.status(201).json({
        success: true,
        message: 'Booking created and confirmed successfully.',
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

      const profileId = req.user?.profileId;
      if (!profileId) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }

      if (req.user?.role === 'FAN') {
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
      const creatorId = req.user?.profileId || req.body?.creatorId;
      const result = await bookingService.acceptBooking(id, creatorId);
      res.status(200).json(result);
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message });
    }
  }

  async rejectBooking(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const creatorId = req.user?.profileId || req.body?.creatorId;
      const reason = req.body?.reason;
      const result = await bookingService.rejectBooking(id, creatorId, reason);
      res.status(200).json(result);
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message });
    }
  }

  async updateBookingStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { status, reason } = req.body;
      const result = await bookingService.updateBookingStatus(id, status, reason);
      res.status(200).json(result);
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message });
    }
  }
}

export const bookingController = new BookingController();
