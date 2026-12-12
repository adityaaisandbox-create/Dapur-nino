import { prisma } from './src/lib/prisma';

async function testShift() {
  try {
    const shift = await prisma.shift.findFirst({
      where: { shiftDate: '2026-12-11', status: 'open' },
      orderBy: { shiftNumber: 'desc' },
    });
    console.log('Shift:', shift);
  } catch (error) {
    console.error('Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

testShift();