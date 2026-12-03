import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

export interface MailDeliveryResult {
  delivered: boolean;
  mode: 'smtp' | 'log';
  messageId?: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: nodemailer.Transporter | null = null;
  private readonly mailMode: 'smtp' | 'log' =
    process.env.MAIL_MODE === 'smtp' || (process.env.MAIL_MODE !== 'log' && Boolean(process.env.SMTP_HOST))
      ? 'smtp'
      : 'log';

  constructor() {
    if (this.mailMode === 'smtp' && process.env.SMTP_HOST) {
      this.transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 1025),
        secure: process.env.SMTP_SECURE === 'true',
        ...(process.env.SMTP_USER
          ? {
              auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS,
              },
            }
          : {}),
      });
    }
  }

  getMode(): 'smtp' | 'log' {
    return this.mailMode;
  }

  async sendEmail(params: { to: string; subject: string; text: string; html?: string }): Promise<MailDeliveryResult> {
    const from = process.env.SMTP_FROM || 'WorkforceOS <noreply@workforceos.local>';
    if (this.mailMode === 'smtp' && this.transporter) {
      const info = await this.transporter.sendMail({
        from,
        to: params.to,
        subject: params.subject,
        text: params.text,
        html: params.html,
      });
      return {
        delivered: true,
        mode: 'smtp',
        messageId: info?.messageId,
      };
    }

    this.logger.log(`[MAIL:${this.mailMode}] To=${params.to} | Subject=${params.subject}`);
    return {
      delivered: false,
      mode: 'log',
    };
  }
}
