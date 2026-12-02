import { prisma } from '../config/prisma';
import { GrievancePriority, GrievanceStatus } from '../config/prisma';
import { HttpError } from '../middleware/error.middleware';

export class GrievanceService {
  /**
   * File a new grievance ticket
   */
  async createTicket(data: {
    submitterId: string;
    bookingId?: string;
    category: string;
    priority: GrievancePriority;
    subject: string;
    description: string;
  }) {
    const ticketRef = `GRV-${Math.floor(10000 + Math.random() * 90000)}`;

    return await prisma.grievance.create({
      data: {
        ticketRef,
        submitterId: data.submitterId,
        bookingId: data.bookingId,
        category: data.category,
        priority: data.priority,
        subject: data.subject,
        description: data.description,
        status: GrievanceStatus.OPEN,
        messages: {
          create: {
            senderId: data.submitterId,
            message: data.description,
          },
        },
      },
      include: {
        messages: true,
      },
    });
  }

  /**
   * Post a reply to ticket with ownership verification
   */
  async replyTicket(grievanceId: string, senderId: string, message: string, senderRole?: string) {
    const ticket = await prisma.grievance.findUnique({ where: { id: grievanceId } });
    if (!ticket) {
      throw new HttpError('Grievance ticket not found.', 404);
    }

    if (senderRole !== 'ADMIN' && ticket.submitterId !== senderId) {
      throw new HttpError('Unauthorized to reply to this ticket.', 403);
    }

    const msg = await prisma.grievanceMessage.create({
      data: {
        grievanceId,
        senderId,
        message,
      },
      include: {
        sender: { select: { email: true, role: true } },
      },
    });

    await prisma.grievance.update({
      where: { id: grievanceId },
      data: { updatedAt: new Date() },
    });

    return msg;
  }

  /**
   * Update grievance status and notes
   */
  async updateStatus(grievanceId: string, status: GrievanceStatus, internalNotes?: string) {
    return await prisma.grievance.update({
      where: { id: grievanceId },
      data: {
        status,
        ...(internalNotes !== undefined && { internalNotes }),
      },
    });
  }

  /**
   * Get user's grievances
   */
  async getUserGrievances(userId: string) {
    return await prisma.grievance.findMany({
      where: { submitterId: userId },
      orderBy: { createdAt: 'desc' },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          include: { sender: { select: { email: true, role: true } } },
        },
      },
    });
  }
}

export const grievanceService = new GrievanceService();
