import React, { useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  CreditCard,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  Loader2,
  Printer,
  RefreshCw
} from 'lucide-react';

export const PaymentCheckoutPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth() || {};

  const params = new URLSearchParams(location.search);
  const state = location.state || {};

  const purpose = state.purpose || params.get('purpose') || 'package_registration';
  const referenceId = state.reference_id || params.get('ref') || '';
  const organizationId = state.organization_id || params.get('org') || '';
  const packageId = state.package_id || params.get('pkg') || '';
  const invoiceId = state.invoice_id || params.get('inv') || '';
  const amount = Number(state.amount || params.get('amount') || 2999);
  const description = state.description || params.get('desc') || 'All.Connect Package Registration';
  const planId = state.plan_id || params.get('plan') || 'starter';
  const payerEmail = state.email || params.get('email') || user?.email || '';
  const payerUserId = state.user_id || params.get('uid') || user?.id || '';
  const bookingContext = state.booking_context || null;

  const [selectedMethod, setSelectedMethod] = useState(state.selected_method || 'Online UPI');
  const [processing, setProcessing] = useState(false);
  const [simOrder, setSimOrder] = useState(null);
  const [error, setError] = useState('');
  const [confirmedPayment, setConfirmedPayment] = useState(null);
  const [receiptData, setReceiptData] = useState(null);

  const launchRazorpayCheckout = async () => {
    setProcessing(true);
    setError('');
    try {
      const orderRes = await api.createPaymentOrder({
        purpose,
        reference_id: referenceId,
        organization_id: organizationId || undefined,
        package_id: packageId || undefined,
        invoice_id: invoiceId || undefined,
        amount,
        description,
        currency: 'INR',
        payer_email: payerEmail,
        payment_method: 'online',
        metadata: {
          plan_id: planId,
          user_id: payerUserId,
          email: payerEmail,
          selected_method: selectedMethod,
          organization_id: organizationId || undefined,
          package_id: packageId || undefined
        }
      });

      if (orderRes.gateway_mode === 'simulation') {
        setSimOrder(orderRes);
        setProcessing(false);
        return;
      }

      if (typeof window.Razorpay !== 'function') {
        throw new Error('Razorpay Checkout SDK failed to load. Please refresh and try again.');
      }

      const options = {
        key: orderRes.razorpay_key_id,
        amount: orderRes.amount_paise,
        currency: orderRes.currency || 'INR',
        name: 'All.Connect Healthcare',
        description,
        order_id: orderRes.razorpay_order_id,
        prefill: {
          name: user?.full_name || user?.name || '',
          email: payerEmail || ''
        },
        theme: { color: '#2563eb' },
        handler: async (response) => {
          try {
            const verifyRes = await api.verifyPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature
            });
            let rcp = null;
            if (user) {
              try {
                rcp = await api.getPaymentReceipt(verifyRes.payment.id);
              } catch {}
            }
            navigate('/payment/success', {
              state: {
                payment: verifyRes.payment,
                booking_context: bookingContext,
                receipt: rcp
              }
            });
          } catch (err) {
            setError(err.message || 'Payment signature verification failed. You can retry safely.');
          } finally {
            setProcessing(false);
          }
        },
        modal: {
          ondismiss: async () => {
            try {
              await api.markPaymentFailed(orderRes.payment.id, { status: 'Cancelled', reason: 'Checkout cancelled by user' });
            } catch {}
            navigate('/payment/failure', {
              state: {
                reason: 'Checkout was cancelled by user. No duplicate charge was made.',
                retry_state: location.state
              }
            });
            setProcessing(false);
          }
        }
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', async (resp) => {
        const failReason = resp?.error?.description || 'Payment failed at Razorpay gateway';
        try {
          await api.markPaymentFailed(orderRes.payment.id, {
            status: 'Failed',
            reason: failReason
          });
        } catch {}
        navigate('/payment/failure', {
          state: {
            reason: failReason,
            retry_state: location.state
          }
        });
        setProcessing(false);
      });
      rzp.open();
    } catch (err) {
      setError(err.message || 'Unable to initiate Razorpay checkout.');
      setProcessing(false);
    }
  };

  const handleSimulatedOutcome = async (outcome) => {
    if (!simOrder?.payment?.id) return;
    setProcessing(true);
    setError('');
    try {
      const res = await api.simulatePayment({
        payment_id: simOrder.payment.id,
        outcome,
        selected_method: selectedMethod,
        reason: outcome === 'failure' ? `Simulated ${selectedMethod} decline at Razorpay Test Checkout` : undefined
      });
      if (outcome === 'success') {
        let rcp = null;
        if (user) {
          try {
            rcp = await api.getPaymentReceipt(res.payment.id);
          } catch {}
        }
        navigate('/payment/success', {
          state: {
            payment: res.payment,
            booking_context: bookingContext,
            receipt: rcp
          }
        });
      } else {
        navigate('/payment/failure', {
          state: {
            reason: res.payment?.failure_reason || 'Simulated payment failure at Razorpay Test Checkout.',
            retry_state: location.state
          }
        });
      }
    } catch (err) {
      setError(err.message || 'Payment simulation failed.');
    } finally {
      setProcessing(false);
    }
  };

  if (confirmedPayment) {
    return (
      <div className="min-h-screen bg-slate-50 py-10 px-4 flex items-center justify-center">
        <div className="max-w-md w-full bg-white rounded-3xl p-6 sm:p-8 border border-emerald-200 shadow-xl space-y-5 text-center">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <div>
            <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-black uppercase tracking-wider border border-emerald-200">
              Payment Verified
            </span>
            <h1 className="text-xl font-black text-slate-900 mt-2">Online Payment Successful</h1>
            <p className="text-xs text-slate-500 mt-1">
              {confirmedPayment.receipt_sent
                ? 'A payment confirmation receipt has been emailed to you.'
                : 'Your package / payment is now active.'}
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-left space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Transaction ID</span>
              <span className="font-mono font-bold text-slate-900">{confirmedPayment.razorpay_payment_id || confirmedPayment.id}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Amount Paid</span>
              <span className="font-black text-emerald-700">₹{Number(confirmedPayment.amount).toLocaleString()}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Description</span>
              <span className="font-bold text-slate-800 text-right">{confirmedPayment.description}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Method</span>
              <span className="font-bold text-slate-700">Online (Razorpay)</span>
            </div>
            {receiptData && (
              <div className="flex justify-between">
                <span className="text-slate-500">Receipt No.</span>
                <span className="font-mono font-bold text-blue-700">{receiptData.receipt_number}</span>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              <span>Download / Print Receipt</span>
            </button>
            <Link
              to={user ? (user.role === 'patient' ? '/payments' : '/login') : '/login'}
              className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center"
            >
              {user ? 'Continue to Dashboard' : 'Proceed to Sign In'}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4 flex items-center justify-center">
      <div className="max-w-md w-full bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-xl space-y-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="text-xs font-bold text-slate-500 hover:text-slate-800 flex items-center gap-1"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-extrabold uppercase">
            Online Payment Only
          </span>
        </div>

        <div className="space-y-1">
          <h1 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-blue-600" />
            <span>Razorpay Secure Checkout</span>
          </h1>
          <p className="text-xs text-slate-500">
            Pay via UPI, Credit/Debit Cards, NetBanking, or supported online wallets.
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500">Payment For</span>
            <span className="font-bold text-slate-900 text-right">{description}</span>
          </div>
          {referenceId && (
            <div className="flex justify-between">
              <span className="text-slate-500">Reference ID</span>
              <span className="font-mono font-bold text-blue-700">{referenceId}</span>
            </div>
          )}
          <div className="flex justify-between pt-2 border-t border-slate-200">
            <span className="font-bold text-slate-700">Total Payable</span>
            <span className="text-lg font-black text-slate-900">₹{amount.toLocaleString()}</span>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Payment Method Selector */}
        <div className="space-y-2">
          <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block">
            Select Online Payment Method
          </span>
          <div className="grid grid-cols-2 gap-2">
            {['Online UPI', 'Credit Card', 'Debit Card', 'NetBanking / Other'].map((m) => (
              <button
                key={m}
                type="button"
                disabled={Boolean(simOrder)}
                onClick={() => setSelectedMethod(m)}
                className={`p-2.5 rounded-xl text-xs font-bold border transition text-center ${
                  selectedMethod === m
                    ? 'bg-blue-50 text-blue-700 border-blue-300'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {simOrder ? (
          <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-indigo-700">
                Razorpay Test Mode (Simulation)
              </span>
              <span className="font-mono text-[10px] font-bold text-slate-600">
                {simOrder.razorpay_order_id}
              </span>
            </div>
            <p className="text-xs text-slate-600">
              Method: <strong>{selectedMethod}</strong>. No real card or UPI details are collected or stored.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={processing}
                onClick={() => handleSimulatedOutcome('success')}
                className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-sm transition"
              >
                {processing ? 'Processing...' : 'Simulate Payment Success'}
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={() => handleSimulatedOutcome('failure')}
                className="py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs shadow-sm transition"
              >
                Simulate Payment Failure
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={processing}
            onClick={launchRazorpayCheckout}
            className="w-full py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white font-extrabold text-xs shadow-md transition flex items-center justify-center gap-2"
          >
            {processing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Opening Razorpay Checkout...</span>
              </>
            ) : error ? (
              <>
                <RefreshCw className="w-4 h-4" />
                <span>Retry Online Payment (₹{amount.toLocaleString()})</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" />
                <span>Pay ₹{amount.toLocaleString()} Online</span>
              </>
            )}
          </button>
        )}

        <p className="text-[11px] text-center text-slate-400">
          Secured by Razorpay • Cash &amp; manual payments are not supported.
        </p>
      </div>
    </div>
  );
};

export default PaymentCheckoutPage;
