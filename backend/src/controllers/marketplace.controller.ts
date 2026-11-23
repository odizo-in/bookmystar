import { Request, Response, NextFunction } from 'express';
import { marketplaceService } from '../services/marketplace.service';

export class MarketplaceController {
  async listCreators(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { category, search, callType, minRating, sortBy, page, limit } = req.query;

      const result = await marketplaceService.listCreators({
        category: category as string,
        search: search as string,
        callType: callType as any,
        minRating: minRating ? parseFloat(minRating as string) : undefined,
        sortBy: sortBy as any,
        page: page ? parseInt(page as string, 10) : undefined,
        limit: limit ? parseInt(limit as string, 10) : undefined,
      });

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getCreator(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { idOrHandle } = req.params;
      const creator = await marketplaceService.getCreatorDetails(idOrHandle);
      res.status(200).json({
        success: true,
        data: creator,
      });
    } catch (error) {
      next(error);
    }
  }

  async getCategories(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const categories = await marketplaceService.getCategories();
      res.status(200).json({
        success: true,
        data: categories,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const marketplaceController = new MarketplaceController();
