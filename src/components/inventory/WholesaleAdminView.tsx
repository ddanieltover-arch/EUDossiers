import React, { useEffect, useState } from 'react';
import { Download, FileText, RefreshCw, Save, Search } from 'lucide-react';
import { DEFAULT_WHOLESALE_CONFIG, TierCountingMode, WholesaleConfig } from '../../config/wholesaleConfig';
import { formatCentsEUR, fromCents } from '../../utils/wholesalePricing';

interface AdminInvoiceRecord {
  id: string;
  invoiceNumber: string;
  status: string;
  totalUnits: number;
  wholesaleSubtotalCents: number;
  totalSavingsCents: number;
  currency: string;
  createdAt: string;
  expiresAt: string;
  emailedTo?: string;
  buyer?: {
    name?: string;
    company?: string;
    email?: string;
  };
  lines: Array<{ productId: string; quantity: number }>;
}

export const WholesaleAdminView: React.FC = () => {
  const [config, setConfig] = useState<WholesaleConfig>(DEFAULT_WHOLESALE_CONFIG);
  const [invoices, setInvoices] = useState<AdminInvoiceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [cfgRes, invRes] = await Promise.all([
        fetch('/api/wholesale/settings'),
        fetch('/api/wholesale/invoice?list=1'),
      ]);
      if (cfgRes.ok) {
        const cfgData = await cfgRes.json();
        if (cfgData?.config) setConfig(cfgData.config);
      }
      if (invRes.ok) {
        const invData = await invRes.json();
        if (Array.isArray(invData?.invoices)) setInvoices(invData.invoices);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    try {
      const res = await fetch('/api/wholesale/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      if (!res.ok) throw new Error('Failed to save wholesale settings.');
      setSaveMessage('Wholesale & invoice settings saved.');
    } catch (err) {
      setSaveMessage(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleRedownload = async (inv: AdminInvoiceRecord) => {
    const res = await fetch('/api/wholesale/invoice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'download',
        items: inv.lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
        buyer: inv.buyer || {},
      }),
    });
    const data = await res.json();
    if (res.ok && data.pdfBase64) {
      const bin = atob(data.pdfBase64);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      const blob = new Blob([arr], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = data.filename || `${inv.invoiceNumber}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
  };

  const handleExportCsv = () => {
    const headers = ['Invoice Number', 'Date', 'Buyer', 'Email', 'Units', 'Total EUR', 'Status'];
    const rows = filteredInvoices.map((inv) => [
      inv.invoiceNumber,
      inv.createdAt.slice(0, 10),
      `"${inv.buyer?.company || inv.buyer?.name || 'Guest'}"`,
      `"${inv.emailedTo || inv.buyer?.email || ''}"`,
      inv.totalUnits,
      fromCents(inv.wholesaleSubtotalCents).toFixed(2),
      inv.status,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wholesale-invoices-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const filteredInvoices = invoices.filter((inv) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      inv.invoiceNumber.toLowerCase().includes(q) ||
      (inv.emailedTo || '').toLowerCase().includes(q) ||
      (inv.buyer?.name || '').toLowerCase().includes(q) ||
      (inv.buyer?.company || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Settings Form */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-[var(--color-bg-card)] border border-[var(--color-border)] rounded-2xl p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-[var(--color-text-primary)]">
              Wholesale &amp; Proforma Invoice Settings
            </h2>
            <p className="text-xs text-[var(--color-text-muted)]">
              Configure MOQ, mix-and-match tier counting, and proforma invoice rules.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-[#04928F] hover:bg-[#037c7a] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>

        {saveMessage && (
          <div className="text-xs font-semibold text-emerald-500">{saveMessage}</div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <label className="space-y-1">
            <span className="font-bold text-[var(--color-text-secondary)]">Wholesale Enabled</span>
            <select
              value={config.enabled ? 'true' : 'false'}
              onChange={(e) => setConfig((c) => ({ ...c, enabled: e.target.value === 'true' }))}
              className="w-full p-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)]"
            >
              <option value="true">Enabled</option>
              <option value="false">Disabled</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-bold text-[var(--color-text-secondary)]">Global MOQ (units)</span>
            <input
              type="number"
              min={1}
              value={config.globalMoq}
              onChange={(e) => setConfig((c) => ({ ...c, globalMoq: Math.max(1, Number(e.target.value)) }))}
              className="w-full p-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)]"
            />
          </label>

          <label className="space-y-1">
            <span className="font-bold text-[var(--color-text-secondary)]">Tier Counting Mode</span>
            <select
              value={config.tierCountingMode}
              onChange={(e) => setConfig((c) => ({ ...c, tierCountingMode: e.target.value as TierCountingMode }))}
              className="w-full p-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)]"
            >
              <option value="wholeCart">Whole Cart (Mix &amp; Match)</option>
              <option value="perCategory">Per Category</option>
              <option value="perProduct">Per Product</option>
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-bold text-[var(--color-text-secondary)]">Invoice Validity (days)</span>
            <input
              type="number"
              min={1}
              value={config.invoice.validityDays}
              onChange={(e) =>
                setConfig((c) => ({
                  ...c,
                  invoice: { ...c.invoice, validityDays: Math.max(1, Number(e.target.value)) },
                }))
              }
              className="w-full p-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)]"
            />
          </label>
        </div>
      </form>

      {/* Invoices List */}
      <div className="bg-[var(--color-bg-card)] border border-[var(--color-border)] rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#04928F]" />
            <h3 className="text-base font-extrabold text-[var(--color-text-primary)]">
              Proforma Invoices ({filteredInvoices.length})
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--color-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search invoice # or email..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-primary)] text-xs"
              />
            </div>
            <button
              type="button"
              onClick={loadData}
              className="px-3 py-1.5 rounded-xl border border-[var(--color-border)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-1.5 rounded-xl border border-[var(--color-border)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="text-xs text-[var(--color-text-muted)] py-6 text-center">Loading invoices...</div>
        ) : filteredInvoices.length === 0 ? (
          <div className="text-xs text-[var(--color-text-muted)] py-6 text-center">
            No proforma invoices generated yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-[var(--color-text-muted)]">
                  <th className="py-2 pr-3">Invoice #</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Buyer</th>
                  <th className="py-2 pr-3">Units</th>
                  <th className="py-2 pr-3">Total</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">PDF</th>
                </tr>
              </thead>
              <tbody>
                {filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="border-b border-[var(--color-border-subtle)]">
                    <td className="py-2.5 pr-3 font-mono font-bold text-[var(--color-text-primary)]">{inv.invoiceNumber}</td>
                    <td className="py-2.5 pr-3 text-[var(--color-text-muted)]">{inv.createdAt.slice(0, 10)}</td>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-[var(--color-text-primary)]">{inv.buyer?.company || inv.buyer?.name || 'Guest'}</div>
                      {(inv.emailedTo || inv.buyer?.email) && (
                        <div className="text-[10px] text-[var(--color-text-muted)]">{inv.emailedTo || inv.buyer?.email}</div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">{inv.totalUnits}</td>
                    <td className="py-2.5 pr-3 font-bold text-emerald-500">{formatCentsEUR(inv.wholesaleSubtotalCents)}</td>
                    <td className="py-2.5 pr-3">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#04928F]/15 text-[#04928F]">
                        {inv.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleRedownload(inv)}
                        className="inline-flex items-center gap-1 text-[#04928F] hover:underline font-semibold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
