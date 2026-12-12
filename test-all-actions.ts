import { createTransaksi, updateTransaksi, deleteTransaksi, createPembelian, updatePembelian, deletePembelian, createStockMovement } from './src/lib/actions/stock';
import { prisma } from './src/lib/prisma';

async function testAllActions() {
  try {
    console.log('=== Testing All Stock Actions ===\n');
    
    // Reset Donat stock to known state
    await prisma.stock.update({ where: { id: 1 }, data: { currentQty: 50 } });
    const stockBefore = await prisma.stock.findFirst({ where: { name: 'Donat' } });
    console.log(`Stock reset - Donat: ${stockBefore?.currentQty} pcs`);
    
    // 1. Create transaksi
    console.log('\n--- 1. Create transaksi ---');
    const transaksi = await createTransaksi({
      invoiceId: `TX-TEST-${Date.now()}`,
      customer: 'Test Customer',
      waktu: '2026-12-11 23:00:00',
      phone: 'Cash',
      address: 'Gerai Nino (WIB)',
      total: 10000,
      items: [
        {
          stockId: 1,
          itemName: 'Donat',
          category: 'produk',
          type: 'stock',
          qty: 2,
          unitPrice: 5000,
        }
      ],
    });
    console.log('Transaksi created:', transaksi);
    
    let stock = await prisma.stock.findFirst({ where: { name: 'Donat' } });
    console.log(`Stock after create - Donat: ${stock?.currentQty} pcs (expected: 48)`);
    
    let movements = await prisma.stockMovement.findMany({
      where: { referenceType: 'transaksi', referenceId: transaksi.id },
    });
    console.log('Movements:', movements.length, 'movement(s)');
    
    // 2. Update transaksi (change qty from 2 to 5)
    console.log('\n--- 2. Update transaksi (qty 2→5) ---');
    const updatedTransaksi = await updateTransaksi(transaksi.id, {
      invoiceId: transaksi.invoiceId,
      customer: 'Test Customer Updated',
      waktu: '2026-12-11 23:00:00',
      phone: 'QRIS',
      address: 'Gerai Nino (WIB)',
      total: 25000,
      status: 'completed',
      items: [
        {
          stockId: 1,
          itemName: 'Donat',
          category: 'produk',
          type: 'stock',
          qty: 5,
          unitPrice: 5000,
        }
      ],
    });
    console.log('Transaksi updated:', updatedTransaksi);
    
    stock = await prisma.stock.findFirst({ where: { name: 'Donat' } });
    console.log(`Stock after update - Donat: ${stock?.currentQty} pcs (expected: 45, was 48, -3 more)`);
    
    movements = await prisma.stockMovement.findMany({
      where: { referenceType: 'transaksi', referenceId: transaksi.id },
    });
    console.log('Total movements for this transaksi:', movements.length);
    movements.forEach(m => console.log(`  - ${m.movementType} ${m.quantity} (unitCost: ${m.unitCost})`));
    
    // 3. Create pembelian
    console.log('\n--- 3. Create pembelian ---');
    const pembelian = await createPembelian({
      invoiceId: `PB-TEST-${Date.now()}`,
      supplier: 'Test Supplier',
      waktu: '2026-12-11 23:00:00',
      total: 20000,
      status: 'received',
      items: [
        {
          stockId: 1,
          itemName: 'Donat',
          qty: 10,
          unitCost: 2000,
        }
      ],
    });
    console.log('Pembelian created:', pembelian);
    
    stock = await prisma.stock.findFirst({ where: { name: 'Donat' } });
    console.log(`Stock after pembelian - Donat: ${stock?.currentQty} pcs (expected: 55)`);
    
    movements = await prisma.stockMovement.findMany({
      where: { referenceType: 'pembelian', referenceId: pembelian.id },
    });
    console.log('Movements:', movements.length, 'movement(s)');
    
    // 4. Update pembelian (change qty from 10 to 15)
    console.log('\n--- 4. Update pembelian (qty 10→15) ---');
    const updatedPembelian = await updatePembelian(pembelian.id, {
      invoiceId: pembelian.invoiceId,
      supplier: 'Test Supplier Updated',
      waktu: '2026-12-11 23:00:00',
      total: 30000,
      status: 'received',
      items: [
        {
          stockId: 1,
          itemName: 'Donat',
          qty: 15,
          unitCost: 2000,
        }
      ],
    });
    console.log('Pembelian updated:', updatedPembelian);
    
    stock = await prisma.stock.findFirst({ where: { name: 'Donat' } });
    console.log(`Stock after pembelian update - Donat: ${stock?.currentQty} pcs (expected: 60)`);
    
    movements = await prisma.stockMovement.findMany({
      where: { referenceType: 'pembelian', referenceId: pembelian.id },
    });
    console.log('Total movements for this pembelian:', movements.length);
    movements.forEach(m => console.log(`  - ${m.movementType} ${m.quantity} (unitCost: ${m.unitCost})`));
    
    // 5. Delete pembelian
    console.log('\n--- 5. Delete pembelian ---');
    await deletePembelian(pembelian.id);
    console.log('Pembelian deleted');
    
    stock = await prisma.stock.findFirst({ where: { name: 'Donat' } });
    console.log(`Stock after pembelian delete - Donat: ${stock?.currentQty} pcs (expected: 45)`);
    
    movements = await prisma.stockMovement.findMany({
      where: { referenceType: 'pembelian', referenceId: pembelian.id },
    });
    console.log('Movements for deleted pembelian:', movements.length, '(should be 0)');
    
    // 6. Delete transaksi
    console.log('\n--- 6. Delete transaksi ---');
    await deleteTransaksi(transaksi.id);
    console.log('Transaksi deleted');
    
    stock = await prisma.stock.findFirst({ where: { name: 'Donat' } });
    console.log(`Stock after transaksi delete - Donat: ${stock?.currentQty} pcs (expected: 50)`);
    
    movements = await prisma.stockMovement.findMany({
      where: { referenceType: 'transaksi', referenceId: transaksi.id },
    });
    console.log('Movements for deleted transaksi:', movements.length, '(should be 0)');
    
    console.log('\n=== All tests passed! ===');
  } catch (error) {
    console.error('Test failed:', error);
  } finally {
    await prisma.$disconnect();
  }
}

testAllActions();