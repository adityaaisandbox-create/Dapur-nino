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
      const transformed = (json.data || []).map((item: any) => ({
        id: item.id,
        name: item.name,
        category: item.category,
        type: item.type,
        unit: item.unit,
        current_qty: item.currentQty ?? item.current_qty ?? 0,
        initial_qty: item.initialQty ?? item.initial_qty ?? 0,
        min_qty: item.minQty ?? item.min_qty ?? 0,
        harga_beli: item.hargaBeli ?? item.harga_beli ?? 0,
        harga_jual: item.hargaJual ?? item.harga_jual ?? 0,
        is_active: item.isActive ?? item.is_active ?? 1,
        created_at: item.createdAt ?? item.created_at ?? '',
        updated_at: item.updatedAt ?? item.updated_at ?? '',
      }));
      setData(transformed);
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