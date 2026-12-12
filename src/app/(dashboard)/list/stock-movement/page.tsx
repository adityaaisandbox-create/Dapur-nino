"use client";

import Pagination from "@/components/Pagination";
import Table from "@/components/Table";
import TableSearch from "@/components/TableSearch";
import DateRangePicker from "@/components/DateRangePicker";
import { role } from "@/lib/data";
import Image from "next/image";
import { useState, useEffect, useMemo } from "react";
import { useStockMovement, type StockMovement } from "@/hooks/useStockMovement";
import { useStock, type Stock } from "@/hooks/useStock";

const columns = [
  {
    header: "Waktu",
    accessor: "waktu",
  },
  {
    header: "Produk",
    accessor: "product",
    className: "hidden md:table-cell",
  },
  {
    header: "Tipe",
    accessor: "movement_type",
    className: "hidden md:table-cell",
  },
  {
    header: "Qty",
    accessor: "quantity",
    className: "hidden lg:table-cell",
  },
  {
    header: "Sumber / Keterangan",
    accessor: "source",
    className: "hidden lg:table-cell",
  },
  {
    header: "Catatan",
    accessor: "note",
    className: "hidden xl:table-cell",
  },
  {
    header: "User",
    accessor: "stock_status",
    className: "hidden xl:table-cell",
  },
];

const STOCK_LABELS: Record<string, string> = {
  "Donat": "donat",
  "Dimsum": "dimsum",
  "Rice Cup": "r.cup",
  "Dus besar": "Dus Besar",
  "Dus kecil": "Dus Kecil",
  "Styrofoam": "foam",
};

const StockMovementPage = () => {
  const { data: movementData, loading: movementLoading, error: movementError, refresh: refreshMovement } = useStockMovement(30000);
  const { data: stockData, loading: stockLoading, error: stockError, refresh: refreshStock } = useStock(30000);

  const getSourceBadge = (item: StockMovement) => {
    const note = (item.reference_note || "").toLowerCase();
    const type = item.reference_type;

    if (note.includes("reverse") || note.includes("koreksi")) {
      return <span className="px-2 py-1 text-xs rounded-full bg-amber-100 text-amber-800 font-medium">Koreksi / Update</span>;
    }
    if (type === "transaksi") {
      return <span className="px-2 py-1 text-xs rounded-full bg-blue-100 text-blue-800 font-medium">Transaksi Penjualan</span>;
    }
    if (type === "adjustment") {
      return <span className="px-2 py-1 text-xs rounded-full bg-purple-100 text-purple-800 font-medium">Adjustment Manual</span>;
    }
    return <span className="px-2 py-1 text-xs rounded-full bg-gray-100 text-gray-800 font-medium">{type}</span>;
  };

  const renderRow = (item: StockMovement) => {
    const isIn = item.movement_type === 'in';
    const typeLabel = isIn ? 'Masuk' : 'Keluar';
    const typeColor = isIn ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700';
    
    let referenceDisplay = item.reference_type;
    if (item.reference_id) {
      referenceDisplay += ` #${item.reference_id}`;
    }

    return (
      <tr
        key={item.id}
        className="border-b border-gray-200 even:bg-slate-50 text-sm hover:bg-lamaPurpleLight"
      >
        <td className="p-4">
          <div className="flex flex-col">
            <p className="font-medium">{item.waktu}</p>
            <p className="text-xs text-gray-500">ID: {item.id}</p>
          </div>
        </td>
        <td className="hidden md:table-cell p-4">
          <div className="flex flex-col">
            <p className="font-medium">{item.stock_name}</p>
            <p className="text-xs text-gray-500">{item.category} • {item.unit}</p>
          </div>
        </td>
        <td className="hidden md:table-cell p-4">
          <span className={`px-2 py-1 text-xs rounded-full ${typeColor} font-medium`}>
            {typeLabel}
          </span>
        </td>
        <td className="hidden lg:table-cell p-4 text-right font-medium">
          {isIn ? '+' : '-'}{item.quantity} {item.unit}
        </td>
        <td className="hidden lg:table-cell p-4">
          <div className="flex flex-col gap-1">
            {getSourceBadge(item)}
            <span className="text-xs text-gray-500">{referenceDisplay}</span>
          </div>
        </td>
        <td className="hidden xl:table-cell p-4">
          <p className="text-sm text-gray-600 max-w-xs truncate" title={item.reference_note || ''}>
            {item.reference_note || '-'}
          </p>
        </td>
        <td className="hidden xl:table-cell p-4">
          <span className="text-xs text-gray-500">
            {item.created_by}
          </span>
        </td>
      </tr>
    );
  };

  // Filters
  const [startDate, setStartDate] = useState(() => {
    const today = new Date().toISOString().split("T")[0];
    return today;
  });
  const [endDate, setEndDate] = useState(() => {
    const today = new Date().toISOString().split("T")[0];
    return today;
  });
  const [typeFilter, setTypeFilter] = useState<'all' | 'in' | 'out'>('all');
  const [itemsPerPage, setItemsPerPage] = useState(15);
  const [searchTerm, setSearchTerm] = useState('');

  // Adjustment Modal
  const [showAdjustModal, setShowAdjustModal] = useState(false);
  const [adjustForm, setAdjustForm] = useState({
    stock_id: '',
    adjustment_type: 'rusak', // 'rusak' | 'retur' | 'koreksi'
    quantity: 1,
    note: '',
  });
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);
  const [adjustError, setAdjustError] = useState('');

  // New Stock Modal
  const [showStockModal, setShowStockModal] = useState(false);
  const [newStockForm, setNewStockForm] = useState({
    name: '',
    unit: 'pcs',
    initial_qty: 0,
    type: 'stock',
    category: 'produk',
  });
  const [stockSubmitting, setStockSubmitting] = useState(false);
  const [stockFormError, setStockFormError] = useState('');

  // Edit Stock Modal
  const [showEditStockModal, setShowEditStockModal] = useState(false);
  const [editStockForm, setEditStockForm] = useState({
    id: 0,
    name: '',
    unit: 'pcs',
    initial_qty: 0,
    type: 'stock',
    category: 'produk',
    current_qty: 0,
    min_qty: 0,
    harga_beli: 0,
    harga_jual: 0,
    is_active: 1,
  });
  const [editStockSubmitting, setEditStockSubmitting] = useState(false);
  const [editStockError, setEditStockError] = useState('');

  const adjustmentTypes = [
    { value: 'rusak', label: 'Stok Rusak (Keluar)', movement_type: 'out' as const },
    { value: 'retur', label: 'Stok Retur (Masuk)', movement_type: 'in' as const },
    { value: 'koreksi', label: 'Koreksi Stok', movement_type: 'out' as const }, // can be in/out
  ];

  const filteredData = movementData.filter((item) => {
    const itemDate = item.waktu.split(" ")[0];
    if (startDate && itemDate < startDate) return false;
    if (endDate && itemDate > endDate) return false;
    if (typeFilter !== 'all' && item.movement_type !== typeFilter) return false;
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      const searchFields = [
        item.stock_name,
        item.category,
        item.reference_type,
        item.reference_note || '',
        item.id.toString(),
        item.reference_id?.toString() || '',
      ].join(' ').toLowerCase();
      if (!searchFields.includes(term)) return false;
    }
    return true;
  });

  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = Math.ceil(filteredData.length / itemsPerPage) || 1;
  const paginatedData = filteredData.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [startDate, endDate, typeFilter, searchTerm]);

  // Build stock cards data - dynamically from database
  const stockCards = useMemo(() => {
    // Show all active stocks from database, grouped by category
    const activeStocks = stockData.filter(s => s.is_active);
    
    // Sort: produk first, then consumable; within each, by name
    return activeStocks.sort((a, b) => {
      const catOrder = { produk: 0, consumable: 1 };
      const aCat = catOrder[a.category as keyof typeof catOrder] ?? 2;
      const bCat = catOrder[b.category as keyof typeof catOrder] ?? 2;
      if (aCat !== bCat) return aCat - bCat;
      return a.name.localeCompare(b.name);
    }).map(stock => {
      const label = STOCK_LABELS[stock.name] || stock.name.toLowerCase();
      return {
        label,
        qty: stock.current_qty || 0,
        initial_qty: stock.initial_qty || 0,
        name: stock.name,
        category: stock.category,
        unit: stock.unit,
      };
    });
  }, [stockData]);

  const loading = movementLoading || stockLoading;
  const error = movementError || stockError;

  const refresh = () => {
    refreshMovement();
    refreshStock();
  };

  const openAdjustModal = (stockId?: string) => {
    setAdjustForm({
      stock_id: stockId || '',
      adjustment_type: 'rusak',
      quantity: 1,
      note: '',
    });
    setAdjustError('');
    setShowAdjustModal(true);
  };

  const closeAdjustModal = () => {
    setShowAdjustModal(false);
    setAdjustError('');
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdjustError('');
    setAdjustSubmitting(true);

    const selectedType = adjustmentTypes.find(t => t.value === adjustForm.adjustment_type);
    if (!selectedType) {
      setAdjustError('Tipe adjustment tidak valid');
      setAdjustSubmitting(false);
      return;
    }

    let movementType = selectedType.movement_type;
    let referenceNote = `Adjustment: ${adjustForm.adjustment_type}`;

    if (adjustForm.adjustment_type === 'koreksi') {
      movementType = adjustForm.quantity >= 0 ? 'in' : 'out';
      referenceNote = `Koreksi: ${adjustForm.note || 'Manual'}`;
    } else if (adjustForm.adjustment_type === 'rusak') {
      referenceNote = `Rusak: ${adjustForm.note || '-'}`;
    } else if (adjustForm.adjustment_type === 'retur') {
      referenceNote = `Retur: ${adjustForm.note || '-'}`;
    }

    const qty = Math.abs(adjustForm.quantity);

    try {
      const res = await fetch('/api/stock/movement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stock_id: parseInt(adjustForm.stock_id),
          movement_type: movementType,
          quantity: qty,
          reference_type: 'adjustment',
          reference_id: null,
          reference_note: referenceNote,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal menyimpan adjustment');
      }

      closeAdjustModal();
      refresh();
    } catch (err) {
      setAdjustError(err instanceof Error ? err.message : 'Terjadi kesalahan');
    } finally {
      setAdjustSubmitting(false);
    }
  };

  const handleCreateStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStockFormError('');
    setStockSubmitting(true);

    try {
      const res = await fetch('/api/stock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newStockForm),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal membuat stok');
      }

      setShowStockModal(false);
      setNewStockForm({ name: '', unit: 'pcs', initial_qty: 0, type: 'stock', category: 'produk' });
      refresh();
    } catch (err) {
      setStockFormError(err instanceof Error ? err.message : 'Terjadi kesalahan');
    } finally {
      setStockSubmitting(false);
    }
  };

  const openEditStockModal = (stock: Stock) => {
    setEditStockForm({
      id: stock.id,
      name: stock.name,
      unit: stock.unit,
      initial_qty: stock.initial_qty,
      type: stock.type,
      category: stock.category,
      current_qty: stock.current_qty,
      min_qty: stock.min_qty,
      harga_beli: stock.harga_beli,
      harga_jual: stock.harga_jual,
      is_active: stock.is_active,
    });
    setEditStockError('');
    setShowEditStockModal(true);
  };

  const closeEditStockModal = () => {
    setShowEditStockModal(false);
    setEditStockError('');
  };

  const handleEditStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditStockError('');
    setEditStockSubmitting(true);

    try {
      const res = await fetch('/api/stock', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editStockForm),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Gagal mengupdate stok');
      }

      closeEditStockModal();
      refresh();
    } catch (err) {
      setEditStockError(err instanceof Error ? err.message : 'Terjadi kesalahan');
    } finally {
      setEditStockSubmitting(false);
    }
  };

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
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
        <h1 className="text-lg font-semibold">Manajemen Stok</h1>
        <div className="flex flex-col md:flex-row items-center gap-4 w-full md:w-auto">
          <button
            onClick={() => openAdjustModal()}
            className="w-full md:w-auto px-4 py-2 bg-indigo-700 text-white rounded-lg font-medium hover:bg-indigo-800 flex-shrink-0"
          >
            + Adjustment Stok
          </button>
          <div className="flex-1 min-w-0 md:w-64">
            <TableSearch value={searchTerm} onChange={setSearchTerm} placeholder="Cari produk, referensi, catatan..." />
          </div>
          
          <div className="flex items-center gap-2 flex-wrap flex-shrink-0">
            <DateRangePicker
              startDate={startDate}
              endDate={endDate}
              onChange={(start, end) => {
                setStartDate(start);
                setEndDate(end);
              }}
            />
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | 'in' | 'out')}
              className="border border-gray-300 rounded px-3 py-2 text-sm"
            >
              <option value="all">Semua Tipe</option>
              <option value="in">Masuk (In)</option>
              <option value="out">Keluar (Out)</option>
            </select>
            <button
              onClick={() => setShowStockModal(true)}
              className="w-8 h-8 flex items-center justify-center rounded-full bg-lamaYellow hover:bg-yellow-300 text-black font-bold"
              title="Tambah Stok Baru"
            >
              <span className="text-xl leading-none">+</span>
            </button>
            <button onClick={refresh} className="w-8 h-8 flex items-center justify-center rounded-full bg-lamaYellow hover:bg-yellow-300" title="Refresh">
              <Image src="/sort.png" alt="" width={14} height={14} />
            </button>
          </div>
        </div>
      </div>

      {/* STOCK CARDS - Current Stock Levels */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2 mb-3">
        {stockCards.length === 0 ? (
          <div className="col-span-full text-center py-3 bg-gray-50 rounded-lg border text-gray-500 text-xs">
            Belum ada data stok. Klik tombol "&quot;+&quot;" di kanan atas untuk menambahkan stok baru.
          </div>
        ) : (
          stockCards.map((card) => (
            <div
              key={card.name}
              onClick={() => {
                const stock = stockData.find(s => s.name === card.name);
                if (stock) openEditStockModal(stock);
              }}
              className={`p-2 rounded border text-center cursor-pointer transition-colors ${
                card.qty <= 0 ? "bg-red-50 border-red-200 hover:bg-red-100" :
                card.qty <= 5 ? "bg-yellow-50 border-yellow-200 hover:bg-yellow-100" :
                "bg-green-50 border-green-200 hover:bg-green-100"
              }`}
            >
              <p className="text-[10px] font-medium text-gray-600 uppercase tracking-wide truncate">
                {card.name}
              </p>
              <p className="text-base font-bold text-gray-800 mt-0.5">
                {card.initial_qty} | {card.qty}
              </p>
              <p className="text-[9px] text-gray-400 mt-0.5">Klik untuk edit</p>
            </div>
          ))
        )}
      </div>

      {/* TABLE */}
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

      {/* ADJUSTMENT MODAL */}
      {showAdjustModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl p-6 w-full max-w-md mx-4 max-h-[90vh] overflow-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">Adjustment Stok</h2>
              <button
                onClick={closeAdjustModal}
                className="text-gray-400 hover:text-gray-600 text-2xl leading-none"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleAdjustSubmit} className="space-y-4">
              {adjustError && (
                <div className="bg-red-50 text-red-700 text-sm rounded-lg p-3">
                  {adjustError}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Produk</label>
                <select
                  value={adjustForm.stock_id}
                  onChange={(e) => setAdjustForm({ ...adjustForm, stock_id: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                >
                  <option value="">Pilih produk</option>
                  {stockData.filter(s => s.is_active).map(s => (
                    <option key={s.id} value={String(s.id)}>
                      {s.name} (stok: {s.current_qty} {s.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Tipe Adjustment</label>
                <select
                  value={adjustForm.adjustment_type}
                  onChange={(e) => setAdjustForm({ ...adjustForm, adjustment_type: e.target.value as 'rusak' | 'retur' | 'koreksi' })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                >
                  {adjustmentTypes.map(t => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Qty {adjustForm.adjustment_type === 'koreksi' ? '(negatif = keluar, positif = masuk)' : ''}
                </label>
                <input
                  type="number"
                  value={adjustForm.quantity}
                  onChange={(e) => setAdjustForm({ ...adjustForm, quantity: parseInt(e.target.value) || 0 })}
                  min={adjustForm.adjustment_type === 'koreksi' ? -9999 : 1}
                  max={9999}
                  required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Catatan (opsional)</label>
                <input
                  type="text"
                  value={adjustForm.note}
                  onChange={(e) => setAdjustForm({ ...adjustForm, note: e.target.value })}
                  placeholder="Alasan rusak, nomor retur, dll"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeAdjustModal}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={adjustSubmitting}
                  className="flex-1 px-4 py-2 bg-indigo-700 text-white rounded-lg font-medium hover:bg-indigo-800 disabled:opacity-50"
                >
                  {adjustSubmitting ? 'Menyimpan...' : 'Simpan Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* NEW STOCK MODAL */}
      {showStockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl p-6 w-full max-w-md mx-4 max-h-[90vh] overflow-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">Tambah Stok Baru</h2>
              <button
                onClick={() => setShowStockModal(false)}
                className="text-gray-400 hover:text-gray-600 text-2xl leading-none"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleCreateStockSubmit} className="space-y-4">
              {stockFormError && (
                <div className="bg-red-50 text-red-700 text-sm rounded-lg p-3">
                  {stockFormError}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nama Stok *</label>
                <input
                  type="text"
                  value={newStockForm.name}
                  onChange={(e) => setNewStockForm({ ...newStockForm, name: e.target.value })}
                  required
                  placeholder="Contoh: Donat, Dus besar"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-lamaPurple"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Satuan</label>
                  <select
                    value={newStockForm.unit}
                    onChange={(e) => setNewStockForm({ ...newStockForm, unit: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-lamaPurple"
                  >
                    <option value="pcs">pcs</option>
                    <option value="box">box</option>
                    <option value="pack">pack</option>
                    <option value="kg">kg</option>
                    <option value="liter">liter</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Stok Awal</label>
                  <input
                    type="number"
                    value={newStockForm.initial_qty}
                    onChange={(e) => setNewStockForm({ ...newStockForm, initial_qty: parseInt(e.target.value) || 0 })}
                    min="0"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-lamaPurple"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Tipe</label>
                  <select
                    value={newStockForm.type}
                    onChange={(e) => setNewStockForm({ ...newStockForm, type: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-lamaPurple"
                  >
                    <option value="stock">Stock (Dilacak)</option>
                    <option value="non-stock">Non-Stock (Tidak Dilacak)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Kategori</label>
                  <select
                    value={newStockForm.category}
                    onChange={(e) => setNewStockForm({ ...newStockForm, category: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-lamaPurple"
                  >
                    <option value="produk">Produk</option>
                    <option value="consumable">Consumable</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowStockModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={stockSubmitting}
                  className="flex-1 px-4 py-2 bg-lamaPurple text-white rounded-lg font-medium hover:bg-lamaPurple/90 disabled:opacity-50"
                >
                  {stockSubmitting ? 'Menyimpan...' : 'Buat Stok'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT STOCK MODAL */}
      {showEditStockModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl p-6 w-full max-w-md mx-4 max-h-[90vh] overflow-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">Edit Stok</h2>
              <button
                onClick={closeEditStockModal}
                className="text-gray-400 hover:text-gray-600 text-2xl leading-none"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleEditStockSubmit} className="space-y-4">
              {editStockError && (
                <div className="bg-red-50 text-red-700 text-sm rounded-lg p-3">
                  {editStockError}
                </div>
              )}

              <input type="hidden" value={editStockForm.id} />

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Nama Stok *</label>
                <input
                  type="text"
                  value={editStockForm.name}
                  onChange={(e) => setEditStockForm({ ...editStockForm, name: e.target.value })}
                  required
                  placeholder="Contoh: Donat, Dus besar"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-lamaPurple"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Satuan</label>
                  <select
                    value={editStockForm.unit}
                    onChange={(e) => setEditStockForm({ ...editStockForm, unit: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-lamaPurple"
                  >
                    <option value="pcs">pcs</option>
                    <option value="box">box</option>
                    <option value="pack">pack</option>
                    <option value="kg">kg</option>
                    <option value="liter">liter</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Stok Awal</label>
                  <input
                    type="number"
                    value={editStockForm.initial_qty}
                    onChange={(e) => setEditStockForm({ ...editStockForm, initial_qty: parseInt(e.target.value) || 0 })}
                    min="0"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-lamaPurple"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Tipe</label>
                  <select
                    value={editStockForm.type}
                    onChange={(e) => setEditStockForm({ ...editStockForm, type: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-lamaPurple"
                  >
                    <option value="stock">Stock (Dilacak)</option>
                    <option value="non-stock">Non-Stock (Tidak Dilacak)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Kategori</label>
                  <select
                    value={editStockForm.category}
                    onChange={(e) => setEditStockForm({ ...editStockForm, category: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-lamaPurple"
                  >
                    <option value="produk">Produk</option>
                    <option value="consumable">Consumable</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeEditStockModal}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg font-medium text-gray-700 hover:bg-gray-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={editStockSubmitting}
                  className="flex-1 px-4 py-2 bg-lamaPurple text-white rounded-lg font-medium hover:bg-lamaPurple/90 disabled:opacity-50"
                >
                  {editStockSubmitting ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default StockMovementPage;