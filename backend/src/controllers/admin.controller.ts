import { Request, Response, NextFunction } from 'express';
import { adminService } from '../services/admin.service';
import { payoutService } from '../services/payout.service';
import { grievanceService } from '../services/grievance.service';
import { UserStatus } from '../config/prisma';

export class AdminController {
  async getDashboardOverview(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const overview = await adminService.getDashboardOverview();
      res.status(200).json({ success: true, data: overview });
    } catch (error) {
      next(error);
    }
  }

  async listUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { role, search } = req.query;
      const users = await adminService.listUsers(role as any, search as string);
      res.status(200).json({ success: true, data: users });
    } catch (error) {
      next(error);
    }
  }

  async updateUserStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { status, reason } = req.body;
      const adminId = req.user?.id || 'admin-root';

      const updated = await adminService.updateUserStatus(adminId, id, status as UserStatus, reason);
      res.status(200).json({ success: true, message: `User status changed to ${status}`, data: updated });
    } catch (error) {
      next(error);
    }
  }

  async listCreators(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { status } = req.query;
      const creators = await adminService.listCreatorsWithKyc(status as any);
      res.status(200).json({ success: true, data: creators });
    } catch (error) {
      next(error);
    }
  }

  async verifyCreatorKyc(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { status, rejectionReason } = req.body;
      const adminId = req.user?.id || 'admin-root';

      const creator = await adminService.verifyCreatorKyc(adminId, id, status, rejectionReason);
      res.status(200).json({
        success: true,
        message: `Creator KYC marked as ${status}`,
        data: creator,
      });
    } catch (error) {
      next(error);
    }
  }

  async listBookings(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const bookings = await adminService.listAllBookings();
      res.status(200).json({ success: true, data: bookings });
    } catch (error) {
      next(error);
    }
  }

  async listPaymentsAndEscrow(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const ledger = await adminService.listPaymentsAndEscrow();
      res.status(200).json({ success: true, data: ledger });
    } catch (error) {
      next(error);
    }
  }

  async updatePayoutStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { status, utrRef, rejectionReason } = req.body;

      const payout = await payoutService.updatePayoutStatus(id, status, utrRef, rejectionReason);
      res.status(200).json({
        success: true,
        message: `Payout request marked as ${status}`,
        data: payout,
      });
    } catch (error) {
      next(error);
    }
  }

  async getSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const settings = await adminService.getSettings();
      res.status(200).json({ success: true, data: settings });
    } catch (error) {
      next(error);
    }
  }

  async updateSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const adminId = req.user?.id || 'admin-root';
      const updated = await adminService.updateSettings(adminId, req.body);
      res.status(200).json({ success: true, message: 'Settings saved', data: updated });
    } catch (error) {
      next(error);
    }
  }

  async listGrievances(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const grievances = await adminService.listAllGrievances();
      res.status(200).json({ success: true, data: grievances });
    } catch (error) {
      next(error);
    }
  }

  async listFlaggedContent(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const reviews = await adminService.listFlaggedContent();
      res.status(200).json({ success: true, data: reviews });
    } catch (error) {
      next(error);
    }
  }

  async moderateReview(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { isHidden, actionReason } = req.body;
      const adminId = req.user?.id || 'admin-root';

      const updated = await adminService.moderateReview(adminId, id, isHidden, actionReason);
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }

  async createAnnouncement(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { title, message, targetAudience } = req.body;
      const adminId = req.user?.id || 'admin-root';

      const ann = await adminService.createAnnouncement(adminId, title, message, targetAudience);
      res.status(201).json({ success: true, message: 'Announcement broadcasted', data: ann });
    } catch (error) {
      next(error);
    }
  }

  async listAnnouncements(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const announcements = await adminService.listAnnouncements();
      res.status(200).json({ success: true, data: announcements });
    } catch (error) {
      next(error);
    }
  }

  async listAuditLogs(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const logs = await adminService.listAuditLogs();
      res.status(200).json({ success: true, data: logs });
    } catch (error) {
      next(error);
    }
  }

  async refundBooking(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const adminId = req.user?.id || 'admin-root';
      const result = await adminService.refundBooking(adminId, req.params.id, req.body.reason || 'Admin refund');
      res.status(200).json({ success: true, message: 'Booking refunded.', data: result });
    } catch (error) {
      next(error);
    }
  }

  async updateGrievanceStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { status, internalNotes } = req.body;
      const updated = await grievanceService.updateStatus(req.params.id, status, internalNotes);
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }

  async moderateMedia(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const adminId = req.user?.id || 'admin-root';
      const result = await adminService.moderateMedia(adminId, req.params.id, Boolean(req.body.isVisible), req.body.reason);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async listStaff(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const staff = await adminService.listStaff();
      res.status(200).json({ success: true, data: staff });
    } catch (error) {
      next(error);
    }
  }

  async createStaff(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const adminId = req.user?.id || 'admin-root';
      const staff = await adminService.createStaff(adminId, req.body);
      res.status(201).json({ success: true, data: staff });
    } catch (error) {
      next(error);
    }
  }
}

export const adminController = new AdminController();
