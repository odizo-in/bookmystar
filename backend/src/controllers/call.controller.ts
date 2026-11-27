import { Request, Response, NextFunction } from 'express';
import { callService } from '../services/call.service';

export class CallController {
  async getRoomToken(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { bookingRef } = req.params;
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }

      const result = await callService.getRoomToken(bookingRef, req.user.id, req.user.role);
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async endCallSession(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: 'Authentication required' });
        return;
      }
      const { roomName } = req.params;
      const { actualDurationSec, terminationReason } = req.body;

      const result = await callService.endCallSession(
        roomName,
        Number(actualDurationSec) || 0,
        terminationReason,
        { userId: req.user.id, role: req.user.role }
      );
      res.status(200).json({
        success: true,
        message: 'Call session concluded and ledger updated.',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const callController = new CallController();
