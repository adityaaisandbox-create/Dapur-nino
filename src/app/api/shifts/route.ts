import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

function getTodayWIBStr(): string {
  const now = new Date();
  return now.toLocaleString('en-CA', { timeZone: 'Asia/Jakarta' }).split(',')[0];
}

function getNowWIBStr(): string {
  const now = new Date();
  return now.toLocaleString('sv-SE', { timeZone: 'Asia/Jakarta' }).replace(' ', 'T');
}

function getTomorrowWIBStr(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00+07:00');
  d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0];
}

export async function GET() {
  try {
    const today = getTodayWIBStr();

    // Get current open shift
    const currentShift = await prisma.shift.findFirst({
      where: {
        shiftDate: today,
        status: 'open',
      },
      orderBy: { shiftNumber: 'desc' },
    });

    // Get all shifts for today
    const todayShifts = await prisma.shift.findMany({
      where: { shiftDate: today },
      orderBy: { shiftNumber: 'asc' },
    });

    return NextResponse.json({
      data: {
        current: currentShift || null,
        todayShifts,
      },
    });
  } catch (error) {
    console.error('GET /api/shifts error:', error);
    return NextResponse.json({ error: 'Failed to fetch shifts' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, shift_number, opened_by, closed_by, notes, reason, requested_by, date } = body;

    const today = getTodayWIBStr();
    const nowWib = getNowWIBStr();

    if (action === 'open') {
      // Check if there's already an open shift
      const existingOpen = await prisma.shift.findFirst({
        where: {
          shiftDate: today,
          status: 'open',
        },
      });

      if (existingOpen) {
        return NextResponse.json(
          {
            error: 'SHIFT_ALREADY_OPEN',
            message: `Shift ${existingOpen.shiftNumber} masih terbuka. Tutup shift terlebih dahulu.`,
            currentShift: existingOpen,
          },
          { status: 409 }
        );
      }

      // Determine next shift number (1, 2, or 3)
      const lastShift = await prisma.shift.findFirst({
        where: { shiftDate: today },
        orderBy: { shiftNumber: 'desc' },
        select: { shiftNumber: true },
      });
      const nextShiftNumber = shift_number || ((lastShift?.shiftNumber || 0) + 1);

      if (nextShiftNumber > 3) {
        return NextResponse.json({ error: 'Maksimal 3 shift per hari' }, { status: 400 });
      }

      const newShift = await prisma.shift.create({
        data: {
          shiftDate: today,
          shiftNumber: nextShiftNumber,
          openedAt: nowWib,
          openedBy: opened_by || 'admin',
          status: 'open',
        },
      });

      return NextResponse.json(
        {
          id: newShift.id,
          shift_date: today,
          shift_number: newShift.shiftNumber,
          shift_name: `Shift ${newShift.shiftNumber}`,
          opened_at: newShift.openedAt,
          opened_by: newShift.openedBy,
          status: newShift.status,
        },
        { status: 201 }
      );
    }

    if (action === 'close') {
      // Get current open shift
      const currentShift = await prisma.shift.findFirst({
        where: {
          shiftDate: today,
          status: 'open',
        },
        orderBy: { shiftNumber: 'desc' },
      });

      if (!currentShift) {
        return NextResponse.json({ error: 'Tidak ada shift yang terbuka hari ini' }, { status: 404 });
      }

      // Calculate totals from transaksi in this shift
      const totals = await prisma.transaksi.aggregate({
        where: {
          shiftId: currentShift.id,
          status: 'completed',
        },
        _sum: {
          total: true,
        },
        _count: true,
      });

      // Need to get per-payment-method totals
      const cashTotal = await prisma.transaksi.aggregate({
        where: { shiftId: currentShift.id, status: 'completed', phone: 'Cash' },
        _sum: { total: true },
      });
      const qrisTotal = await prisma.transaksi.aggregate({
        where: { shiftId: currentShift.id, status: 'completed', phone: 'QRIS' },
        _sum: { total: true },
      });
      const transferTotal = await prisma.transaksi.aggregate({
        where: { shiftId: currentShift.id, status: 'completed', phone: { in: ['Dana', 'GoPay', 'ShopeePay'] } },
        _sum: { total: true },
      });

      const closedShift = await prisma.shift.update({
        where: { id: currentShift.id },
        data: {
          closedAt: nowWib,
          closedBy: closed_by || 'admin',
          cashTotal: cashTotal._sum.total || 0,
          qrisTotal: qrisTotal._sum.total || 0,
          transferTotal: transferTotal._sum.total || 0,
          status: 'closed',
        },
      });

      // Audit: record close action
      await prisma.shiftAudit.create({
        data: {
          shiftId: currentShift.id,
          action: 'close',
          reason: closed_by ? `Closed by ${closed_by}` : 'Closed by admin',
          actor: closed_by || 'admin',
        },
      });

      return NextResponse.json({
        ...closedShift,
        total_transaksi: totals._count || 0,
      });
    }

    if (action === 'reopen') {
      if (!reason || reason.length < 10) {
        return NextResponse.json(
          { error: 'REASON_REQUIRED', message: 'Alasan wajib, minimal 10 karakter' },
          { status: 400 }
        );
      }

      // Find the last closed shift for today
      const lastShift = await prisma.shift.findFirst({
        where: { shiftDate: today, status: 'closed' },
        orderBy: { shiftNumber: 'desc' },
      });

      if (!lastShift) {
        return NextResponse.json(
          { error: 'SHIFT_NOT_FOUND', message: 'Tidak ada shift tertutup untuk dibuka kembali' },
          { status: 404 }
        );
      }

      // Check if closed_at is within 15 minutes
      const closedAt = new Date(lastShift.closedAt!);
      const nowDate = new Date(nowWib + '+07:00');
      const timeDiffMinutes = (nowDate.getTime() - closedAt.getTime()) / (1000 * 60);

      if (timeDiffMinutes > 15) {
        return NextResponse.json(
          { error: 'REOPEN_WINDOW_EXPIRED', message: `Jendela reopen habis, maksimal 15 menit` },
          { status: 403 }
        );
      }

      // Check if there are shifts with higher number (later shifts already opened)
      const higherShiftExists = await prisma.shift.findFirst({
        where: {
          shiftDate: today,
          shiftNumber: { gt: lastShift.shiftNumber },
          status: 'open',
        },
      });

      if (higherShiftExists) {
        return NextResponse.json(
          { error: 'LATER_SHIFT_EXISTS', message: 'Tidak bisa reopen shift ini karena shift berikutnya sudah terbuka' },
          { status: 409 }
        );
      }

      // Reopen the shift - clear closed fields, keep totals
      const reopenedShift = await prisma.shift.update({
        where: { id: lastShift.id },
        data: {
          closedAt: null,
          closedBy: null,
          status: 'open',
        },
      });

      // Audit: record reopen action
      await prisma.shiftAudit.create({
        data: {
          shiftId: lastShift.id,
          action: 'reopen',
          reason,
          actor: requested_by || 'admin',
        },
      });

      return NextResponse.json({
        success: true,
        shift_id: reopenedShift.id,
        shift_number: reopenedShift.shiftNumber,
        status: reopenedShift.status,
        reopened_at: nowWib,
        reason,
        actor: requested_by || 'admin',
      });
    }

    if (action === 'rekap') {
      const targetDate = date || today;
      const tomorrow = getTomorrowWIBStr(targetDate);

      const shifts = await prisma.shift.findMany({
        where: { shiftDate: targetDate },
        orderBy: { shiftNumber: 'asc' },
      });

      // Get overall rekap - use waktu string comparison
      const rekap = await prisma.transaksi.aggregate({
        where: {
          waktu: {
            gte: targetDate + ' 00:00:00',
            lt: tomorrow + ' 00:00:00',
          },
          status: 'completed',
        },
        _sum: { total: true },
        _count: true,
      });

      // Get per-payment-method totals
      const cashTotal = await prisma.transaksi.aggregate({
        where: {
          waktu: { gte: targetDate + ' 00:00:00', lt: tomorrow + ' 00:00:00' },
          status: 'completed',
          phone: 'Cash',
        },
        _sum: { total: true },
      });
      const qrisTotal = await prisma.transaksi.aggregate({
        where: {
          waktu: { gte: targetDate + ' 00:00:00', lt: tomorrow + ' 00:00:00' },
          status: 'completed',
          phone: 'QRIS',
        },
        _sum: { total: true },
      });
      const transferTotal = await prisma.transaksi.aggregate({
        where: {
          waktu: { gte: targetDate + ' 00:00:00', lt: tomorrow + ' 00:00:00' },
          status: 'completed',
          phone: { in: ['Dana', 'GoPay', 'ShopeePay'] },
        },
        _sum: { total: true },
      });

      // Get per-shift breakdown
      const shiftBreakdown = await Promise.all(
        shifts.map(async (shift) => {
          const shiftTotals = await prisma.transaksi.aggregate({
            where: { shiftId: shift.id, status: 'completed' },
            _sum: { total: true },
            _count: true,
          });
          const shiftCash = await prisma.transaksi.aggregate({
            where: { shiftId: shift.id, status: 'completed', phone: 'Cash' },
            _sum: { total: true },
          });
          const shiftQris = await prisma.transaksi.aggregate({
            where: { shiftId: shift.id, status: 'completed', phone: 'QRIS' },
            _sum: { total: true },
          });
          const shiftTransfer = await prisma.transaksi.aggregate({
            where: { shiftId: shift.id, status: 'completed', phone: { in: ['Dana', 'GoPay', 'ShopeePay'] } },
            _sum: { total: true },
          });

          return {
            ...shift,
            cash_total: shiftCash._sum.total || 0,
            qris_total: shiftQris._sum.total || 0,
            transfer_total: shiftTransfer._sum.total || 0,
            shift_total: shiftTotals._sum.total || 0,
            total_transaksi: shiftTotals._count || 0,
          };
        })
      );

      return NextResponse.json({
        date: targetDate,
        rekap: {
          cash_total: cashTotal._sum.total || 0,
          qris_total: qrisTotal._sum.total || 0,
          transfer_total: transferTotal._sum.total || 0,
          grand_total: rekap._sum.total || 0,
          total_transaksi: rekap._count || 0,
        },
        shifts: shiftBreakdown,
      });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: unknown) {
    console.error('POST /api/shifts error:', error);
    return NextResponse.json({ error: 'Failed to process shift action' }, { status: 500 });
  }
}