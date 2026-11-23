import { Request, Response, NextFunction } from 'express';
import { payoutService } from '../services/payout.service';

export class PayoutController {
  async requestPayout(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const creatorId = req.user?.profileId;
      if (!creatorId) {
        res.status(403).json({ success: false, message: 'Creator profile required.' });
        return;
      }

      const { amount, method, destination } = req.body;
      const payout = await payoutService.requestPayout(creatorId, amount, method, destination);

      res.status(201).json({
        success: true,
        message: 'Payout withdrawal requested successfully.',
        data: payout,
      });
    } catch (error) {
      next(error);
    }
  }

  async getMyPayouts(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const creatorId = req.user?.profileId;
      if (!creatorId) {
        res.status(403).json({ success: false, message: 'Creator profile required.' });
        return;
      }

      const payouts = await payoutService.getCreatorPayouts(creatorId);
      res.status(200).json({ success: true, data: payouts });
    } catch (error) {
      next(error);
    }
  }
}

export const payoutController = new PayoutController();
