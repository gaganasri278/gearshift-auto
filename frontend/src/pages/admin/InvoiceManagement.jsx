import React, { useState, useEffect } from 'react';
import { 
  FileText, Download, CheckCircle2, Clock, AlertCircle, 
  Search, Filter, Receipt, CreditCard, X, ArrowUpRight, 
  ShieldCheck, Banknote, Ban, RefreshCw, Eye
} from 'lucide-react';
import { invoiceService } from '../../services/invoiceService';
import { formatINR } from '../../utils/currency';

export default function InvoiceManagement() {
  const [activeTab, setActiveTab] = useState('invoices'); // 'invoices' | 'payments'
  
  // Invoices state
  const [invoices, setInvoices] = useState([]);
  const [invoiceLoading, setInvoiceLoading] = useState(true);
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState('all'); // all | unpaid | paid | cancelled

  // Payments state
  const [payments, setPayments] = useState([]);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('all');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('all');

  // Modals state
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [cancelModalInvoice, setCancelModalInvoice] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelLoading, setCancelLoading] = useState(false);
  
  const [offlinePayInvoice, setOfflinePayInvoice] = useState(null);
  const [offlineMethod, setOfflineMethod] = useState('cash');
  const [offlineNotes, setOfflineNotes] = useState('');
  const [offlineLoading, setOfflineLoading] = useState(false);

  const [toastMessage, setToastMessage] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);

  useEffect(() => {
    fetchInvoices();
  }, [invoiceStatusFilter]);

  useEffect(() => {
    if (activeTab === 'payments') {
      fetchPayments();
    }
  }, [activeTab, paymentStatusFilter, paymentMethodFilter]);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const fetchInvoices = async () => {
    try {
      setInvoiceLoading(true);
      setErrorMessage(null);
      const params = {};
      if (invoiceStatusFilter === 'unpaid' || invoiceStatusFilter === 'paid') {
        params.payment_status = invoiceStatusFilter;
      } else if (invoiceStatusFilter === 'cancelled') {
        params.status = 'cancelled';
      }
      if (invoiceSearch) {
        params.search = invoiceSearch;
      }

      const res = await invoiceService.getAdminInvoices(params);
      if (res.success) {
        setInvoices(res.data || []);
      }
    } catch (err) {
      setErrorMessage(err.message || 'Failed to load invoices.');
    } finally {
      setInvoiceLoading(false);
    }
  };

  const fetchPayments = async () => {
    try {
      setPaymentLoading(true);
      setErrorMessage(null);
      const params = {};
      if (paymentStatusFilter !== 'all') params.status = paymentStatusFilter;
      if (paymentMethodFilter !== 'all') params.method = paymentMethodFilter;

      const res = await invoiceService.getAdminPayments(params);
      if (res.success) {
        setPayments(res.data || []);
      }
    } catch (err) {
      setErrorMessage(err.message || 'Failed to load payments.');
    } finally {
      setPaymentLoading(false);
    }
  };

  const handleDownloadPdf = async (inv) => {
    try {
      await invoiceService.downloadInvoicePdf(inv.id, inv.invoice_number);
    } catch (err) {
      alert('Failed to download invoice PDF.');
    }
  };

  const handleCancelInvoice = async () => {
    if (!cancelModalInvoice || !cancelReason.trim()) {
      alert('Please provide a mandatory cancellation reason.');
      return;
    }
    try {
      setCancelLoading(true);
      const res = await invoiceService.cancelAdminInvoice(cancelModalInvoice.id, cancelReason);
      if (res.success) {
        showToast(`Invoice #${cancelModalInvoice.invoice_number} cancelled successfully.`);
        setCancelModalInvoice(null);
        setCancelReason('');
        fetchInvoices();
      }
    } catch (err) {
      alert(err.message || 'Failed to cancel invoice.');
    } finally {
      setCancelLoading(false);
    }
  };

  const handleRecordOfflinePayment = async () => {
    if (!offlinePayInvoice || !offlineNotes.trim()) {
      alert('Receipt number or transaction reference notes are required.');
      return;
    }
    try {
      setOfflineLoading(true);
      const res = await invoiceService.recordOfflinePayment(offlinePayInvoice.id, {
        payment_method: offlineMethod,
        transaction_notes: offlineNotes
      });
      if (res.success) {
        showToast(`Offline payment recorded. Invoice #${offlinePayInvoice.invoice_number} marked as Paid.`);
        setOfflinePayInvoice(null);
        setOfflineNotes('');
        fetchInvoices();
      }
    } catch (err) {
      alert(err.message || 'Failed to record offline payment.');
    } finally {
      setOfflineLoading(false);
    }
  };

  // KPI Calculations
  const totalInvoicedAmt = invoices.reduce((sum, i) => sum + (i.status !== 'cancelled' ? Number(i.total_amount) : 0), 0);
  const realizedRevenue = invoices.filter(i => i.payment_status === 'paid').reduce((sum, i) => sum + Number(i.total_amount), 0);
  const pendingReceivables = invoices.filter(i => i.payment_status === 'unpaid' && i.status !== 'cancelled').reduce((sum, i) => sum + Number(i.total_amount), 0);
  const paidCount = invoices.filter(i => i.payment_status === 'paid').length;

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-emerald-700 text-white px-4 py-2.5 rounded-xl shadow-lg text-xs font-bold flex items-center gap-2 animate-in fade-in slide-in-from-top-4">
          <CheckCircle2 className="w-4 h-4 text-emerald-300" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header */}
      <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-50 border border-purple-200 text-purple-700 text-xs font-semibold mb-2">
            <Receipt className="w-3.5 h-3.5" />
            <span>Executive Finance & Accounting</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Invoices & Payments Master
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Commercial invoicing, GST accounting (18%), verified payment reconciliation, and offline settlements.
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200 self-start sm:self-auto">
          <button
            onClick={() => setActiveTab('invoices')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'invoices'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>Invoices Ledger</span>
          </button>
          <button
            onClick={() => setActiveTab('payments')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 ${
              activeTab === 'payments'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Payment Records</span>
          </button>
        </div>
      </div>

      {/* Financial KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
          <span className="text-xs text-slate-400 font-medium">Realized Paid Revenue</span>
          <div className="text-2xl font-black text-emerald-600 tracking-tight mt-1">
            {formatINR(realizedRevenue)}
          </div>
          <span className="text-[11px] text-slate-500 mt-1 block">{paidCount} invoices settled in full</span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
          <span className="text-xs text-slate-400 font-medium">Pending Receivables</span>
          <div className="text-2xl font-black text-amber-600 tracking-tight mt-1">
            {formatINR(pendingReceivables)}
          </div>
          <span className="text-[11px] text-slate-500 mt-1 block">Awaiting customer payment</span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
          <span className="text-xs text-slate-400 font-medium">Total Invoiced (Gross)</span>
          <div className="text-2xl font-black text-slate-900 tracking-tight mt-1">
            {formatINR(totalInvoicedAmt)}
          </div>
          <span className="text-[11px] text-slate-500 mt-1 block">Across active issued invoices</span>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
          <span className="text-xs text-slate-400 font-medium">Standard GST Rate</span>
          <div className="text-2xl font-black text-blue-600 tracking-tight mt-1">
            18.0%
          </div>
          <span className="text-[11px] text-slate-500 mt-1 block">CGST 9% + SGST 9% applied</span>
        </div>
      </div>

      {/* ======================================================== */}
      {/* TAB 1: INVOICES LEDGER                                   */}
      {/* ======================================================== */}
      {activeTab === 'invoices' && (
        <div className="space-y-4">
          {/* Controls Bar */}
          <div className="p-4 rounded-xl bg-white border border-slate-200/80 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={invoiceSearch}
                onChange={(e) => setInvoiceSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && fetchInvoices()}
                placeholder="Search invoice #, customer name, phone..."
                className="w-full pl-9 pr-4 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
              {[
                { id: 'all', label: 'All Invoices' },
                { id: 'unpaid', label: 'Unpaid' },
                { id: 'paid', label: 'Paid' },
                { id: 'cancelled', label: 'Cancelled' },
              ].map((s) => (
                <button
                  key={s.id}
                  onClick={() => setInvoiceStatusFilter(s.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    invoiceStatusFilter === s.id
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {s.label}
                </button>
              ))}
              <button
                onClick={fetchInvoices}
                className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 transition"
                title="Refresh List"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Invoices Table */}
          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
            {invoiceLoading ? (
              <div className="p-12 text-center flex flex-col items-center justify-center">
                <div className="w-8 h-8 border-2 border-purple-600 border-t-transparent rounded-full animate-spin mb-3"></div>
                <p className="text-xs text-slate-500">Loading invoice master records...</p>
              </div>
            ) : invoices.length === 0 ? (
              <div className="p-12 text-center text-slate-500 text-xs">
                No invoices found matching current filter parameters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 text-slate-500 text-[11px] uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Invoice #</th>
                      <th className="py-3 px-4 font-semibold">Date</th>
                      <th className="py-3 px-4 font-semibold">Customer</th>
                      <th className="py-3 px-4 font-semibold">Vehicle</th>
                      <th className="py-3 px-4 font-semibold text-right">Subtotal</th>
                      <th className="py-3 px-4 font-semibold text-right">GST (18%)</th>
                      <th className="py-3 px-4 font-semibold text-right">Total (₹)</th>
                      <th className="py-3 px-4 font-semibold text-center">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {invoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4 font-mono font-bold text-blue-700">
                          {inv.invoice_number}
                        </td>
                        <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                          {new Date(inv.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-bold text-slate-900 block">{inv.customer_name || 'Customer'}</span>
                          <span className="text-[11px] text-slate-400">{inv.customer_phone}</span>
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-semibold text-slate-800 block">{inv.vehicle_plate}</span>
                          <span className="text-[11px] text-slate-400">{inv.vehicle_make} {inv.vehicle_model}</span>
                        </td>
                        <td className="py-3 px-4 text-right text-slate-600">
                          {formatINR(inv.subtotal)}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-600">
                          {formatINR(inv.tax_amount)}
                        </td>
                        <td className="py-3 px-4 text-right font-black text-slate-900">
                          {formatINR(inv.total_amount)}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {inv.status === 'cancelled' ? (
                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 font-bold text-[10px]">
                              CANCELLED
                            </span>
                          ) : inv.payment_status === 'paid' ? (
                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px] border border-emerald-200">
                              PAID
                            </span>
                          ) : (
                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 font-bold text-[10px] border border-amber-200">
                              UNPAID
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                          <button
                            onClick={() => setSelectedInvoice(inv)}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                            title="View Full Itemization"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDownloadPdf(inv)}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700"
                            title="Download PDF"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          {inv.payment_status === 'unpaid' && inv.status !== 'cancelled' && (
                            <>
                              <button
                                onClick={() => {
                                  setOfflinePayInvoice(inv);
                                  setOfflineMethod('cash');
                                  setOfflineNotes('');
                                }}
                                className="p-1.5 rounded-lg border border-emerald-200 hover:bg-emerald-50 text-emerald-700 font-semibold"
                                title="Record Offline Settlement"
                              >
                                <Banknote className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => {
                                  setCancelModalInvoice(inv);
                                  setCancelReason('');
                                }}
                                className="p-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-rose-700 font-semibold"
                                title="Cancel Invoice"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: PAYMENT TRANSACTIONS                              */}
      {/* ======================================================== */}
      {activeTab === 'payments' && (
        <div className="space-y-4">
          {/* Controls Bar */}
          <div className="p-4 rounded-xl bg-white border border-slate-200/80 shadow-sm flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-600">Status:</span>
              {['all', 'successful', 'pending', 'failed'].map((st) => (
                <button
                  key={st}
                  onClick={() => setPaymentStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition ${
                    paymentStatusFilter === st
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-600">Method:</span>
              {['all', 'cash', 'card', 'upi', 'gateway'].map((m) => (
                <button
                  key={m}
                  onClick={() => setPaymentMethodFilter(m)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase transition ${
                    paymentMethodFilter === m
                      ? 'bg-purple-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {m}
                </button>
              ))}
              <button
                onClick={fetchPayments}
                className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 transition"
                title="Refresh Payments"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Payments Table */}
          <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
            {paymentLoading ? (
              <div className="p-12 text-center flex flex-col items-center justify-center">
                <div className="w-8 h-8 border-2 border-purple-600 border-t-transparent rounded-full animate-spin mb-3"></div>
                <p className="text-xs text-slate-500">Loading payment audit log...</p>
              </div>
            ) : payments.length === 0 ? (
              <div className="p-12 text-center text-slate-500 text-xs">
                No payment transactions recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 text-slate-500 text-[11px] uppercase tracking-wider border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Payment Ref</th>
                      <th className="py-3 px-4 font-semibold">Timestamp</th>
                      <th className="py-3 px-4 font-semibold">Invoice #</th>
                      <th className="py-3 px-4 font-semibold">Customer</th>
                      <th className="py-3 px-4 font-semibold">Method</th>
                      <th className="py-3 px-4 font-semibold text-right">Amount (₹)</th>
                      <th className="py-3 px-4 font-semibold">Gateway / Notes</th>
                      <th className="py-3 px-4 font-semibold text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {payments.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3 px-4 font-mono font-bold text-slate-900">
                          {p.payment_reference}
                        </td>
                        <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                          {new Date(p.created_at).toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 px-4 font-mono text-blue-700">
                          {p.invoice_number || `ID #${p.invoice_id}`}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900">
                          {p.customer_name || `Cust #${p.customer_id}`}
                        </td>
                        <td className="py-3 px-4 uppercase text-slate-600 font-semibold">
                          {p.payment_method}
                        </td>
                        <td className="py-3 px-4 text-right font-black text-slate-900">
                          {formatINR(p.amount)}
                        </td>
                        <td className="py-3 px-4 text-slate-500 max-w-xs truncate" title={p.transaction_notes}>
                          {p.gateway_payment_id || p.transaction_notes || 'Direct payment'}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {p.payment_status === 'successful' ? (
                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px] border border-emerald-200">
                              SUCCESS
                            </span>
                          ) : p.payment_status === 'pending' ? (
                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 font-bold text-[10px] border border-amber-200">
                              PENDING
                            </span>
                          ) : (
                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold text-[10px] border border-rose-200">
                              FAILED
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 3. INVOICE DETAIL VIEW MODAL                             */}
      {/* ======================================================== */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center border border-purple-100">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Master Invoice #{selectedInvoice.invoice_number}
                  </h3>
                  <span className="text-xs text-slate-500">
                    Customer: {selectedInvoice.customer_name} • Vehicle: {selectedInvoice.vehicle_plate}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setSelectedInvoice(null)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 text-xs">
              {/* Itemized Table */}
              <div>
                <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">Itemized Billable Scope</h4>
                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 text-slate-500 text-[11px] uppercase border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">Description</th>
                        <th className="py-2.5 px-3 font-semibold">Type</th>
                        <th className="py-2.5 px-3 font-semibold text-center">Qty</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Unit Rate</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {selectedInvoice.items && selectedInvoice.items.length > 0 ? (
                        selectedInvoice.items.map((item, idx) => (
                          <tr key={idx}>
                            <td className="py-2 px-3 font-medium text-slate-900">{item.description}</td>
                            <td className="py-2 px-3 capitalize text-slate-500">{item.item_type}</td>
                            <td className="py-2 px-3 text-center">{item.quantity}</td>
                            <td className="py-2 px-3 text-right">{formatINR(item.unit_price)}</td>
                            <td className="py-2 px-3 text-right font-semibold">{formatINR(item.total_price)}</td>
                          </tr>
                        ))
                      ) : (
                        <tr><td colSpan={5} className="py-3 text-center text-slate-400">No line items</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Financial Summary */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex justify-between text-slate-600">
                  <span>Labour Charges</span>
                  <span>{formatINR(selectedInvoice.labor_total)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Replacement Parts</span>
                  <span>{formatINR(selectedInvoice.parts_total)}</span>
                </div>
                <div className="flex justify-between text-slate-800 font-semibold pt-1 border-t border-slate-200">
                  <span>Subtotal (Taxable)</span>
                  <span>{formatINR(selectedInvoice.subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>GST ({selectedInvoice.tax_rate}%)</span>
                  <span>{formatINR(selectedInvoice.tax_amount)}</span>
                </div>
                <div className="flex justify-between text-slate-900 font-black text-sm pt-2 border-t border-slate-200">
                  <span>Grand Total</span>
                  <span className="text-purple-700">{formatINR(selectedInvoice.total_amount)}</span>
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
              <button
                onClick={() => handleDownloadPdf(selectedInvoice)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 hover:bg-white text-slate-700 font-semibold text-xs transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Official PDF</span>
              </button>
              <button
                onClick={() => setSelectedInvoice(null)}
                className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-200 font-semibold text-xs transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 4. CANCEL INVOICE MODAL                                  */}
      {/* ======================================================== */}
      {cancelModalInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-200 shrink-0">
                <Ban className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Cancel Invoice #{cancelModalInvoice.invoice_number}</h3>
                <span className="text-xs text-slate-500">Requires mandatory reason for financial audit trail.</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Audit Reason for Cancellation <span className="text-rose-500">*</span>
              </label>
              <textarea
                required
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="E.g. Billing correction requested by supervisor, job re-estimated..."
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={cancelLoading}
                onClick={() => setCancelModalInvoice(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition"
              >
                Dismiss
              </button>
              <button
                type="button"
                disabled={cancelLoading || !cancelReason.trim()}
                onClick={handleCancelInvoice}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition"
              >
                {cancelLoading ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 5. RECORD OFFLINE SETTLEMENT MODAL                      */}
      {/* ======================================================== */}
      {offlinePayInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200 shrink-0">
                <Banknote className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Record Offline Settlement</h3>
                <span className="text-xs text-slate-500">Invoice #{offlinePayInvoice.invoice_number} ({formatINR(offlinePayInvoice.total_amount)})</span>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Settlement Method</label>
                <select
                  value={offlineMethod}
                  onChange={(e) => setOfflineMethod(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="cash">Cash at Billing Counter</option>
                  <option value="card">Workshop POS Card Swipe</option>
                  <option value="upi">Direct Workshop UPI QR Transfer</option>
                  <option value="netbanking">Direct Bank IMPS/NEFT</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Receipt / Bank Reference <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={offlineNotes}
                  onChange={(e) => setOfflineNotes(e.target.value)}
                  placeholder="E.g. Cash Receipt #CR-882, POS Slip #TX9912"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={offlineLoading}
                onClick={() => setOfflinePayInvoice(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={offlineLoading || !offlineNotes.trim()}
                onClick={handleRecordOfflinePayment}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition"
              >
                {offlineLoading ? 'Settling...' : `Settle ${formatINR(offlinePayInvoice.total_amount)}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
