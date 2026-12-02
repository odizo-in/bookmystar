import { Request, Response, NextFunction } from 'express';
import { grievanceService } from '../services/grievance.service';

export class GrievanceController {
  async createTicket(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const submitterId = req.user?.id;
      if (!submitterId) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }

      const ticket = await grievanceService.createTicket({
        submitterId,
        ...req.body,
      });

      res.status(201).json({
        success: true,
        message: 'Grievance ticket registered successfully.',
        data: ticket,
      });
    } catch (error) {
      next(error);
    }
  }

  async replyTicket(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const senderId = req.user?.id;
      if (!senderId) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }

      const message = await grievanceService.replyTicket(id, senderId, req.body.message, req.user?.role);
      res.status(201).json({
        success: true,
        message: 'Reply posted.',
        data: message,
      });
    } catch (error) {
      next(error);
    }
  }

  async getMyTickets(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }

      const tickets = await grievanceService.getUserGrievances(userId);
      res.status(200).json({ success: true, data: tickets });
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { status, internalNotes } = req.body;

      const updated = await grievanceService.updateStatus(id, status, internalNotes);
      res.status(200).json({
        success: true,
        message: `Ticket updated to ${status}.`,
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const grievanceController = new GrievanceController();
