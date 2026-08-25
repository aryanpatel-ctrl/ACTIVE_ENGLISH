import { PrismaClient, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

async function upsertUser(input: {
  email: string;
  fullName: string;
  role: UserRole;
  password: string;
}) {
  const passwordHash = await argon2.hash(input.password);
  return prisma.user.upsert({
    where: { email: input.email },
    update: {
      fullName: input.fullName,
      role: input.role,
      passwordHash,
      status: 'active',
    },
    create: {
      email: input.email,
      fullName: input.fullName,
      role: input.role,
      passwordHash,
      status: 'active',
    },
  });
}

async function main() {
  await upsertUser({
    email: 'admin@activeenglish.in',
    fullName: 'Platform Admin',
    role: 'admin',
    password: 'Admin123!',
  });

  await upsertUser({
    email: 'faculty@activeenglish.in',
    fullName: 'Demo Faculty',
    role: 'faculty',
    password: 'Faculty123!',
  });

  await upsertUser({
    email: 'student@activeenglish.in',
    fullName: 'Demo Student',
    role: 'student',
    password: 'Student123!',
  });

  // eslint-disable-next-line no-console
  console.log('Seeded admin / faculty / student demo users');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
