import prisma from './src/lib/prisma';

async function testConnection() {
  try {
    console.log('Testing Prisma connection to SQLite...');
    
    const stockCount = await prisma.stock.count();
    console.log(`Stock count: ${stockCount}`);
    
    const transaksiCount = await prisma.transaksi.count();
    console.log(`Transaksi count: ${transaksiCount}`);
    
    const stockMovementCount = await prisma.stockMovement.count();
    console.log(`Stock Movement count: ${stockMovementCount}`);
    
    const pembelianCount = await prisma.pembelian.count();
    console.log(`Pembelian count: ${pembelianCount}`);
    
    // Test a query with relation
    const stocks = await prisma.stock.findMany({
      take: 5,
      include: {
        _count: {
          select: { stockMovement: true, transaksiItems: true }
        }
      }
    });
    console.log('\nSample stocks:', JSON.stringify(stocks, null, 2));
    
    console.log('\n✅ Prisma connection successful!');
  } catch (error) {
    console.error('❌ Prisma connection failed:', error);
  } finally {
    await prisma.$disconnect();
  }
}

testConnection();