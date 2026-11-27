import { Request, Response, NextFunction } from 'express';
import { creatorService } from '../services/creator.service';

export class CreatorController {
  async getStudioStats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const creatorId = req.user?.profileId;
      if (!creatorId) {
        res.status(403).json({ success: false, message: 'Creator profile not linked.' });
        return;
      }

      const stats = await creatorService.getStudioStats(creatorId);
      res.status(200).json({ success: true, data: stats });
    } catch (error) {
      next(error);
    }
  }

  async updateProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const creatorId = req.user?.profileId;
      if (!creatorId) {
        res.status(403).json({ success: false, message: 'Creator profile not linked.' });
        return;
      }

      const updated = await creatorService.updateProfile(creatorId, req.body);
      res.status(200).json({ success: true, message: 'Profile updated successfully', data: updated });
    } catch (error) {
      next(error);
    }
  }

  async updatePricing(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const creatorId = req.user?.profileId;
      if (!creatorId) {
        res.status(403).json({ success: false, message: 'Creator profile not linked.' });
        return;
      }

      const updated = await creatorService.updatePricing(creatorId, req.body);
      res.status(200).json({ success: true, message: 'Pricing rates updated successfully', data: updated });
    } catch (error) {
      next(error);
    }
  }

  async updateAvailability(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const creatorId = req.user?.profileId;
      if (!creatorId) {
        res.status(403).json({ success: false, message: 'Creator profile not linked.' });
        return;
      }

      const updated = await creatorService.updateAvailability(creatorId, req.body.slots);
      res.status(200).json({ success: true, message: 'Availability schedule updated', data: updated });
    } catch (error) {
      next(error);
    }
  }

  async submitKyc(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const creatorId = req.user?.profileId;
      if (!creatorId) {
        res.status(403).json({ success: false, message: 'Creator profile not linked.' });
        return;
      }

      const kyc = await creatorService.submitKyc(creatorId, req.body);
      res.status(200).json({
        success: true,
        message: 'KYC documents submitted successfully. Verification pending.',
        data: kyc,
      });
    } catch (error) {
      next(error);
    }
  }

  async addMedia(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const creatorId = req.user?.profileId;
      if (!creatorId) {
        res.status(403).json({ success: false, message: 'Creator profile not linked.' });
        return;
      }
      const media = await creatorService.addMedia(creatorId, {
        title: req.body.title,
        description: req.body.description,
        url: req.body.url,
        type: (req.body.type || 'IMAGE').toUpperCase() === 'VIDEO' ? 'VIDEO' : 'IMAGE',
      });
      res.status(201).json({ success: true, data: media });
    } catch (error) {
      next(error);
    }
  }

  async deleteMedia(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const creatorId = req.user?.profileId;
      if (!creatorId) {
        res.status(403).json({ success: false, message: 'Creator profile not linked.' });
        return;
      }
      const result = await creatorService.deleteMedia(creatorId, req.params.id);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
}

export const creatorController = new CreatorController();
