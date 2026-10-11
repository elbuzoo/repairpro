/**
 * RepairPro - Outbound email (Nodemailer over SMTP)
 *
 * Configured by the SMTP_* / EMAIL_FROM variables in .env. Under
 * NODE_ENV=test nothing is sent: messages are collected in `outbox` so the
 * test suites can read them.
 */

import nodemailer from 'nodemailer';

export const outbox = [];

let transporter;
function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host:   process.env.SMTP_HOST,
      port:   Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === 'true',
      auth:   process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined
    });
  }
  return transporter;
}

/**
 * @param {{to: string, subject: string, text: string, replyTo?: string,
 *          attachments?: {filename: string, content: Buffer, contentType?: string}[]}} message
 */
export async function sendMail({ to, subject, text, replyTo, attachments }) {
  if (process.env.NODE_ENV === 'test') {
    outbox.push({ to, subject, text, replyTo, attachments });
    return;
  }
  if (!process.env.SMTP_HOST) {
    console.warn('[mailer] SMTP_HOST is not set -- email not sent.');
    return;
  }
  await getTransporter().sendMail({
    from: process.env.EMAIL_FROM || 'RepairPro <noreply@localhost>',
    to, subject, text, replyTo, attachments
  });
}
