import 'dotenv/config';

import bcrypt from 'bcrypt';
import { z } from 'zod';

import { connectDatabase, disconnectDatabase } from '../config/database';
import { BCRYPT_MAX_PASSWORD_BYTES, BCRYPT_SALT_ROUNDS } from '../constants/auth';
import { UserRole } from '../constants/roles';
import { createUser, findUserByEmail } from '../repo/user.repo';
import { logger } from '../utils/logger';

const seedSchema = z.object({
  SUPER_ADMIN_EMAIL: z.string().email(),
  SUPER_ADMIN_PASSWORD: z.string().min(8),
  SUPER_ADMIN_NAME: z.string().trim().min(2).max(120).default('Super Admin'),
});

export const seedSuperAdmin = async (
  source: NodeJS.ProcessEnv = process.env,
): Promise<'created' | 'skipped'> => {
  const parsed = seedSchema.safeParse(source);
  if (!parsed.success) {
    throw new Error(
      'Provide SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD (min 8 chars) in environment variables.',
    );
  }

  if (Buffer.byteLength(parsed.data.SUPER_ADMIN_PASSWORD, 'utf8') > BCRYPT_MAX_PASSWORD_BYTES) {
    throw new Error('SUPER_ADMIN_PASSWORD must not exceed 72 UTF-8 bytes.');
  }

  await connectDatabase();

  try {
    const email = parsed.data.SUPER_ADMIN_EMAIL.toLowerCase().trim();
    const existing = await findUserByEmail(email);

    if (existing) {
      if (existing.role === UserRole.SUPER_ADMIN) {
        logger.info({ email }, 'Super Admin user already exists, skipping seed');
        return 'skipped';
      }

      throw new Error(
        `Cannot seed Super Admin: account for "${email}" already exists with role "${existing.role}"`,
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.SUPER_ADMIN_PASSWORD, BCRYPT_SALT_ROUNDS);
    await createUser({
      email,
      name: parsed.data.SUPER_ADMIN_NAME,
      passwordHash,
      role: UserRole.SUPER_ADMIN,
    });

    logger.info({ email }, 'Super Admin user seeded successfully');
    return 'created';
  } finally {
    await disconnectDatabase();
  }
};

/* istanbul ignore if */
if (require.main === module) {
  void seedSuperAdmin().catch((err: unknown) => {
    logger.error({ err }, 'Failed to seed Super Admin');
    process.exit(1);
  });
}
