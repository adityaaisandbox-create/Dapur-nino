import { useState, useEffect, useCallback } from 'react';

export type PenjualanItem = {
  name: string;
  qty: number;
  unit_price: number;
  isProduk: boolean;
  stock_id?: number | null;
};

export type Penjualan = {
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
  shift_id?: number | null;
  updated_at: string;
  items: PenjualanItem[];
};

export function usePenjualan(intervalMs = 30000, shiftId?: number | 'all' | null) {
  const [data, setData] = useState<Penjualan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (shiftId === 'all') {
        params.set('shift_id', 'all');
      } else if (typeof shiftId === 'number') {
        params.set('shift_id', String(shiftId));
      }
      // Default: no param means current active shift (handled by API)
      const res = await fetch(`/api/penjualan?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to fetch');
      const json = await res.json();
      setData(json.data || []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, [shiftId]);

  const refresh = useCallback(() => {
    setLoading(true);
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    fetchData();
    const timer = setInterval(fetchData, intervalMs);
    return () => clearInterval(timer);
  }, [fetchData, intervalMs]);

  return { data, loading, error, refresh };
}