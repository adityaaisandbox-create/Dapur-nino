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
  waktu: string;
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

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch('/api/stock/movement');
      if (!res.ok) throw new Error('Failed to fetch');
      const json = await res.json();
      setData(json.data || []);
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