import { NextRequest, NextResponse } from 'next/server';
import { getDb, initDb } from '@/lib/db/schema';

export async function GET() {
  try {
    await initDb();
    const db = await getDb();

    // Get today's date in WIB
    const today = new Date().toLocaleString('en-CA', { timeZone: 'Asia/Jakarta' }).split(',')[0];

    // Get current open shift
    const currentShift = await db.get(
      `SELECT * FROM shifts WHERE shift_date = ? AND status = 'open' ORDER BY shift_number DESC LIMIT 1`,
      [today]
    );

    // Get all shifts for today
    const todayShifts = await db.all(
      `SELECT * FROM shifts WHERE shift_date = ? ORDER BY shift_number ASC`,
      [today]
    );

    return NextResponse.json({ 
      data: { 
        current: currentShift || null,
        todayShifts 
      } 
    });
  } catch (error) {
    console.error('GET /api/shifts error:', error);
    return NextResponse.json({ error: 'Failed to fetch shifts' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await initDb();
    const db = await getDb();

    const body = await req.json();
    const { action, shift_number, opened_by, closed_by, notes } = body;

    // Get today's date in WIB
    const now = new Date();
    const today = now.toLocaleString('en-CA', { timeZone: 'Asia/Jakarta' }).split(',')[0];
    const nowWib = now.toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta' }).replace(' ', 'T');

    if (action === 'open') {
      // Check if there's already an open shift
      const existingOpen = await db.get(
        `SELECT * FROM shifts WHERE shift_date = ? AND status = 'open' LIMIT 1`,
        [today]
      );

      if (existingOpen) {
        return NextResponse.json({ 
          error: 'SHIFT_ALREADY_OPEN', 
          message: `Shift ${existingOpen.shift_number} masih terbuka. Tutup shift terlebih dahulu.`,
          currentShift: existingOpen 
        }, { status: 409 });
      }

      // Determine next shift number (1, 2, or 3)
      const lastShift = await db.get(
        `SELECT MAX(shift_number) as max_num FROM shifts WHERE shift_date = ?`,
        [today]
      );
      const nextShiftNumber = shift_number || ((lastShift?.max_num || 0) + 1);

      if (nextShiftNumber > 3) {
        return NextResponse.json({ error: 'Maksimal 3 shift per hari' }, { status: 400 });
      }

      const result = await db.run(
        `INSERT INTO shifts (shift_date, shift_number, opened_at, opened_by, status)
         VALUES (?, ?, ?, ?, 'open')`,
        [today, nextShiftNumber, nowWib, opened_by || 'admin']
      );

      return NextResponse.json({ 
        id: result.lastID,
        shift_date: today,
        shift_number: nextShiftNumber,
        shift_name: `Shift ${nextShiftNumber}`,
        opened_at: nowWib,
        opened_by: opened_by || 'admin',
        status: 'open'
      }, { status: 201 });
    }

    if (action === 'close') {
      // Get current open shift
      const currentShift = await db.get(
        `SELECT * FROM shifts WHERE shift_date = ? AND status = 'open' ORDER BY shift_number DESC LIMIT 1`,
        [today]
      );

      if (!currentShift) {
        return NextResponse.json({ error: 'Tidak ada shift yang terbuka hari ini' }, { status: 404 });
      }

      // Calculate totals from transaksi in this shift
      const totals = await db.get(
        `SELECT
           SUM(CASE WHEN payment_method = 'Cash' THEN total ELSE 0 END) as cash_total,
           SUM(CASE WHEN payment_method = 'QRIS' THEN total ELSE 0 END) as qris_total,
           SUM(CASE WHEN payment_method IN ('Dana', 'GoPay', 'ShopeePay') THEN total ELSE 0 END) as transfer_total,
           COUNT(*) as total_transaksi
         FROM transaksi
         WHERE shift_id = ? AND status = 'completed'`,
        [currentShift.id]
      );

      await db.run(
        `UPDATE shifts SET
           closed_at = ?,
           closed_by = ?,
           cash_total = ?,
           qris_total = ?,
           transfer_total = ?,
           status = 'closed',
           updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [
          nowWib,
          closed_by || 'admin',
          totals?.cash_total || 0,
          totals?.qris_total || 0,
          totals?.transfer_total || 0,
          currentShift.id
        ]
      );

      // Audit: record close action
      await db.run(
        `INSERT INTO shift_audit (shift_id, action, reason, actor)
         VALUES (?, 'close', ?, ?)`,
        [currentShift.id, closed_by ? `Closed by ${closed_by}` : 'Closed by admin', closed_by || 'admin']
      );

      const closedShift = await db.get('SELECT * FROM shifts WHERE id = ?', [currentShift.id]);

      return NextResponse.json({
        ...closedShift,
        total_transaksi: totals?.total_transaksi || 0
      });
    }

    if (action === 'reopen') {
      const { reason, requested_by } = body;

      // Check reason is required (min 10 chars)
      if (!reason || reason.length < 10) {
        return NextResponse.json(
          { error: 'REASON_REQUIRED', message: 'Alasan wajib, minimal 10 karakter' },
          { status: 400 }
        );
      }

      // Get today's date in WIB
      const today = now.toLocaleString('en-CA', { timeZone: 'Asia/Jakarta' }).split(',')[0];

      // Find the last closed shift for today (already has a reopen_count or reopened_at check)
      const lastShift = await db.get(
        `SELECT * FROM shifts
         WHERE shift_date = ? AND status = 'closed'
         ORDER BY shift_number DESC LIMIT 1`,
        [today]
      );

      if (!lastShift) {
        return NextResponse.json(
          { error: 'SHIFT_NOT_FOUND', message: 'Tidak ada shift tertutup untuk dibuka kembali' },
          { status: 404 }
        );
      }

      // Check if closed_at is within 15 minutes
      const closedAt = new Date(lastShift.closed_at);
      const nowDate = new Date(nowWib);
      const timeDiffMinutes = (nowDate.getTime() - closedAt.getTime()) / (1000 * 60);

      if (timeDiffMinutes > 15) {
        return NextResponse.json(
          { error: 'REOPEN_WINDOW_EXPIRED', message: `Jendela reopen habis, maksimal 15 menit` },
          { status: 403 }
        );
      }

      // Check if there are shifts with higher number (later shifts already opened)
      const higherShiftExists = await db.get(
        `SELECT 1 FROM shifts
         WHERE shift_date = ? AND shift_number > ? AND status = 'open'
         LIMIT 1`,
        [today, lastShift.shift_number]
      );

      if (higherShiftExists) {
        return NextResponse.json(
          { error: 'LATER_SHIFT_EXISTS', message: 'Tidak bisa reopen shift ini karena shift berikutnya sudah terbuka' },
          { status: 409 }
        );
      }

      // Calculate totals from transaksi in this shift (reopened)
      const totals = await db.get(
        `SELECT
           SUM(CASE WHEN payment_method = 'Cash' THEN total ELSE 0 END) as cash_total,
           SUM(CASE WHEN payment_method = 'QRIS' THEN total ELSE 0 END) as qris_total,
           SUM(CASE WHEN payment_method IN ('Dana', 'GoPay', 'ShopeePay') THEN total ELSE 0 END) as transfer_total,
           COUNT(*) as total_transaksi
         FROM transaksi
         WHERE shift_id = ? AND status = 'completed'`,
        [lastShift.id]
      );

      // Note: We DON'T update totals on reopen - totals are preserved from close.
      // Only status, closed_at, closed_by are cleared so new transactions link correctly.

      await db.run(
        `UPDATE shifts SET
           closed_at = NULL,
           closed_by = NULL,
           status = 'open',
           updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [lastShift.id]
      );

      // Audit: record reopen action
      await db.run(
        `INSERT INTO shift_audit (shift_id, action, reason, actor)
         VALUES (?, 'reopen', ?, ?)`,
        [lastShift.id, reason, requested_by || 'admin']
      );

      const reopenedShift = await db.get('SELECT * FROM shifts WHERE id = ?', [lastShift.id]);

      return NextResponse.json({
        success: true,
        shift_id: reopenedShift.id,
        shift_number: reopenedShift.shift_number,
        status: reopenedShift.status,
        reopened_at: nowWib,
        reason,
        actor: requested_by || 'admin'
      });
    }

    if (action === 'rekap') {
      const { date } = body;
      const targetDate = date || today;

      const shifts = await db.all(
        `SELECT * FROM shifts WHERE shift_date = ? ORDER BY shift_number ASC`,
        [targetDate]
      );

      const rekap = await db.get(
        `SELECT 
           SUM(CASE WHEN payment_method = 'Cash' THEN total ELSE 0 END) as cash_total,
           SUM(CASE WHEN payment_method = 'QRIS' THEN total ELSE 0 END) as qris_total,
           SUM(CASE WHEN payment_method IN ('Dana', 'GoPay', 'ShopeePay') THEN total ELSE 0 END) as transfer_total,
           SUM(total) as grand_total,
           COUNT(*) as total_transaksi
         FROM transaksi 
         WHERE DATE(waktu) = ? AND status = 'completed'`,
        [targetDate]
      );

      // Get per-shift breakdown
      const shiftBreakdown = await Promise.all(
        shifts.map(async (shift) => {
          const shiftTotals = await db.get(
            `SELECT 
               SUM(CASE WHEN payment_method = 'Cash' THEN total ELSE 0 END) as cash_total,
               SUM(CASE WHEN payment_method = 'QRIS' THEN total ELSE 0 END) as qris_total,
               SUM(CASE WHEN payment_method IN ('Dana', 'GoPay', 'ShopeePay') THEN total ELSE 0 END) as transfer_total,
               SUM(total) as shift_total,
               COUNT(*) as total_transaksi
             FROM transaksi 
             WHERE shift_id = ? AND status = 'completed'`,
            [shift.id]
          );
          return { ...shift, ...shiftTotals };
        })
      );

      return NextResponse.json({ 
        date: targetDate,
        rekap: rekap || { cash_total: 0, qris_total: 0, transfer_total: 0, grand_total: 0, total_transaksi: 0 },
        shifts: shiftBreakdown
      });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: unknown) {
    console.error('POST /api/shifts error:', error);
    return NextResponse.json({ error: 'Failed to process shift action' }, { status: 500 });
  }
}