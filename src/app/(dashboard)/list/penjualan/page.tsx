"use client";

import FormModal from "@/components/FormModal";
import Pagination from "@/components/Pagination";
import Table from "@/components/Table";
import TableSearch from "@/components/TableSearch";
import DateRangePicker from "@/components/DateRangePicker";
import { role } from "@/lib/data";
import Image from "next/image";
import Link from "next/link";
import { useState, useEffect, useMemo } from "react";
import { usePenjualan, type Penjualan, type PenjualanItem } from "@/hooks/usePenjualan";

const columns = [
  {
    header: "Info",
    accessor: "info",
  },
  {
    header: "Invoice ID",
    accessor: "invoiceId",
    className: "hidden md:table-cell",
  },
  {
    header: "Produk",
    accessor: "products",
    className: "hidden md:table-cell",
  },
  {
    header: "Payment",
    accessor: "payment_method",
    className: "hidden lg:table-cell",
  },
  {
    header: "Total",
    accessor: "total",
    className: "hidden lg:table-cell",
  },
  {
    header: "Status",
    accessor: "status",
    className: "hidden lg:table-cell",
  },
  {
    header: "Actions",
    accessor: "action",
  },
];

const PenjualanListPage = () => {
  const [currentActiveShift, setCurrentActiveShift] = useState<{ id: number; shift_number: number } | null>(null);
  const [shiftFilter, setShiftFilter] = useState<'all' | number | null>(null);
  const [showShiftMenu, setShowShiftMenu] = useState(false);
  const [shiftOptions, setShiftOptions] = useState<{ number: number; id: number }[]>([]);
  
  const { data: penjualanData, loading, error, refresh, pause, resume } = usePenjualan(30000, shiftFilter);

  // Get current active shift on mount
  useEffect(() => {
    const loadActiveShift = async () => {
      try {
        const res = await fetch('/api/shifts');
        const json = await res.json();
        if (json.data?.current) {
          const activeShift = {
            id: json.data.current.id,
            shift_number: json.data.current.shift_number,
          };
          setCurrentActiveShift(activeShift);
          // Default filter to active shift
          setShiftFilter(activeShift.id);
        }
      } catch (err) {
        setCurrentActiveShift(null);
        setShiftFilter('all');
      }
    };
    loadActiveShift();
  }, []);

  // Filters - declare first so useEffect can reference them
  const [startDate, setStartDate] = useState(() => {
    const today = new Date().toISOString().split("T")[0];
    return today;
  });
  const [endDate, setEndDate] = useState(() => {
    const today = new Date().toISOString().split("T")[0];
    return today;
  });
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [searchTerm, setSearchTerm] = useState('');

  // Map shift number -> shift id for the selected date
  useEffect(() => {
    const loadShifts = async () => {
      try {
        const res = await fetch('/api/shifts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'rekap', date: startDate })
        });
        const json = await res.json();
        setShiftOptions((json.shifts || []).map((s: any) => ({ number: s.shift_number, id: s.id })));
      } catch (err) {
        setShiftOptions([]);
      }
    };
    loadShifts();
  }, [startDate]);

  const getShiftName = (num: number) => String(num);

  const renderRow = (item: Penjualan) => {
    const products = item.items.map((i) => `${i.name} (${i.qty})`);
    const paymentLabel = item.payment_method || "Cash";
    const isQris = paymentLabel.toLowerCase() === 'qris' || paymentLabel.toLowerCase() === 'qr code';
    const rowBg = isQris ? "bg-purple-50 hover:bg-purple-100" : "border-b border-gray-200 even:bg-slate-50 hover:bg-lamaPurpleLight";

    return (
      <tr
        key={item.id}
        className={`${rowBg} text-sm`}
      >
        <td className="flex items-center gap-4 p-4">
          {item.photo && (
            <Image
              src={item.photo}
              alt=""
              width={40}
              height={40}
              className="md:hidden xl:block w-10 h-10 rounded-full object-cover"
            />
          )}
          <div className="flex flex-col">
            <h3 className="font-semibold">{item.customer}</h3>
            <p className="text-xs text-gray-500">{item.waktu}</p>
          </div>
        </td>
        <td className="hidden md:table-cell">{item.invoiceId}</td>
        <td className="hidden md:table-cell">{products.join(", ")}</td>
        <td className="hidden lg:table-cell">
          <span className="px-2 py-1 text-xs rounded-full bg-lamaSky/20 text-lamaSky font-medium">
            {paymentLabel}
          </span>
        </td>
        <td className="hidden lg:table-cell">Rp {item.total.toLocaleString()}</td>
        <td className="hidden lg:table-cell">
          <span className={`px-2 py-1 text-xs rounded-full ${
            item.status === "completed" ? "bg-green-100 text-green-700" :
            item.status === "cancelled" ? "bg-red-100 text-red-700" :
            "bg-yellow-100 text-yellow-700"
          }`}>
            {item.status}
          </span>
        </td>
        <td>
          <div className="flex items-center gap-2">
            <Link href={`/list/penjualan/${item.id}`}>
              <button className="w-7 h-7 flex items-center justify-center rounded-full bg-lamaSky">
                <Image src="/view.png" alt="" width={16} height={16} />
              </button>
            </Link>
            {role === "admin" && (
              <>
                <FormModal 
                  table="penjualan" 
                  type="update" 
                  data={{ ...item, _expectedUpdatedAt: item.updated_at }} 
                  onSuccess={refresh}
                  onOpen={pause}
                  onClose={resume}
                />
                <FormModal table="penjualan" type="delete" id={item.id} />
              </>
            )}
          </div>
        </td>
      </tr>
    );
  };

  const filteredData = penjualanData.filter((item: Penjualan) => {
    const itemDate = item.waktu.split(" ")[0];
    if (startDate && itemDate < startDate) return false;
    if (endDate && itemDate > endDate) return false;
    if (shiftFilter !== 'all' && shiftFilter !== null) {
      if (item.shift_id !== shiftFilter) return false;
    }
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const searchFields = [
        item.customer,
        item.invoiceId,
        item.payment_method || '',
        item.status,
        ...item.items.map(i => i.name),
      ].join(' ').toLowerCase();
      if (!searchFields.includes(term)) return false;
    }
    return true;
  });

  // Sort by ID descending (larger IDs at top)
  const sortedData = useMemo(() => {
    return [...filteredData].sort((a, b) => {
      const aNum = a.id || 0;
      const bNum = b.id || 0;
      return bNum - aNum;
    });
  }, [filteredData]);

  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = Math.ceil(sortedData.length / itemsPerPage) || 1;
  const paginatedData = sortedData.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [startDate, endDate, searchTerm, shiftFilter]);

  // Summary stats - computed from filteredData so they react to filters
  const summary = useMemo(() => {
    const totalTransaksi = filteredData.length;
    const cashTotal = filteredData
      .filter((d) => (d.payment_method || 'Cash').toLowerCase() === 'cash')
      .reduce((sum, d) => sum + d.total, 0);
    const nonCashTotal = filteredData
      .filter((d) => (d.payment_method || 'Cash').toLowerCase() !== 'cash')
      .reduce((sum, d) => sum + d.total, 0);
    const grandTotal = cashTotal + nonCashTotal;
    
    return { totalTransaksi, cashTotal, nonCashTotal, grandTotal };
  }, [filteredData]);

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
          <p>Error loading data: {error}</p>
          <button onClick={refresh} className="ml-4 px-4 py-2 bg-lamaPurple text-white rounded">
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white p-4 rounded-md flex-1 m-4 mt-0">
      {/* TOP */}
      <div className="flex items-center justify-between">
        <h1 className="hidden md:block text-lg font-semibold">
          {shiftFilter === 'all' ? 'Semua Penjualan' :
           shiftFilter === null ? `Penjualan — Shift Aktif (${getShiftName(currentActiveShift?.shift_number || 0)})` :
           `Penjualan — Shift ${getShiftName(shiftOptions.find(o => o.id === shiftFilter)?.number || 0)}`}
        </h1>
        <div className="flex flex-col md:flex-row items-center gap-4 w-full md:w-auto">
          <TableSearch value={searchTerm} onChange={setSearchTerm} placeholder="Cari customer, invoice, produk..." />
          <div className="flex items-center gap-2 self-end">
            <DateRangePicker
              startDate={startDate}
              endDate={endDate}
              onChange={(start, end) => {
                setStartDate(start);
                setEndDate(end);
              }}
            />
            <div className="relative">
              <button
                onClick={() => setShowShiftMenu((v) => !v)}
                className="w-8 h-8 flex items-center justify-center rounded-full bg-lamaYellow"
                title="Filter Shift"
                aria-label="Filter Shift"
              >
                <Image src="/filter.png" alt="" width={14} height={14} />
              </button>
              {showShiftMenu && (
                <div className="absolute right-0 top-10 z-50 w-48 bg-white border border-gray-200 rounded-lg shadow-lg p-2">
                  <p className="text-xs font-semibold text-gray-500 px-2 pb-1">Tampilkan shift</p>
                  <button
                    onClick={() => { setShiftFilter('all'); setShowShiftMenu(false); }}
                    className={`w-full text-left px-2 py-2 text-sm rounded ${
                      shiftFilter === 'all'
                        ? 'bg-lamaPurpleLight text-lamaPurple font-medium'
                        : 'hover:bg-gray-50'
                    }`}
                  >
                    Semua
                  </button>
                  {([1, 2, 3] as const).map((nomor) => {
                    const id = shiftOptions.find((o) => o.number === nomor)?.id ?? nomor;
                    return (
                      <button
                        key={nomor}
                        onClick={() => { setShiftFilter(id); setShowShiftMenu(false); }}
                        className={`w-full text-left px-2 py-2 text-sm rounded ${
                          shiftFilter === id
                            ? 'bg-lamaPurpleLight text-lamaPurple font-medium'
                            : 'hover:bg-gray-50'
                        }`}
                      >
                        Shift {getShiftName(nomor)}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <button onClick={refresh} className="w-8 h-8 flex items-center justify-center rounded-full bg-lamaYellow" title="Refresh">
              <Image src="/sort.png" alt="" width={14} height={14} />
            </button>
            {role === "admin" && (
              <FormModal table="penjualan" type="create" onSuccess={refresh} />
            )}
          </div>
        </div>
      </div>

      {/* SUMMARY CARDS */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
        <div className="bg-blue-50 p-4 rounded-lg border border-blue-100">
          <p className="text-xs text-blue-700 uppercase tracking-wide">Jumlah Transaksi</p>
          <p className="text-2xl font-bold text-blue-800">{summary.totalTransaksi}</p>
        </div>
        <div className="bg-green-50 p-4 rounded-lg border border-green-100">
          <p className="text-xs text-green-700 uppercase tracking-wide">Total Cash</p>
          <p className="text-2xl font-bold text-green-800">Rp {summary.cashTotal.toLocaleString()}</p>
        </div>
        <div className="bg-purple-50 p-4 rounded-lg border border-purple-100">
          <p className="text-xs text-purple-700 uppercase tracking-wide">Total Non-Cash</p>
          <p className="text-2xl font-bold text-purple-800">Rp {summary.nonCashTotal.toLocaleString()}</p>
        </div>
        <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
          <p className="text-xs text-gray-700 uppercase tracking-wide">Grand Total</p>
          <p className="text-2xl font-bold text-gray-800">Rp {summary.grandTotal.toLocaleString()}</p>
        </div>
      </div>

      {/* LIST */}
      <Table columns={columns} renderRow={renderRow} data={paginatedData} />
      {/* PAGINATION */}
      <Pagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
        itemsPerPage={itemsPerPage}
        onItemsPerPageChange={(val) => {
          setItemsPerPage(val);
          setCurrentPage(1);
        }}
      />
    </div>
  );
};

export default PenjualanListPage;