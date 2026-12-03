"use client";

import { useState, useEffect } from "react";
import Image from "next/image";

interface PenjualanItem {
  stock_id?: number;
  name: string;
  isProduk: boolean; // true = produk (has stock), false = consumable (no stock)
  qty: number;
  unit_price: number;
}

interface ProductOption {
  id: number;
  name: string;
  isProduk: boolean; // true if from stock API (has current_qty)
  unit_price: number;
  current_qty?: number;
  isi?: number;
  stock_id?: number;
}

interface PenjualanFormProps {
  type: "create" | "update";
  data?: {
    id: number;
    invoiceId: string;
    customer: string;
    waktu: string;
    phone: string;
    payment_method: string;
    address: string;
    total: number;
    photo: string | null;
    status: string;
    updated_at: string;
    items: PenjualanItem[];
    _expectedUpdatedAt?: string;
  };
  onSuccess?: () => void;
}

const PAYMENT_METHODS = ["QRIS", "Cash", "ShopeePay", "Dana", "GoPay"] as const;
type PaymentMethod = typeof PAYMENT_METHODS[number];

export default function PenjualanForm({ type, data, onSuccess }: PenjualanFormProps) {
  const [customer, setCustomer] = useState(data?.customer || "");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>((data?.payment_method as PaymentMethod) || "Cash");
  const [address, setAddress] = useState(data?.address || "");
  const [status, setStatus] = useState(data?.status || "completed");
  const [items, setItems] = useState<PenjualanItem[]>(data?.items || [{ name: "", isProduk: true, qty: 1, unit_price: 0 }]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [showJsonPreview, setShowJsonPreview] = useState(false);
  const [previewPayload, setPreviewPayload] = useState<any>(null);

  // For update: include _expectedUpdatedAt for concurrency check
  const expectedUpdatedAt = data?._expectedUpdatedAt;

  // Fetch products from stock and harga
  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const stockRes = await fetch("/api/stock");
        const stockJson = await stockRes.json();
        const stockItems = (stockJson.data || []).map((s: any) => ({
          id: s.id,
          name: s.name,
          isProduk: true, // All items from stock table with stock_id should track stock
          unit_price: s.harga_jual || 0,
          current_qty: s.current_qty,
        }));

        const hargaRes = await fetch("/api/harga");
        const hargaJson = await hargaRes.json();
        const hargaItems = (hargaJson.data || []).map((h: any) => {
          const isDonat = h.nama.toLowerCase().includes('donat');
          return {
            id: h.id,
            name: h.nama,
            isProduk: isDonat, // Donat variants are produk
            unit_price: h.harga,
            current_qty: undefined,
            isi: h.isi,
          };
        });

        // Combine stock items and harga items so everything appears in dropdown
        const merged = [];
        
        // First add all stock items
        for (const s of (stockJson.data || [])) {
          merged.push({
            id: s.id,
            name: s.name,
            isProduk: s.type === 'stock',
            unit_price: s.harga_jual || 0,
            current_qty: s.current_qty,
            stock_id: s.id,
          });
        }

        // Then add harga items (variants like Donat /6, /12, Dimsum /3, Nasi Tim, etc.)
        for (const h of (hargaJson.data || [])) {
          const stockName = h.nama.split(' /')[0].split(' ')[0].toLowerCase();
          const matchingStock = (stockJson.data || []).find((s: any) => s.name.toLowerCase().includes(stockName));
          
          merged.push({
            id: h.id + 1000, // offset id to avoid collision
            name: h.nama,
            isProduk: h.tipe === 'stock',
            unit_price: h.harga,
            current_qty: matchingStock ? matchingStock.current_qty : undefined,
            stock_id: matchingStock ? matchingStock.id : undefined,
            isi: h.isi,
          });
        }

        setProducts(merged);
      } catch (err) {
        console.error("Failed to fetch products:", err);
      } finally {
        setProductsLoading(false);
      }
    };
    fetchProducts();
  }, []);

  const addItem = () => {
    setItems([...items, { name: "", isProduk: true, qty: 1, unit_price: 0 }]);
  };

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const updateItem = (index: number, field: keyof PenjualanItem, value: any) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    setItems(newItems);
  };

  const handleProductSelect = (index: number, productName: string) => {
    const product = products.find(p => p.name === productName);
    if (product) {
      const newItems = [...items];
      newItems[index] = {
        ...newItems[index],
        name: product.name,
        isProduk: product.isProduk,
        unit_price: product.unit_price || 0,
        stock_id: product.stock_id,
      };
      setItems(newItems);
    }
  };

  const calculateTotal = () => {
    return items.reduce((sum, item) => sum + item.qty * item.unit_price, 0);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const validItems = items.filter(item => item.name && item.qty > 0 && item.unit_price >= 0);
    if (validItems.length === 0) {
      setError("Minimal 1 produk harus diisi");
      setSubmitting(false);
      return;
    }
    if (!customer || !address) {
      setError("Customer dan Alamat wajib diisi");
      setSubmitting(false);
      return;
    }

    const total = calculateTotal();
    const invoiceId = data?.invoiceId || `TX-${new Date().toISOString().slice(0,10).replace(/-/g,'')}-${Date.now().toString().slice(-4)}`;

    const payload: any = {
      invoiceId,
      customer,
      waktu: new Date().toISOString().slice(0, 19).replace("T", " "),
      payment_method: paymentMethod,
      address,
      total,
      items: validItems.map(item => ({
        stock_id: item.stock_id || null,
        name: item.name,
        isProduk: item.isProduk,
        qty: item.qty,
        unit_price: item.unit_price,
      })),
    };

    if (type === "update" && data?.id) {
      payload.id = data.id;
      payload.status = status;
      if (expectedUpdatedAt) {
        payload._expectedUpdatedAt = expectedUpdatedAt;
      }
    }

    // Show JSON preview modal instead of alert
    setPreviewPayload(payload);
    setShowJsonPreview(true);
    setSubmitting(false);
  };

  const confirmSubmit = async () => {
    if (!previewPayload) return;
    setShowJsonPreview(false);
    setSubmitting(true);
    setError(null);

    try {
      const url = type === "create" ? "/api/penjualan" : `/api/penjualan/${data!.id}`;
      const method = type === "create" ? "POST" : "PATCH";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(previewPayload),
      });

      const result = await res.json();

      if (!res.ok) {
        if (res.status === 409 && result.error === "CONFLICT") {
          setError(result.message || "Data sudah diubah oleh user lain. Refresh dan coba lagi.");
          if (result.serverData) {
            setCustomer(result.serverData.customer);
            setPaymentMethod(result.serverData.payment_method as PaymentMethod);
            setAddress(result.serverData.address);
            setStatus(result.serverData.status);
          }
        } else {
          setError(result.error || "Gagal menyimpan data");
        }
        setSubmitting(false);
        return;
      }

      onSuccess?.();
    } catch (err) {
      setError("Network error: " + (err instanceof Error ? err.message : "Unknown"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="p-4 flex flex-col gap-4 max-h-[80vh] overflow-y-auto">
      <h2 className="text-lg font-semibold text-center">
        {type === "create" ? "Tambah Penjualan" : "Edit Penjualan"}
      </h2>

      {error && (
        <div className="bg-red-50 text-red-700 p-3 rounded text-sm">
          {error}
        </div>
      )}

      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium">Customer</label>
        <input
          type="text"
          value={customer}
          onChange={(e) => setCustomer(e.target.value)}
          className="border border-gray-300 rounded px-3 py-2"
          required
        />
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium">Metode Pembayaran</label>
        <select
          value={paymentMethod}
          onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
          className="border border-gray-300 rounded px-3 py-2"
        >
          {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium">Alamat / Gerai</label>
        <input
          type="text"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          className="border border-gray-300 rounded px-3 py-2"
          required
        />
      </div>

      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium">Status</label>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="border border-gray-300 rounded px-3 py-2"
        >
          <option value="pending">Pending</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <div className="border-t pt-4">
        <div className="flex justify-between items-center mb-2">
          <label className="text-sm font-medium">Produk</label>
          <button type="button" onClick={addItem} className="text-xs text-lamaPurple hover:underline">
            + Tambah Produk
          </button>
        </div>
        {items.map((item, index) => (
          <div key={index} className="flex flex-col gap-2 mb-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex-1 min-w-[180px] pr-8">
                {productsLoading ? (
                  <select
                    disabled
                    className="border border-gray-300 rounded px-2 py-1.5 w-full text-sm bg-gray-100"
                  >
                    <option>Memuat produk...</option>
                  </select>
                ) : (
                  <select
                    value={item.name}
                    onChange={(e) => handleProductSelect(index, e.target.value)}
                    className="border border-gray-300 rounded px-2 py-1.5 w-full text-sm bg-white pr-8"
                    required
                  >
                    <option value="">Pilih Produk</option>
                    {products.map(p => (
                      <option key={p.name} value={p.name}>
                        {p.name} {p.current_qty !== undefined ? `(Stok: ${p.current_qty})` : (p.isi && p.isi > 1 ? `(Paket: ${p.isi} pcs)` : '')} — Rp {p.unit_price.toLocaleString()}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <span 
                className={`inline-flex items-center px-2 py-1 text-xs font-medium rounded cursor-pointer hover:opacity-80 ${item.isProduk ? "bg-green-100 text-green-700" : "bg-blue-100 text-blue-700"}`}
                onClick={() => updateItem(index, "isProduk", !item.isProduk)}
                title="Klik untuk ganti Produk/Consumable"
              >
                {item.isProduk ? "Produk" : "Consumable"}
              </span>
              <input
                type="number"
                min="1"
                placeholder="Qty"
                value={item.qty}
                onChange={(e) => updateItem(index, "qty", parseInt(e.target.value) || 0)}
                className="border border-gray-300 rounded px-2 py-1 text-sm w-[70px]"
              />
              <input
                type="number"
                min="0"
                placeholder="Harga"
                value={item.unit_price}
                onChange={(e) => updateItem(index, "unit_price", parseInt(e.target.value) || 0)}
                className="border border-gray-300 rounded px-2 py-1 text-sm w-[100px]"
              />
              <span className="text-xs font-semibold text-gray-500 whitespace-nowrap">
                Subtotal: Rp {(item.qty * item.unit_price).toLocaleString()}
              </span>
              <button
                type="button"
                onClick={() => removeItem(index)}
                className="text-red-500 hover:text-red-700 text-lg font-bold leading-none p-1 ml-1 shrink-0"
                title="Hapus item"
                aria-label="Hapus item"
              >
                ✕
              </button>
            </div>
          </div>
        ))}
        <div className="text-right font-medium text-lg">
          Total: Rp {calculateTotal().toLocaleString()}
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={() => window.history.back()}
          className="bg-gray-200 text-gray-800 py-2 px-4 rounded-md"
          disabled={submitting}
        >
          Batal
        </button>
        <button
          type="submit"
          className="bg-lamaYellow text-white py-2 px-4 rounded-md"
          disabled={submitting}
        >
          {submitting ? "Menyimpan..." : type === "create" ? "Simpan" : "Update"}
        </button>
      </div>

      {showJsonPreview && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white rounded-2xl p-6 max-h-[85vh] overflow-auto shadow-2xl">
            <h2 className="text-lg font-bold mb-3">Preview Data Transaksi (JSON)</h2>
            <p className="text-xs text-gray-500 mb-4">Periksa data berikut sebelum dikirim ke server:</p>
            <div className="bg-gray-50 rounded-xl p-4 font-mono text-xs text-gray-800 overflow-auto max-h-[50vh] border border-gray-200">
              <pre>{JSON.stringify(previewPayload, null, 2)}</pre>
            </div>
            <div className="flex gap-2 mt-5">
              <button
                type="button"
                onClick={() => setShowJsonPreview(false)}
                className="flex-1 min-h-11 rounded-xl border border-gray-300 font-semibold text-gray-700 bg-white hover:bg-gray-50"
              >
                Batal / Edit Lagi
              </button>
              <button
                type="button"
                onClick={confirmSubmit}
                disabled={submitting}
                className="flex-1 min-h-11 rounded-xl bg-lamaYellow text-white font-bold disabled:opacity-50"
              >
                {submitting ? "Mengirim..." : "Kirim / Simpan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}