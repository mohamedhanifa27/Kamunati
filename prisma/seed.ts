import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const adminEmail = 'admin@kamunati.com';
  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
  
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash('admin123', 10);
    await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash,
        role: 'ADMIN',
        preferences: JSON.stringify({
          theme: 'dark',
          accentColor: '#e50914'
        })
      }
    });
    console.log('Created admin user: admin@kamunati.com (password: admin123)');
  } else {
    console.log('Admin user already exists');
  }

  const userEmail = 'testerprime@kamunati.com';
  const existingUser = await prisma.user.findUnique({ where: { email: userEmail } });
  if (!existingUser) {
    const userHash = await bcrypt.hash('tester123', 10);
    await prisma.user.create({
      data: {
        email: userEmail,
        passwordHash: userHash,
        role: 'USER',
        preferences: JSON.stringify({
          displayName: 'Tester Prime'
        })
      }
    });
    console.log('Created test user: testerprime@kamunati.com (password: tester123)');
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
