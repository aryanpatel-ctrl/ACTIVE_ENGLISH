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

function band(value: number) {
  return value.toFixed(1);
}

async function seedDemoMockResults(adminId: string) {
  const readingPaper = await prisma.paper.findFirst({
    where: { skill: 'reading', status: 'published' },
    orderBy: { updatedAt: 'desc' },
  });

  const demoStudents = await Promise.all([
    upsertUser({
      email: 'aarya.shah@activeenglish.in',
      fullName: 'Aarya Shah',
      role: 'student',
      password: 'Student123!',
    }),
    upsertUser({
      email: 'meher.khan@activeenglish.in',
      fullName: 'Meher Khan',
      role: 'student',
      password: 'Student123!',
    }),
    upsertUser({
      email: 'vihaan.rao@activeenglish.in',
      fullName: 'Vihaan Rao',
      role: 'student',
      password: 'Student123!',
    }),
    upsertUser({
      email: 'sara.patel@activeenglish.in',
      fullName: 'Sara Patel',
      role: 'student',
      password: 'Student123!',
    }),
    upsertUser({
      email: 'kabir.mehta@activeenglish.in',
      fullName: 'Kabir Mehta',
      role: 'student',
      password: 'Student123!',
    }),
    upsertUser({
      email: 'anaya.joshi@activeenglish.in',
      fullName: 'Anaya Joshi',
      role: 'student',
      password: 'Student123!',
    }),
    upsertUser({
      email: 'dev.nair@activeenglish.in',
      fullName: 'Dev Nair',
      role: 'student',
      password: 'Student123!',
    }),
    upsertUser({
      email: 'isha.verma@activeenglish.in',
      fullName: 'Isha Verma',
      role: 'student',
      password: 'Student123!',
    }),
  ]);

  const demoStudent = await prisma.user.findUnique({
    where: { email: 'student@activeenglish.in' },
  });
  const students = demoStudent ? [demoStudent, ...demoStudents] : demoStudents;

  const existing = await prisma.mockTest.findFirst({
    where: { title: 'September Full Mock — Demo Results' },
  });

  const mock =
    existing ??
    (await prisma.mockTest.create({
      data: {
        title: 'September Full Mock — Demo Results',
        instructions:
          'Full four-skill institute mock. Writing Task 1 and Task 2 require faculty review before overall release.',
        readingPaperId: readingPaper?.id,
        status: 'completed',
        audienceMode: 'selected',
        scheduledLaunchAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
        availableUntil: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
        createdById: adminId,
      },
    }));

  await prisma.mockTest.update({
    where: { id: mock.id },
    data: {
      status: 'completed',
      readingPaperId: readingPaper?.id ?? mock.readingPaperId,
      scheduledLaunchAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      availableUntil: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
      instructions:
        'Full four-skill institute mock. Writing Task 1 and Task 2 require faculty review before overall release.',
    },
  });

  const rows = [
    {
      email: 'aarya.shah@activeenglish.in',
      status: 'completed' as const,
      reading: 7.5,
      listening: 7.0,
      writing: 6.5,
      overall: 7.0,
      review: 'completed' as const,
      submittedHoursAgo: 30,
    },
    {
      email: 'meher.khan@activeenglish.in',
      status: 'completed' as const,
      reading: 6.5,
      listening: 6.0,
      writing: 6.0,
      overall: 6.0,
      review: 'pending' as const,
      submittedHoursAgo: 20,
    },
    {
      email: 'vihaan.rao@activeenglish.in',
      status: 'completed' as const,
      reading: 8.0,
      listening: 7.5,
      writing: 7.0,
      overall: 7.5,
      review: 'completed' as const,
      submittedHoursAgo: 18,
    },
    {
      email: 'sara.patel@activeenglish.in',
      status: 'completed' as const,
      reading: 5.5,
      listening: 6.0,
      writing: 5.5,
      overall: 5.5,
      review: 'pending' as const,
      submittedHoursAgo: 12,
    },
    {
      email: 'kabir.mehta@activeenglish.in',
      status: 'in_progress' as const,
      reading: 6.0,
      listening: 5.5,
      writing: null,
      overall: null,
      review: 'none' as const,
      submittedHoursAgo: null,
    },
    {
      email: 'anaya.joshi@activeenglish.in',
      status: 'completed' as const,
      reading: 7.0,
      listening: 7.5,
      writing: 7.0,
      overall: 7.0,
      review: 'pending' as const,
      submittedHoursAgo: 8,
    },
    {
      email: 'dev.nair@activeenglish.in',
      status: 'not_started' as const,
      reading: null,
      listening: null,
      writing: null,
      overall: null,
      review: 'none' as const,
      submittedHoursAgo: null,
    },
    {
      email: 'isha.verma@activeenglish.in',
      status: 'completed' as const,
      reading: 6.0,
      listening: 6.5,
      writing: 6.5,
      overall: 6.5,
      review: 'completed' as const,
      submittedHoursAgo: 6,
    },
    {
      email: 'student@activeenglish.in',
      status: 'in_progress' as const,
      reading: 6.5,
      listening: null,
      writing: null,
      overall: null,
      review: 'none' as const,
      submittedHoursAgo: null,
    },
  ];

  for (const row of rows) {
    const student = students.find((item) => item.email === row.email);
    if (!student) continue;

    await prisma.mockTestAssignment.upsert({
      where: {
        mockTestId_studentId: {
          mockTestId: mock.id,
          studentId: student.id,
        },
      },
      update: {
        status: row.status,
        readingBandScore: row.reading == null ? null : band(row.reading),
        listeningBandScore: row.listening == null ? null : band(row.listening),
        writingBandScore: row.writing == null ? null : band(row.writing),
        overallBandScore: row.overall == null ? null : band(row.overall),
        writingReviewStatus: row.review,
        submittedAt:
          row.submittedHoursAgo == null
            ? null
            : new Date(Date.now() - row.submittedHoursAgo * 60 * 60 * 1000),
      },
      create: {
        mockTestId: mock.id,
        studentId: student.id,
        status: row.status,
        readingBandScore: row.reading == null ? null : band(row.reading),
        listeningBandScore: row.listening == null ? null : band(row.listening),
        writingBandScore: row.writing == null ? null : band(row.writing),
        overallBandScore: row.overall == null ? null : band(row.overall),
        writingReviewStatus: row.review,
        submittedAt:
          row.submittedHoursAgo == null
            ? null
            : new Date(Date.now() - row.submittedHoursAgo * 60 * 60 * 1000),
      },
    });
  }

  // eslint-disable-next-line no-console
  console.log(`Seeded demo mock results → ${mock.title} (${mock.id})`);
}

async function main() {
  const admin = await upsertUser({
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

  await seedDemoMockResults(admin.id);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
