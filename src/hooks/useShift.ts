import { useState, useEffect } from 'react';

export interface Shift {
  id: number;
  shift_date: string;
  shift_number: number;
  opened_at: string;
  closed_at: string | null;
  opened_by: string;
  closed_by: string | null;
  cash_total: number;
  qris_total: number;
  transfer_total: number;
  total_transaksi?: number;
  status: 'open' | 'closed';
}

interface ShiftData {
  current: Shift | null;
  todayShifts: Shift[];
}

export function useShift(shiftRefreshInterval = 60000) {
  const [shiftData, setShiftData] = useState<ShiftData>({ current: null, todayShifts: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/shifts');
      if (!response.ok) throw new Error('Failed to fetch shifts');
      const result = await response.json();
      setShiftData(result.data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();

    // Auto-refresh every shiftRefreshInterval
    const interval = setInterval(refresh, shiftRefreshInterval);
    return () => clearInterval(interval);
  }, [shiftRefreshInterval]);

  return { shiftData, loading, error, refresh };
}