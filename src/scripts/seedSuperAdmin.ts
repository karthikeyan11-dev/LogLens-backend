import 'dotenv/config';

import bcrypt from 'bcrypt';
import { z } from 'zod';

import { connectDatabase, disconnectDatabase } from '../config/database';
import { UserRole } from '../constants/roles';
import { createUser, findUserByEmail } from '../repo/user.repo';
import { logger } from '../utils/logger';

const seedSchema = z.object({
  SUPER_ADMIN_EMAIL: z.string().email(),
  SUPER_ADMIN_PASSWORD: z.string().min(8),
  SUPER_ADMIN_NAME: z.string().min(2).default('Super Admin'),
});

const BCRYPT_SALT_ROUNDS = 12;

const run = async (): Promise<void> => {
  const parsed = seedSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(
      'Provide SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD (min 8 chars) in environment variables.',
    );
  }

  await connectDatabase();

  const email = parsed.data.SUPER_ADMIN_EMAIL.toLowerCase().trim();
  const existing = await findUserByEmail(email);
  if (existing) {
    logger.warn({ email, role: existing.role }, 'Super Admin user already exists, skipping seed');
    await disconnectDatabase();
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.SUPER_ADMIN_PASSWORD, BCRYPT_SALT_ROUNDS);
  await createUser({
    email,
    name: parsed.data.SUPER_ADMIN_NAME,
    passwordHash,
    role: UserRole.SUPER_ADMIN,
  });

  logger.info({ email }, 'Super Admin user seeded successfully');
  await disconnectDatabase();
};

void run().catch((err: unknown) => {
  logger.error({ err }, 'Failed to seed Super Admin');
  process.exit(1);
});
