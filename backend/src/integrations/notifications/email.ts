import nodemailer from 'nodemailer';
import { ENV } from '../../config/env';

export class EmailNotificationService {
  private transporter: nodemailer.Transporter;

  constructor() {
    this.transporter = nodemailer.createTransport({
      host: ENV.SMTP.HOST,
      port: ENV.SMTP.PORT,
      auth: {
        user: ENV.SMTP.USER,
        pass: ENV.SMTP.PASSWORD,
      },
    });
  }

  async sendEmail(to: string, subject: string, html: string): Promise<boolean> {
    try {
      await this.transporter.sendMail({
        from: ENV.SMTP.FROM,
        to,
        subject,
        html,
      });
      return true;
    } catch (err) {
      console.warn(`[EmailNotificationService] Failed to send email to ${to}:`, err);
      return false;
    }
  }

  async sendBookingConfirmation(to: string, bookingRef: string, creatorName: string, date: string, time: string) {
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <h2 style="color: #f59e0b;">BookMyStar Booking Confirmed!</h2>
        <p>Your session with <strong>${creatorName}</strong> has been confirmed.</p>
        <p><strong>Booking Ref:</strong> ${bookingRef}</p>
        <p><strong>Date & Time:</strong> ${date} at ${time}</p>
        <p>Please log in 5 minutes prior to the scheduled time to join your encrypted call room.</p>
      </div>
    `;
    return this.sendEmail(to, `Booking Confirmed: ${bookingRef} with ${creatorName}`, html);
  }
}

export const emailService = new EmailNotificationService();
