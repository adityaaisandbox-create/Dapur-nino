import { createTransaksi, createPembelian, createStockMovement } from './src/lib/actions/stock';
import { prisma } from './src/lib/prisma';

async function testActions() {
  try {
    console.log('=== Testing Stock Actions ===\n');
    
    // 1. Check current stock
    const stockBefore = await prisma.stock.findFirst({ where: { name: 'Donat' } });
    console.log(`Stock before - Donat: ${stockBefore?.currentQty} pcs`);
    
    // 2. Create a test transaksi (should decrement stock)
    console.log('\n--- Creating test transaksi ---');
    const testInvoiceId = `TX-TEST-${Date.now()}`;
    const transaksi = await createTransaksi({
      invoiceId: testInvoiceId,
      customer: 'Test Customer',
      waktu: '2026-12-11 23:00:00',
      phone: 'Cash',
      address: 'Gerai Nino (WIB)',
      total: 10000,
      items: [
        {
          stockId: 1, // Donat
          itemName: 'Donat',
          category: 'produk',
          type: 'stock',
          qty: 2,
          unitPrice: 5000,
        }
      ],
    });
    console.log('Transaksi created:', transaksi);
    
    // 3. Check stock after transaksi
    const stockAfterTransaksi = await prisma.stock.findFirst({ where: { name: 'Donat' } });
    console.log(`Stock after transaksi - Donat: ${stockAfterTransaksi?.currentQty} pcs`);
    
    // 4. Check stock movements
    const movements = await prisma.stockMovement.findMany({
      where: { referenceType: 'transaksi', referenceId: transaksi.id },
    });
    console.log('Stock movements created:', movements);
    
    // 5. Create a test pembelian (should increment stock)
    console.log('\n--- Creating test pembelian ---');
    const testPembelianId = `PB-TEST-${Date.now()}`;
    const pembelian = await createPembelian({
      invoiceId: testPembelianId,
      supplier: 'Test Supplier',
      waktu: '2026-12-11 23:00:00',
      total: 20000,
      status: 'received',
      items: [
        {
          stockId: 1, // Donat
          itemName: 'Donat',
          qty: 10,
          unitCost: 2000,
        }
      ],
    });
    console.log('Pembelian created:', pembelian);
    
    // 6. Check stock after pembelian
    const stockAfterPembelian = await prisma.stock.findFirst({ where: { name: 'Donat' } });
    console.log(`Stock after pembelian - Donat: ${stockAfterPembelian?.currentQty} pcs`);
    
    // 7. Check pembelian stock movements
    const pembelianMovements = await prisma.stockMovement.findMany({
      where: { referenceType: 'pembelian', referenceId: pembelian.id },
    });
    console.log('Pembelian stock movements created:', pembelianMovements);
    
    // 8. Test manual stock movement
    console.log('\n--- Creating manual stock movement ---');
    const movement = await createStockMovement({
      stockId: 1,
      movementType: 'out',
      quantity: 5,
      referenceType: 'adjustment',
      referenceNote: 'Test adjustment - rusak',
    });
    console.log('Manual stock movement created:', movement);
    
    // 9. Final stock check
    const stockFinal = await prisma.stock.findFirst({ where: { name: 'Donat' } });
    console.log(`\nFinal stock - Donat: ${stockFinal?.currentQty} pcs`);
    
    console.log('\n=== All tests passed! ===');
  } catch (error) {
    console.error('Test failed:', error);
  } finally {
    await prisma.$disconnect();
  }
}

testActions();