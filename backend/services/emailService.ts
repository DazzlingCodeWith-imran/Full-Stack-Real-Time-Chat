import nodemailer from 'nodemailer';
import { env, isSmtpConfigured } from '../config/env.ts';

export interface DispatchedEmail {
  id: string;
  to: string;
  subject: string;
  previewUrl?: string;
  actionUrl?: string;
  actionLabel?: string;
  createdAt: string;
}

const devOutbox: DispatchedEmail[] = [];

function createTransporter() {
  if (!isSmtpConfigured()) {
    return null;
  }
  return nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.port === 465,
    auth: {
      user: env.smtp.user,
      pass: env.smtp.pass,
    },
  });
}

export async function sendEmail(options: {
  to: string;
  subject: string;
  html: string;
  text: string;
  actionUrl?: string;
  actionLabel?: string;
}): Promise<DispatchedEmail> {
  const transporter = createTransporter();
  const entry: DispatchedEmail = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    to: options.to,
    subject: options.subject,
    actionUrl: options.actionUrl,
    actionLabel: options.actionLabel,
    createdAt: new Date().toISOString(),
  };

  if (transporter) {
    try {
      await transporter.sendMail({
        from: env.smtp.from,
        to: options.to,
        subject: options.subject,
        text: options.text,
        html: options.html,
      });
    } catch (err) {
      console.error('[email] SMTP send failed:', err);
    }
  } else {
    console.log(`[email:preview] To=${options.to} Subject="${options.subject}" Action=${options.actionUrl ?? 'N/A'}`);
  }

  // Keep recent non-sensitive outbox entries in dev/preview so users can test verification/reset without SMTP
  if (!env.isProd || !transporter) {
    devOutbox.unshift(entry);
    if (devOutbox.length > 25) devOutbox.pop();
  }

  return entry;
}

export function getLatestEmailForAddress(email: string): DispatchedEmail | null {
  const normalized = email.trim().toLowerCase();
  return devOutbox.find((item) => item.to.toLowerCase() === normalized) || null;
}

export async function sendVerificationEmail(to: string, name: string, token: string, baseUrl: string) {
  const verifyUrl = `${baseUrl}/verify-email?token=${encodeURIComponent(token)}`;
  return sendEmail({
    to,
    subject: 'Verify your Relay account email',
    text: `Hi ${name}, verify your email by opening: ${verifyUrl}`,
    html: `<div style="font-family:sans-serif;max-width:480px;margin:auto">
      <h2>Verify your Relay email</h2>
      <p>Hi ${escapeHtml(name)}, click below to verify your account:</p>
      <p><a href="${verifyUrl}" style="display:inline-block;padding:10px 18px;background:#0d9488;color:#fff;text-decoration:none;border-radius:6px">Verify Email</a></p>
      <p style="color:#64748b;font-size:12px">This link expires in 24 hours.</p>
    </div>`,
    actionUrl: `/verify-email?token=${encodeURIComponent(token)}`,
    actionLabel: 'Verify Email',
  });
}

export async function sendPasswordResetEmail(to: string, name: string, token: string, baseUrl: string) {
  const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(token)}`;
  return sendEmail({
    to,
    subject: 'Reset your Relay password',
    text: `Hi ${name}, reset your password using: ${resetUrl}`,
    html: `<div style="font-family:sans-serif;max-width:480px;margin:auto">
      <h2>Reset your Relay password</h2>
      <p>Hi ${escapeHtml(name)}, click below to choose a new password:</p>
      <p><a href="${resetUrl}" style="display:inline-block;padding:10px 18px;background:#0d9488;color:#fff;text-decoration:none;border-radius:6px">Reset Password</a></p>
      <p style="color:#64748b;font-size:12px">This link expires in 1 hour.</p>
    </div>`,
    actionUrl: `/reset-password?token=${encodeURIComponent(token)}`,
    actionLabel: 'Reset Password',
  });
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
