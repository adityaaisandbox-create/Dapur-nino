"use client";

import { useEffect, useState } from "react";
import { marked } from "marked";
import Image from "next/image";

export default function ManualPage() {
  const [markdown, setMarkdown] = useState<string>("");
  const [html, setHtml] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastModified, setLastModified] = useState<string | null>(null);

  const fetchManual = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/manual");
      if (!res.ok) throw new Error("Failed to fetch manual");
      const data = await res.json();
      setMarkdown(data.content);
      setHtml(marked.parse(data.content) as string);
      setLastModified(data.lastModified);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchManual();
    // Poll for updates every 30 seconds
    const timer = setInterval(fetchManual, 30000);
    return () => clearInterval(timer);
  }, []);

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
          <p>Error loading manual: {error}</p>
          <button onClick={fetchManual} className="ml-4 px-4 py-2 bg-lamaPurple text-white rounded">
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white p-4 rounded-md flex-1 m-4 mt-0 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
        <div>
          <h1 className="text-xl font-semibold">Manual & Dokumentasi Database</h1>
          <p className="text-sm text-gray-500 mt-1">
            Sumber: <code className="bg-gray-100 px-1 rounded">DATABASE_WIKI.md</code> —
            {lastModified
              ? `Terakhir diperbarui: ${new Date(lastModified).toLocaleString("id-ID")}`
              : "Memuat..."}
          </p>
        </div>
        <button
          onClick={fetchManual}
          className="px-4 py-2 bg-lamaPurple text-white rounded hover:bg-lamaPurple/90 transition flex items-center gap-2"
        >
          <Image src="/update.png" alt="" width={16} height={16} />
          Refresh
        </button>
      </div>

      {/* Content */}
      <div
        className="prose prose-slate max-w-none prose-headings:text-lamaPurple prose-a:text-lamaPurple prose-a:no-underline hover:prose-a:underline prose-code:bg-gray-100 prose-code:px-1 prose-code:rounded prose-code:text-lamaPurple prose-pre:bg-gray-900 prose-pre:text-gray-100"
        dangerouslySetInnerHTML={{ __html: html }}
      />

      {/* Footer */}
      <div className="mt-8 pt-6 border-t border-gray-200 text-xs text-gray-500">
        <p>
          Dokumentasi ini di-generate otomatis dari file <code>DATABASE_WIKI.md</code> di root project.
          Perubahan pada file akan ter-reflect otomatis dalam 30 detik (atau klik Refresh).
        </p>
      </div>
    </div>
  );
}