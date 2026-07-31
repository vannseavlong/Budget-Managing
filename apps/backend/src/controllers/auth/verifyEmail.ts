import { Request, Response } from 'express';
import { z } from 'zod';
import { getAdminUsersTable } from '../../services/sheetDb/adminStats';
import { verifyEmailVerificationToken } from '../../services/auth/jwt';
import { verifyEmailSchema } from './types';
import { logger } from '../../utils/logger';

/** POST /api/v1/auth/verify-email — confirms the link sent by register.ts. */
export async function verifyEmail(req: Request, res: Response): Promise<void> {
  try {
    const { token } = verifyEmailSchema.parse(req.body);

    let email: string;
    try {
      email = verifyEmailVerificationToken(token).email;
    } catch {
      res.status(400).json({
        success: false,
        message: 'This verification link is invalid or has expired.',
      });
      return;
    }

    const usersTable = await getAdminUsersTable();
    const existing = await usersTable.findOne({ where: { email } });
    if (!existing) {
      res.status(404).json({ success: false, message: 'Account not found' });
      return;
    }

    await usersTable.update({
      where: { email },
      data: { email_verified: true },
    });

    res.status(200).json({
      success: true,
      message: 'Email verified successfully',
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({
        success: false,
        message: 'Validation error',
        errors: error.errors,
      });
      return;
    }

    logger.error('Error verifying email:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to verify email',
    });
  }
}
