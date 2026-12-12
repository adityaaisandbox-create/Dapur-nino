import { prisma } from './src/lib/prisma';

async function testSimple() {
  try {
    console.log('=== Simple Stock Movement Test ===\n');
    
    // Check current stock
    const stockBefore = await prisma.stock.findFirst({ where: { name: 'Donat' } });
    console.log(`Stock before - Donat: ${stockBefore?.currentQty} pcs`);
    
    // Direct test: update stock + create movement
    await prisma.$transaction(async (tx) => {
      // Update stock
      await tx.stock.update({
        where: { id: 1 },
        data: { currentQty: { decrement: 1 } },
      });
      
      // Create movement
      const movement = await tx.stockMovement.create({
        data: {
          stockId: 1,
          movementType: 'out',
          quantity: 1,
          referenceType: 'transaksi',
          referenceId: 999,
          unitCost: 5000,
          totalCost: 5000,
          waktu: new Date(),
          createdBy: 'test',
        },
      });
      console.log('Movement created:', movement);
    });
    
    // Check stock after
    const stockAfter = await prisma.stock.findFirst({ where: { name: 'Donat' } });
    console.log(`Stock after - Donat: ${stockAfter?.currentQty} pcs`);
    
    // Check movements
    const movements = await prisma.stockMovement.findMany({
      where: { referenceId: 999 },
    });
    console.log('Movements for referenceId 999:', movements);
    
  } catch (error) {
    console.error('Test failed:', error);
  } finally {
    await prisma.$disconnect();
  }
}

testSimple();