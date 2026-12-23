import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import {
  CreditCard,
  CheckCircle2,
  Clock,
  AlertCircle,
  Printer,
  RefreshCw,
  Receipt
} from 'lucide-react';

export const PatientPaymentsPage = () => {
  const navigate = useNavigate();
  const [payments, setPayments] = useState([]);
  const [pendingInvoices, setPendingInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [receiptModal, setReceiptModal] = useState(null);

  const loadPayments = () => {
    setLoading(true);
    api.getMyPayments()
      .then((res) => {
        setPayments(res.payments || []);
        setPendingInvoices(res.pending_invoices || []);
      })
      .catch((err) => setError(err.message || 'Unable to load payment records.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadPayments();
  }, []);

  const handlePayInvoice = (inv) => {
    navigate('/payment', {
      state: {
        purpose: inv.purpose || 'appointment',
        reference_id: inv.reference_id,
        invoice_id: inv.invoice_id || inv.reference_id,
        organization_id: inv.organization_id,
        amount: inv.amount,
        description: inv.description
      }
    });
  };

  const handleRetryReceipt = async (paymentId) => {
    try {
      const res = await api.retryPaymentReceipt(paymentId);
      alert(res.message || 'Receipt retry processed');
      loadPayments();
    } catch (err) {
      alert(err.message || 'Unable to retry receipt email');
    }
  };

  const handleViewReceipt = async (paymentId) => {
    try {
      const rcp = await api.getPaymentReceipt(paymentId);
      setReceiptModal(rcp);
    } catch (err) {
      alert(err.message || 'Unable to load receipt');
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center">
        <p className="text-xs text-slate-500 font-semibold animate-pulse">Loading your payments &amp; invoices...</p>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-5 max-w-2xl mx-auto space-y-5">
      {error && (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Pending Consultation Fees & Charges */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-600" />
            <span>Pending Consultation Fees &amp; Invoices</span>
          </h2>
          <span className="text-[11px] font-bold text-slate-500">{pendingInvoices.length} Due</span>
        </div>

        {pendingInvoices.length === 0 ? (
          <p className="text-xs text-slate-500 py-3">No unpaid consultation fees or pending healthcare invoices.</p>
        ) : (
          <div className="space-y-2.5">
            {pendingInvoices.map((inv) => (
              <div key={inv.reference_id} className="p-3.5 rounded-2xl bg-amber-50/50 border border-amber-200/80 flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-extrabold text-slate-900 truncate">{inv.description}</p>
                  <p className="text-[11px] text-slate-500 font-mono">{inv.reference_id} • {inv.date}</p>
                </div>
                <div className="text-right shrink-0 space-y-1">
                  <span className="font-black text-sm text-slate-900 block">₹{Number(inv.amount).toLocaleString()}</span>
                  <button
                    type="button"
                    onClick={() => handlePayInvoice(inv)}
                    className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] shadow-xs"
                  >
                    Pay Online
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Payment History */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-2xs space-y-3">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-blue-600" />
            <span>Payment History ({payments.length})</span>
          </h2>
          <button
            type="button"
            onClick={loadPayments}
            className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>

        {payments.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            No online payments recorded yet.
          </div>
        ) : (
          <div className="space-y-3">
            {payments.map((p) => (
              <div key={p.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-extrabold text-slate-900 truncate">{p.description}</p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      Txn: {p.razorpay_payment_id || p.transaction_id || p.id}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {p.paid_at || p.created_at}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-black text-sm text-slate-900 block">₹{Number(p.amount).toLocaleString()}</span>
                    <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      p.status === 'Successful'
                        ? 'bg-emerald-100 text-emerald-800'
                        : p.status === 'Failed'
                        ? 'bg-rose-100 text-rose-800'
                        : p.status === 'Refunded'
                        ? 'bg-purple-100 text-purple-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}>
                      {p.status}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200/70">
                  {p.status === 'Successful' ? (
                    <>
                      {!p.receipt_sent && (
                        <button
                          type="button"
                          onClick={() => handleRetryReceipt(p.id)}
                          className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-800 font-bold text-[11px]"
                        >
                          Email Receipt
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleViewReceipt(p.id)}
                        className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-blue-50 text-blue-700 font-bold text-[11px] flex items-center gap-1"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span>Download Receipt</span>
                      </button>
                    </>
                  ) : (p.status === 'Failed' || p.status === 'Cancelled' || p.status === 'Pending') && (
                    <button
                      type="button"
                      onClick={() => handlePayInvoice({
                        purpose: p.purpose,
                        reference_id: p.reference_id,
                        invoice_id: p.invoice_id,
                        organization_id: p.organization_id,
                        amount: p.amount,
                        description: p.description
                      })}
                      className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px]"
                    >
                      Retry Payment
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Receipt Modal */}
      {receiptModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 border border-slate-200 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-black text-sm text-slate-900">{receiptModal.company_name}</h3>
                <p className="text-[11px] text-slate-500">Official Payment Receipt • {receiptModal.receipt_number}</p>
              </div>
              <CheckCircle2 className="w-6 h-6 text-emerald-600" />
            </div>

            <div className="space-y-2 bg-slate-50 p-4 rounded-2xl border border-slate-200/80">
              <div className="flex justify-between"><span className="text-slate-500">Transaction ID</span><span className="font-mono font-bold text-slate-900">{receiptModal.transaction_id}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Amount</span><span className="font-black text-emerald-700">₹{Number(receiptModal.amount).toLocaleString()}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Date</span><span className="font-bold text-slate-800">{receiptModal.payment_date}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Description</span><span className="font-bold text-slate-800 text-right">{receiptModal.description}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Method</span><span className="font-bold text-slate-800">{receiptModal.payment_method}</span></div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white font-bold flex items-center justify-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Print / Save PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setReceiptModal(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PatientPaymentsPage;
