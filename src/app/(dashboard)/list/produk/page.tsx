"use client";

import FormModal from "@/components/FormModal";
import Table from "@/components/Table";
import TableSearch from "@/components/TableSearch";
import { role } from "@/lib/data";
import Image from "next/image";
import { useState, useEffect, useMemo } from "react";

type HargaItem = {
  id: number;
  nama: string;
  harga: number;
  satuan: string;
  isi: number;
  tipe: string;
  is_active: number;
  category: string;
  stock_id: number | null;
  stock_name: string | null;
  stock_qty: number | null;
  stock_type: string | null;
};

type StockItem = {
  id: number;
  name: string;
  category: string;
  type: string;
  current_qty: number;
};

const columns = [
  {
    header: "Produk",
    accessor: "nama",
  },
  {
    header: "Kategori",
    accessor: "category",
    className: "hidden md:table-cell",
  },
  {
    header: "Harga Jual",
    accessor: "harga",
    className: "hidden md:table-cell",
  },
  {
    header: "Satuan",
    accessor: "satuan",
    className: "hidden lg:table-cell",
  },
  {
    header: "Isi (Qty)",
    accessor: "isi",
    className: "hidden lg:table-cell",
  },
  {
    header: "Stok Terkait",
    accessor: "stock_name",
    className: "hidden lg:table-cell",
  },
  {
    header: "Stok Tersedia",
    accessor: "stock_qty",
    className: "hidden xl:table-cell",
  },
  {
    header: "Status",
    accessor: "is_active",
  },
  {
    header: "Actions",
    accessor: "action",
  },
];

export default function ProdukListPage() {
  const [produkData, setProdukData] = useState<HargaItem[]>([]);
  const [stockData, setStockData] = useState<StockItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchData = async (showLoading = false) => {
    try {
      if (showLoading) setIsRefreshing(true);
      const [hargaRes, stockRes] = await Promise.all([
        fetch("/api/harga"),
        fetch("/api/stock"),
      ]);
      const hargaJson = await hargaRes.json();
      const stockJson = await stockRes.json();
      setProdukData(hargaJson.data || []);
      setStockData(stockJson.data || []);
      setLastUpdated(new Date());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData(true);
    // Refresh only when window regains focus (user returns to tab)
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        fetchData(false);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  const filteredData = useMemo(() => {
    if (!searchTerm) return produkData;
    const term = searchTerm.toLowerCase();
    return produkData.filter(
      (item) =>
        item.nama.toLowerCase().includes(term) ||
        item.category.toLowerCase().includes(term) ||
        item.satuan.toLowerCase().includes(term) ||
        (item.stock_name?.toLowerCase().includes(term) ?? false)
    );
  }, [produkData, searchTerm]);

  const totalPages = Math.ceil(filteredData.length / itemsPerPage) || 1;
  const paginatedData = filteredData.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  const formatRupiah = (num: number) => `Rp ${num.toLocaleString()}`;

  const getStatusBadge = (isActive: number) => (
    <span
      className={`px-2 py-1 text-xs rounded-full ${
        isActive === 1
          ? "bg-green-100 text-green-700"
          : "bg-gray-100 text-gray-700"
      }`}
    >
      {isActive === 1 ? "Aktif" : "Nonaktif"}
    </span>
  );

  const getStockBadge = (item: HargaItem) => {
    if (item.stock_id === null) {
      return <span className="text-gray-400 text-sm">Tidak terhubung ke stok</span>;
    }
    const stockType = item.stock_type === "stock" ? "📦" : "⚠️";
    const qty = item.stock_qty ?? 0;
    const lowStock = qty <= 5 && qty > 0 ? " (Low)" : qty <= 0 ? " (Habis)" : "";
    return (
      <span className={`text-sm ${qty <= 0 ? "text-red-600" : qty <= 5 ? "text-yellow-600" : "text-green-600"}`}>
        {stockType} {item.stock_name} — {qty} pcs{lowStock}
      </span>
    );
  };

  const renderRow = (item: HargaItem) => (
    <tr key={item.id} className="border-b border-gray-200 even:bg-slate-50 hover:bg-lamaPurpleLight text-sm">
      <td className="p-4">
        <div className="flex flex-col">
          <h3 className="font-semibold">{item.nama}</h3>
          <p className="text-xs text-gray-500">{item.category} • {item.tipe}</p>
        </div>
      </td>
      <td className="hidden md:table-cell p-4">{item.category}</td>
      <td className="hidden md:table-cell p-4">{formatRupiah(item.harga)}</td>
      <td className="hidden lg:table-cell p-4">{item.satuan}</td>
      <td className="hidden lg:table-cell p-4">
        <span className="px-2 py-1 text-xs rounded bg-lamaPurpleLight text-lamaPurple font-medium">
          {item.isi} pcs
        </span>
      </td>
      <td className="hidden lg:table-cell p-4">
        {item.stock_name ? (
          <span className="font-medium">{item.stock_name}</span>
        ) : (
          <span className="text-gray-400">—</span>
        )}
      </td>
      <td className="hidden xl:table-cell p-4">{getStockBadge(item)}</td>
      <td className="p-4">{getStatusBadge(item.is_active)}</td>
      <td className="p-4">
        <div className="flex items-center gap-2">
          <FormModal
            table="harga"
            type="update"
            data={{
              ...item,
              _expectedUpdatedAt: new Date().toISOString(),
            }}
            onSuccess={fetchData}
          />
          <FormModal table="harga" type="delete" id={item.id} onSuccess={fetchData} />
        </div>
      </td>
    </tr>
  );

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
          <button onClick={() => fetchData(true)} className="ml-4 px-4 py-2 bg-lamaPurple text-white rounded">
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white p-4 rounded-md flex-1 m-4 mt-0">
      {/* TOP */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-lg font-semibold">Manajemen Produk</h1>
          {isRefreshing && (
            <span className="text-xs bg-lamaPurpleLight text-lamaPurple px-2 py-1 rounded-full animate-pulse">
              Memperbarui tabel...
            </span>
          )}
        </div>
        <div className="flex items-center gap-4">
          <TableSearch
            value={searchTerm}
            onChange={setSearchTerm}
            placeholder="Cari nama produk, kategori, satuan..."
          />
          {role === "admin" && (
            <FormModal table="harga" type="create" onSuccess={() => fetchData(false)} />
          )}
        </div>
      </div>

      {/* STATS */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
        <div className="bg-blue-50 p-4 rounded-lg border border-blue-100">
          <p className="text-xs text-blue-700 uppercase tracking-wide">Total Produk</p>
          <p className="text-2xl font-bold text-blue-800">{produkData.length}</p>
        </div>
        <div className="bg-green-50 p-4 rounded-lg border border-green-100">
          <p className="text-xs text-green-700 uppercase tracking-wide">Aktif</p>
          <p className="text-2xl font-bold text-green-800">
            {produkData.filter((d) => d.is_active === 1).length}
          </p>
        </div>
        <div className="bg-yellow-50 p-4 rounded-lg border border-yellow-100">
          <p className="text-xs text-yellow-700 uppercase tracking-wide">Terhubung ke Stok</p>
          <p className="text-2xl font-bold text-yellow-800">
            {produkData.filter((d) => d.stock_id !== null).length}
          </p>
        </div>
        <div className="bg-red-50 p-4 rounded-lg border border-red-100">
          <p className="text-xs text-red-700 uppercase tracking-wide">Belum Terhubung</p>
          <p className="text-2xl font-bold text-red-800">
            {produkData.filter((d) => d.stock_id === null).length}
          </p>
        </div>
      </div>

      {/* REFRESH INFO */}
      <div className="flex items-center justify-between mb-4 text-sm text-gray-500">
        <span>
          {lastUpdated
            ? `Terakhir diperbarui: ${lastUpdated.toLocaleTimeString("id-ID")}`
            : "Belum dimuat"}
          {' • '}
          Auto-refresh saat tab diaktifkan
        </span>
        <button
          onClick={() => fetchData(false)}
          disabled={isRefreshing}
          className="px-3 py-1 text-xs bg-gray-100 hover:bg-gray-200 text-gray-700 rounded disabled:opacity-50 flex items-center gap-1"
        >
          <Image src="/update.png" alt="" width={12} height={12} />
          Refresh manual
        </button>
      </div>

      {/* TABLE */}
      <Table columns={columns} renderRow={renderRow} data={paginatedData} />

      {/* PAGINATION */}
      <div className="flex items-center justify-between mt-4">
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-600">Per halaman:</span>
          <select
            value={itemsPerPage}
            onChange={(e) => {
              setItemsPerPage(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="border border-gray-300 rounded px-2 py-1 text-sm"
          >
            {[10, 20, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            className="px-3 py-1 border border-gray-300 rounded disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Sebelumnya
          </button>
          <span className="text-sm text-gray-600">
            Halaman {currentPage} dari {totalPages}
          </span>
          <button
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages}
            className="px-3 py-1 border border-gray-300 rounded disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Selanjutnya
          </button>
        </div>
      </div>
    </div>
  );
}