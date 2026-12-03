"use client";

import { useState, useEffect } from "react";
import Image from "next/image";

type StockItem = {
  id: number;
  name: string;
  unit: string;
  current_qty: number;
  type: string;
  category: string;
};

type HargaFormProps = {
  type: "create" | "update";
  data?: {
    id?: number;
    nama?: string;
    harga?: number;
    satuan?: string;
    isi?: number;
    tipe?: string;
    category?: string;
    stocks?: { stock_id: number; qty: number; stock_name?: string; stock_unit?: string }[];
    stock_id?: number | null;
  };
  onSuccess?: () => void;
};

export default function HargaForm({ type, data, onSuccess }: HargaFormProps) {
  const [formData, setFormData] = useState({
    nama: data?.nama || "",
    harga: data?.harga || 0,
    satuan: data?.satuan || "pcs",
    isi: data?.isi || 1,
    tipe: data?.tipe || "stock",
  });

  const [stockList, setStockList] = useState<StockItem[]>([]);
  // Multiple stock reduction mappings: [{ stock_id: number, qty: number }]
  const [selectedStocks, setSelectedStocks] = useState<{ stock_id: number; qty: number }[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Fetch all stock items for multi-selection
    fetch("/api/stock")
      .then((res) => res.json())
      .then((json) => {
        if (json.data) setStockList(json.data);
      })
      .catch((e) => console.error("Failed to load stock list", e));

    // If updating, fetch specific stock mappings if not already populated
    if (type === "update" && data?.id) {
      fetch(`/api/harga/${data.id}`)
        .then((res) => res.json())
        .then((json) => {
          if (json.success && json.data.stocks) {
            setSelectedStocks(
              json.data.stocks.map((s: any) => ({
                stock_id: s.stock_id,
                qty: s.qty,
              }))
            );
          }
        })
        .catch((e) => console.error("Failed to load product stock mappings", e));
    } else if (data?.stocks) {
      setSelectedStocks(data.stocks.map((s) => ({ stock_id: s.stock_id, qty: s.qty })));
    } else if (data?.stock_id) {
      // Fallback for legacy single stock
      setSelectedStocks([{ stock_id: data.stock_id, qty: data.isi || 1 }]);
    }
  }, [type, data]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === "harga" || name === "isi" ? Number(value) : value,
    }));
  };

  const handleAddStockRow = () => {
    setSelectedStocks((prev) => [...prev, { stock_id: stockList[0]?.id || 0, qty: 1 }]);
  };

  const handleRemoveStockRow = (index: number) => {
    setSelectedStocks((prev) => prev.filter((_, i) => i !== index));
  };

  const handleStockRowChange = (index: number, field: "stock_id" | "qty", value: number) => {
    setSelectedStocks((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const url = type === "create" ? "/api/harga" : `/api/harga/${data?.id}`;
      const method = type === "create" ? "POST" : "PATCH";

      const payload = {
        ...formData,
        stocks: selectedStocks.filter((s) => s.stock_id > 0),
      };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await res.json();
      if (!res.ok) {
        throw new Error(result.error || "Failed to save");
      }

      onSuccess?.();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="p-4 flex flex-col gap-4 max-h-[85vh] overflow-y-auto">
      <h2 className="text-lg font-semibold text-center mb-2">
        {type === "create" ? "Tambah Produk" : "Edit Produk & Pengurangan Stok"}
      </h2>

      {error && <div className="text-red-600 text-sm text-center bg-red-50 p-2 rounded">{error}</div>}

      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <label className="block text-sm font-medium text-gray-700 mb-1">Nama Produk *</label>
          <input
            type="text"
            name="nama"
            value={formData.nama}
            onChange={handleChange}
            required
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-lamaPurple"
            placeholder="Contoh: Paket Donat + Dus"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Harga Jual *</label>
          <input
            type="number"
            name="harga"
            value={formData.harga}
            onChange={handleChange}
            required
            min="0"
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-lamaPurple"
            placeholder="25000"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Satuan</label>
          <select
            name="satuan"
            value={formData.satuan}
            onChange={handleChange}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-lamaPurple"
          >
            <option value="pcs">pcs</option>
            <option value="paket">paket</option>
            <option value="cup">cup</option>
            <option value="box">box</option>
            <option value="kg">kg</option>
            <option value="liter">liter</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Isi Umum / Tipe</label>
          <select
            name="tipe"
            value={formData.tipe}
            onChange={handleChange}
            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-lamaPurple"
          >
            <option value="stock">Stock (Kurangi Stok)</option>
            <option value="non-stock">Non-Stock (Tidak Kurangi Stok)</option>
          </select>
        </div>

        {/* MULTI STOCK REDUCTION CONFIGURATION */}
        <div className="col-span-2 border-t pt-4 mt-2">
          <div className="flex items-center justify-between mb-2">
            <div>
              <label className="block text-sm font-semibold text-gray-800">
                Pengurangan Stok Terkait (Multi-Stock)
              </label>
              <p className="text-xs text-gray-500">
                Tentukan stok barang apa saja yang akan berkurang saat 1 unit produk ini terjual (misal: Donat 6 pcs + Dus kecil 1 pcs).
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddStockRow}
              className="px-3 py-1 bg-lamaSky text-lamaSkyDark rounded text-xs font-semibold hover:bg-lamaSky/80 flex items-center gap-1"
            >
              + Tambah Stok
            </button>
          </div>

          <div className="flex flex-col gap-2 mt-3">
            {selectedStocks.length === 0 ? (
              <p className="text-xs text-gray-400 italic bg-gray-50 p-3 rounded text-center border border-dashed">
                Belum ada stok yang dipilih. Produk ini tidak akan mengurangi inventori otomatis.
              </p>
            ) : (
              selectedStocks.map((item, index) => (
                <div key={index} className="flex items-center gap-2 bg-gray-50 p-2 rounded border">
                  <div className="flex-1">
                    <select
                      value={item.stock_id}
                      onChange={(e) => handleStockRowChange(index, "stock_id", Number(e.target.value))}
                      className="w-full px-2 py-1.5 text-sm border rounded bg-white"
                    >
                      <option value="0">— Pilih Item Stok —</option>
                      {stockList.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="w-24">
                    <input
                      type="number"
                      value={item.qty}
                      onChange={(e) => handleStockRowChange(index, "qty", Number(e.target.value))}
                      min="1"
                      placeholder="Qty"
                      className="w-full px-2 py-1.5 text-sm border rounded bg-white text-center"
                    />
                  </div>
                  <span className="text-xs text-gray-500 w-12">
                    {stockList.find((s) => s.id === item.stock_id)?.unit || "pcs"}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveStockRow(index)}
                    className="p-1.5 text-red-600 hover:bg-red-100 rounded"
                    title="Hapus baris"
                  >
                    ✕
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-4 border-t mt-2">
        <button
          type="button"
          onClick={() => onSuccess?.()}
          className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 text-sm"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={loading}
          className="px-4 py-2 bg-lamaPurple text-white rounded-md hover:bg-lamaPurple/90 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
        >
          {loading ? "Menyimpan..." : type === "create" ? "Buat Produk" : "Simpan Perubahan"}
        </button>
      </div>
    </form>
  );
}