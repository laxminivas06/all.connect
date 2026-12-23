import React from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { CheckCircle2, Printer, ArrowRight } from 'lucide-react';

export const PaymentSuccessPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { payment, booking_context: bookingContext, receipt } = location.state || {};

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4 flex items-center justify-center">
      <div className="max-w-md w-full bg-white rounded-3xl p-6 sm:p-8 border border-emerald-200 shadow-xl space-y-5 text-center">
        <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-9 h-9" />
        </div>

        <div>
          <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-black uppercase tracking-wider border border-emerald-200">
            Payment Successful
          </span>
          <h1 className="text-xl font-black text-slate-900 mt-2">Payment Verified</h1>
          <p className="text-xs text-slate-500 mt-1">
            {payment?.receipt_sent
              ? 'An email receipt has been sent to your registered email.'
              : 'Your payment reference has been recorded and your booking is confirmed.'}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-left space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500">Payment / Reference ID</span>
            <span className="font-mono font-bold text-slate-900">
              {payment?.razorpay_payment_id || payment?.id || 'PAY-CONFIRMED'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Amount Paid</span>
            <span className="font-black text-emerald-700">
              ₹{Number(payment?.amount || bookingContext?.final_amount || 0).toLocaleString()}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Description</span>
            <span className="font-bold text-slate-800 text-right">
              {payment?.description || bookingContext?.title || 'All.Connect Healthcare'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Method</span>
            <span className="font-bold text-slate-700">{payment?.payment_method || 'Online (Razorpay)'}</span>
          </div>
          {receipt?.receipt_number && (
            <div className="flex justify-between">
              <span className="text-slate-500">Receipt No.</span>
              <span className="font-mono font-bold text-blue-700">{receipt.receipt_number}</span>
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
            <span>Download Receipt</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/booking-confirmation', { state: { payment, booking_context: bookingContext, receipt } })}
            className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <span>View Confirmation</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <Link to="/dashboard/patient" className="block text-xs font-bold text-slate-500 hover:text-blue-600">
          Return to Patient Dashboard
        </Link>
      </div>
    </div>
  );
};

export default PaymentSuccessPage;
