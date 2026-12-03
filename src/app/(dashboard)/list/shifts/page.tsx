"use client";

import { useState, useEffect, useMemo } from "react";
import { useShift, type Shift } from "@/hooks/useShift";
import Table from "@/components/Table";
import TableSearch from "@/components/TableSearch";
import DateRangePicker from "@/components/DateRangePicker";
import Image from "next/image";
import { role } from "@/lib/data";

const columns = [
  {
    header: "Tanggal",
    accessor: "shift_date",
  },
  {
    header: "Shift",
    accessor: "shift_name",
  },
  {
    header: "Buka",
    accessor: "opened_at",
    className: "hidden md:table-cell",
  },
  {
    header: "Tutup",
    accessor: "closed_at",
    className: "hidden md:table-cell",
  },
  {
    header: "Cash",
    accessor: "cash_total",
    className: "hidden lg:table-cell",
  },
  {
    header: "QRIS",
    accessor: "qris_total",
    className: "hidden lg:table-cell",
  },
  {
    header: "Transfer",
    accessor: "transfer_total",
    className: "hidden lg:table-cell",
  },
  {
    header: "Total",
    accessor: "total",
    className: "hidden lg:table-cell",
  },
  {
    header: "Transaksi",
    accessor: "total_transaksi",
    className: "hidden xl:table-cell",
  },
  {
    header: "Status",
    accessor: "status",
    className: "hidden xl:table-cell",
  },
  {
    header: "Aksi",
    accessor: "action",
  },
];

const ShiftsPage = () => {
  const { shiftData, loading, error, refresh } = useShift(30000);
  const { current, todayShifts } = shiftData;

  const [selectedDate, setSelectedDate] = useState(() => {
    return new Date().toLocaleString('en-CA', { timeZone: 'Asia/Jakarta' }).split(',')[0];
  });
  const [rekapData, setRekapData] = useState<any>(null);
  const [loadingRekap, setLoadingRekap] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [modalAction, setModalAction] = useState<'open' | 'close' | 'reopen'>('open');
  const [reopenTarget, setReopenTarget] = useState<Shift | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [submittingReopen, setSubmittingReopen] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // Keep the 15-minute reopen window accurate while the page stays open
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);

  // Fetch rekap for selected date
  useEffect(() => {
    const fetchRekap = async () => {
      setLoadingRekap(true);
      try {
        const response = await fetch('/api/shifts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'rekap', date: selectedDate })
        });
        const result = await response.json();
        setRekapData(result);
      } catch (err) {
        console.error('Failed to fetch rekap:', err);
      } finally {
        setLoadingRekap(false);
      }
    };
    fetchRekap();
  }, [selectedDate]);

  const handleOpenShift = async () => {
    try {
      const response = await fetch('/api/shifts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'open', opened_by: 'admin' })
      });
      const result = await response.json();
      if (!response.ok) {
        alert(result.message || result.error || 'Gagal membuka shift');
        return;
      }
      setShowModal(false);
      refresh();
    } catch (err) {
      alert('Gagal membuka shift');
    }
  };

  const handleCloseShift = async (shiftId: number) => {
    if (!confirm('Yakin ingin menutup shift ini?')) return;
    try {
      const response = await fetch('/api/shifts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'close', closed_by: 'admin' })
      });
      const result = await response.json();
      if (!response.ok) {
        alert(result.error || 'Gagal menutup shift');
        return;
      }
      refresh();
    } catch (err) {
      alert('Gagal menutup shift');
    }
  };

  const canReopen = (item: Shift) => {
    if (item.status !== 'closed' || !item.closed_at) return false;
    const closedAt = new Date(item.closed_at).getTime();
    if (Number.isNaN(closedAt)) return false;
    const elapsed = now - closedAt;
    if (elapsed < 0 || elapsed > 15 * 60 * 1000) return false;
    // API reopens the highest-numbered closed shift only, so hide the button
    // when any later shift already exists.
    return !todayShifts.some((s) => s.shift_number > item.shift_number);
  };

  const handleReopenShift = async () => {
    const reason = reopenReason.trim();
    if (reason.length < 10) {
      alert('Alasan wajib, minimal 10 karakter');
      return;
    }
    setSubmittingReopen(true);
    try {
      const response = await fetch('/api/shifts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reopen', reason, requested_by: 'admin' })
      });
      const result = await response.json();
      if (!response.ok) {
        alert(result.message || result.error || 'Gagal membatalkan tutup shift');
        return;
      }
      setShowModal(false);
      setReopenReason('');
      setReopenTarget(null);
      refresh();
    } catch (err) {
      alert('Gagal membatalkan tutup shift');
    } finally {
      setSubmittingReopen(false);
    }
  };

  const getShiftName = (num: number) => {
    return String(num);
  };

  const renderRow = (item: Shift) => {
    const isOpen = item.status === 'open';
    const total = (item.cash_total || 0) + (item.qris_total || 0) + (item.transfer_total || 0);
    
    return (
      <tr
        key={item.id}
        className={`border-b border-gray-200 even:bg-slate-50 text-sm hover:bg-lamaPurpleLight ${isOpen ? 'bg-green-50' : ''}`}
      >
        <td className="p-4 font-medium">{item.shift_date}</td>
        <td className="p-4">
          <span className="px-2 py-1 text-xs rounded-full bg-lamaSky/20 text-lamaSky font-medium">
            {getShiftName(item.shift_number)}
          </span>
        </td>
        <td className="hidden md:table-cell p-4 text-xs text-gray-600">
          {item.opened_at ? new Date(item.opened_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }) : '-'}
        </td>
        <td className="hidden md:table-cell p-4 text-xs text-gray-600">
          {item.closed_at ? new Date(item.closed_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }) : '-'}
        </td>
        <td className="hidden lg:table-cell p-4 text-right">Rp {(item.cash_total || 0).toLocaleString()}</td>
        <td className="hidden lg:table-cell p-4 text-right">Rp {(item.qris_total || 0).toLocaleString()}</td>
        <td className="hidden lg:table-cell p-4 text-right">Rp {(item.transfer_total || 0).toLocaleString()}</td>
        <td className="hidden lg:table-cell p-4 text-right font-medium">Rp {total.toLocaleString()}</td>
        <td className="hidden xl:table-cell p-4 text-center">{item.total_transaksi || 0}</td>
        <td className="hidden xl:table-cell p-4">
          <span className={`px-2 py-1 text-xs rounded-full ${isOpen ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'} font-medium`}>
            {isOpen ? 'BUKA' : 'TUTUP'}
          </span>
        </td>
        <td className="p-4">
          <div className="flex items-center gap-2">
            {isOpen && role === "admin" && (
              <button
                onClick={() => handleCloseShift(item.id)}
                className="w-7 h-7 flex items-center justify-center rounded-full bg-red-100 hover:bg-red-200 text-red-700"
                title="Tutup Shift"
              >
                <Image src="/check.png" alt="" width={16} height={16} />
              </button>
            )}
            {!isOpen && role === "admin" && canReopen(item) && (
              <button
                onClick={() => {
                  setReopenTarget(item);
                  setReopenReason('');
                  setModalAction('reopen');
                  setShowModal(true);
                }}
                className="px-2 py-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-medium"
                title="Batal Tutup Shift"
              >
                Batal tutup
              </button>
            )}
            {!isOpen && !(role === "admin" && canReopen(item)) && (
              <span className="w-7 h-7 flex items-center justify-center rounded-full bg-gray-100 text-gray-400" title="Tidak bisa dibuka kembali">
                <Image src="/lock.png" alt="" width={16} height={16} />
              </span>
            )}
          </div>
        </td>
      </tr>
    );
  };

  // Summary cards
  const summary = useMemo(() => {
    const cashTotal = todayShifts.reduce((sum, s) => sum + (s.cash_total || 0), 0);
    const qrisTotal = todayShifts.reduce((sum, s) => sum + (s.qris_total || 0), 0);
    const transferTotal = todayShifts.reduce((sum, s) => sum + (s.transfer_total || 0), 0);
    const grandTotal = cashTotal + qrisTotal + transferTotal;
    const totalTransaksi = todayShifts.reduce((sum, s) => sum + (s.total_transaksi || 0), 0);
    return { cashTotal, qrisTotal, transferTotal, grandTotal, totalTransaksi };
  }, [todayShifts]);

  if (loading) {
    return (
      <div className="bg-white p-4 rounded-md flex-1 m-4 mt-0">
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-lamaPurple border-t-transparent"></div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white p-4 rounded-md flex-1 m-4 mt-0">
        <div className="flex items-center justify-center h-64 text-red-500">
          <p>Error: {error}</p>
          <button onClick={refresh} className="ml-4 px-4 py-2 bg-lamaPurple text-white rounded">Retry</button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white p-4 rounded-md flex-1 m-4 mt-0">
      {/* TOP */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
        <h1 className="text-lg font-semibold">Manajemen Shift Harian</h1>
        <div className="flex flex-col md:flex-row items-center gap-4 w-full md:w-auto">
          <DateRangePicker
            startDate={selectedDate}
            endDate={selectedDate}
            onChange={(start, end) => setSelectedDate(start)}
          />
          {role === "admin" && !current && (
            <button
              onClick={() => { setModalAction('open'); setShowModal(true); }}
              className="px-4 py-2 bg-lamaPurple text-white rounded hover:bg-purple-700"
            >
              + Buka Shift Baru
            </button>
          )}
          {role === "admin" && current && (
            <span className="px-4 py-2 bg-green-100 text-green-700 rounded font-medium">
              Shift {getShiftName(current.shift_number)} BUKA
            </span>
          )}
          <button onClick={refresh} className="w-8 h-8 flex items-center justify-center rounded-full bg-lamaYellow" title="Refresh">
            <Image src="/sort.png" alt="" width={14} height={14} />
          </button>
        </div>
      </div>

      {/* CURRENT SHIFT STATUS */}
      {current && (
        <div className="bg-green-50 p-4 rounded-lg border border-green-100 mb-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <span className="text-sm text-green-800">
                <strong>Shift Aktif:</strong> {getShiftName(current.shift_number)} | Dibuka: {new Date(current.opened_at).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })}
              </span>
            </div>
            {role === "admin" && (
              <button
                onClick={() => handleCloseShift(current.id)}
                className="px-4 py-2 bg-red-500 text-white rounded hover:bg-red-600"
              >
                Tutup Shift Sekarang
              </button>
            )}
          </div>
        </div>
      )}

      {/* TODAY SUMMARY CARDS */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-4">
        <div className="bg-green-50 p-4 rounded-lg border border-green-100">
          <p className="text-xs text-green-700 uppercase tracking-wide">Cash</p>
          <p className="text-2xl font-bold text-green-800">Rp {summary.cashTotal.toLocaleString()}</p>
        </div>
        <div className="bg-blue-50 p-4 rounded-lg border border-blue-100">
          <p className="text-xs text-blue-700 uppercase tracking-wide">QRIS</p>
          <p className="text-2xl font-bold text-blue-800">Rp {summary.qrisTotal.toLocaleString()}</p>
        </div>
        <div className="bg-purple-50 p-4 rounded-lg border border-purple-100">
          <p className="text-xs text-purple-700 uppercase tracking-wide">Transfer</p>
          <p className="text-2xl font-bold text-purple-800">Rp {summary.transferTotal.toLocaleString()}</p>
        </div>
        <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
          <p className="text-xs text-gray-700 uppercase tracking-wide">Grand Total</p>
          <p className="text-2xl font-bold text-gray-800">Rp {summary.grandTotal.toLocaleString()}</p>
        </div>
        <div className="bg-lamaSky-50 p-4 rounded-lg border border-lamaSky-100">
          <p className="text-xs text-lamaSky-700 uppercase tracking-wide">Total Transaksi</p>
          <p className="text-2xl font-bold text-lamaSky-800">{summary.totalTransaksi}</p>
        </div>
      </div>

      {/* REKAP DATE SELECTOR & SHIFT TABLE */}
      <div className="flex flex-col md:flex-row justify-between items-center gap-4 mb-4">
        <h2 className="text-md font-semibold">Rekap Harian ({selectedDate})</h2>
      </div>

      {loadingRekap ? (
        <div className="flex items-center justify-center h-32">
          <div className="animate-spin rounded-full h-8 w-8 border-3 border-lamaPurple border-t-transparent"></div>
        </div>
      ) : (
        <>
          {/* DAILY REKAP SUMMARY */}
          {rekapData && (
            <div className="bg-blue-50 p-4 rounded-lg border border-blue-100 mb-4">
              <div className="grid grid-cols-2 md:grid-cols-6 gap-4 text-center">
                <div>
                  <p className="text-xs text-blue-700">Cash</p>
                  <p className="font-bold text-blue-800">Rp {(rekapData.rekap?.cash_total || 0).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-xs text-blue-700">QRIS</p>
                  <p className="font-bold text-blue-800">Rp {(rekapData.rekap?.qris_total || 0).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-xs text-blue-700">Transfer</p>
                  <p className="font-bold text-blue-800">Rp {(rekapData.rekap?.transfer_total || 0).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-xs text-blue-700">Grand Total</p>
                  <p className="font-bold text-blue-800">Rp {(rekapData.rekap?.grand_total || 0).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-xs text-blue-700">Total Transaksi</p>
                  <p className="font-bold text-blue-800">{rekapData.rekap?.total_transaksi || 0}</p>
                </div>
                <div>
                  <p className="text-xs text-blue-700">Jumlah Shift</p>
                  <p className="font-bold text-blue-800">{rekapData.shifts?.length || 0}</p>
                </div>
              </div>
            </div>
          )}

          {/* SHIFT TABLE */}
          <Table columns={columns} renderRow={renderRow} data={todayShifts} />
        </>
      )}

      {/* OPEN SHIFT MODAL */}
      {showModal && modalAction === 'open' && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg p-6 max-w-md w-full">
            <h3 className="text-lg font-semibold mb-4">Buka Shift Baru</h3>
            <p className="text-sm text-gray-600 mb-4">Shift {getShiftName((todayShifts.length || 0) + 1)} akan dibuka untuk hari ini.</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 border border-gray-300 rounded hover:bg-gray-50">Batal</button>
              <button onClick={handleOpenShift} className="px-4 py-2 bg-lamaPurple text-white rounded hover:bg-purple-700">Buka Shift</button>
            </div>
          </div>
        </div>
      )}
      {/* REOPEN SHIFT MODAL */}
      {showModal && modalAction === 'reopen' && reopenTarget && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg p-6 max-w-md w-full">
            <h3 className="text-lg font-semibold mb-2">
              Batal Tutup Shift {getShiftName(reopenTarget.shift_number)}
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              Shift akan dibuka kembali. Hanya bisa dalam 15 menit setelah ditutup.
            </p>
            <label className="block text-sm font-medium mb-2" htmlFor="reopen-reason">
              Alasan pembatalan (wajib)
            </label>
            <textarea
              id="reopen-reason"
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              rows={3}
              placeholder="Contoh: Salah klik tutup shift, masih ada transaksi yang belum dicatat"
              className="w-full border border-gray-300 rounded p-2 text-sm"
            />
            <p className={`text-xs mt-1 ${reopenReason.trim().length < 10 ? 'text-red-500' : 'text-green-600'}`}>
              {reopenReason.trim().length} / minimal 10 karakter
            </p>
            <div className="flex justify-end gap-2 mt-4">
              <button
                onClick={() => { setShowModal(false); setReopenReason(''); setReopenTarget(null); }}
                className="px-4 py-2 border border-gray-300 rounded hover:bg-gray-50"
                disabled={submittingReopen}
              >
                Batal
              </button>
              <button
                onClick={handleReopenShift}
                disabled={submittingReopen || reopenReason.trim().length < 10}
                className="px-4 py-2 bg-amber-500 text-white rounded hover:bg-amber-600 disabled:opacity-50"
              >
                {submittingReopen ? 'Memproses...' : 'Buka Kembali Shift'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ShiftsPage;