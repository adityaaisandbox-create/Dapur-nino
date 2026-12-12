import { useState, useEffect, useCallback } from 'react';

export type StockMovement = {
  id: number;
  stock_id: number;
  movement_type: 'in' | 'out';
  quantity: number;
  reference_type: string;
  reference_id: number | null;
  reference_note: string | null;
  unit_cost: number | null;
  total_cost: number | null;
  waktu: string; // normalized to "YYYY-MM-DD HH:MM:SS"
  created_by: string;
  stock_name: string;
  category: string;
  type: string;
  unit: string;
};

export function useStockMovement(intervalMs = 30000) {
  const [data, setData] = useState<StockMovement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const normalizeWaktu = (waktu: string | number | Date): string => {
    if (typeof waktu === 'number') {
      // Prisma stores as timestamp (ms)
      return new Date(waktu).toISOString().replace('T', ' ').slice(0, 19);
    }
    if (waktu instanceof Date) {
      return waktu.toISOString().replace('T', ' ').slice(0, 19);
    }
    // Already string (SQLite format)
    return waktu;
  };

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch('/api/stock/movement');
      if (!res.ok) throw new Error('Failed to fetch');
      const json = await res.json();
      const normalized = (json.data || []).map((item: any) => ({
        ...item,
        waktu: normalizeWaktu(item.waktu),
      }));
      setData(normalized);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, []);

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