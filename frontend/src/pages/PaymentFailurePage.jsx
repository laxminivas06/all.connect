import React from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { XCircle, RefreshCw, ArrowLeft } from 'lucide-react';

export const PaymentFailurePage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { reason, retry_state: retryState } = location.state || {};

  return (
    <div className="min-h-screen bg-slate-50 py-10 px-4 flex items-center justify-center">
      <div className="max-w-md w-full bg-white rounded-3xl p-6 sm:p-8 border border-rose-200 shadow-xl space-y-5 text-center">
        <div className="w-16 h-16 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
          <XCircle className="w-9 h-9" />
        </div>

        <div>
          <span className="px-3 py-1 rounded-full bg-rose-50 text-rose-700 text-[10px] font-black uppercase tracking-wider border border-rose-200">
            Payment Failed / Cancelled
          </span>
          <h1 className="text-xl font-black text-slate-900 mt-2">Payment Not Completed</h1>
          <p className="text-xs text-slate-600 mt-1">
            {reason || 'Your online payment was declined or cancelled. No duplicate charge has been made.'}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => (retryState ? navigate('/payment', { state: retryState }) : navigate(-1))}
            className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Retry Payment</span>
          </button>
          <Link
            to="/dashboard/patient"
            className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Patient Dashboard</span>
          </Link>
        </div>
      </div>
    </div>
  );
};

export default PaymentFailurePage;
