"use client";

import { useState, useEffect, useCallback } from "react";

export interface Stock {
  id: number;
  name: string;
  category: string;
  type: string;
  unit: string;
  current_qty: number;
  initial_qty: number;
  min_qty: number;
  harga_beli: number;
  harga_jual: number;
  is_active: number;
  created_at: string;
  updated_at: string;
}

interface UseStockResult {
  data: Stock[];
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useStock(intervalMs = 30000): UseStockResult {
  const [data, setData] = useState<Stock[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch("/api/stock");
      if (!res.ok) throw new Error("Failed to fetch");
      const json = await res.json();
      setData(json.data || []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    if (intervalMs > 0) {
      const id = setInterval(fetchData, intervalMs);
      return () => clearInterval(id);
    }
  }, [fetchData, intervalMs]);

  return { data, loading, error, refresh: fetchData };
}