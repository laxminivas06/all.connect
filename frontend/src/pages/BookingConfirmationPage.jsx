import React from 'react';
import { useLocation, Link } from 'react-router-dom';
import { CheckCircle2, Calendar, Building2, Clock, Printer } from 'lucide-react';

export const BookingConfirmationPage = () => {
  const location = useLocation();
  const { payment, booking_context: ctx } = location.state || {};

  return (
    <div className="p-4 sm:p-6 max-w-xl mx-auto">
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-emerald-200 shadow-lg text-center space-y-5">
        <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-9 h-9" />
        </div>

        <div>
          <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-black uppercase tracking-wider border border-emerald-200">
            Booking Confirmed
          </span>
          <h1 className="text-xl font-black text-slate-900 mt-2">
            {ctx?.type === 'Health Package' ? 'Health Package Confirmed' : 'OPD Appointment Confirmed'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Your slot and online payment are confirmed.
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-left space-y-2.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500">Booking / Payment Ref</span>
            <span className="font-mono font-bold text-blue-700">
              {payment?.reference_id || payment?.id || 'CONFIRMED'}
            </span>
          </div>
          {ctx?.title && (
            <div className="flex justify-between">
              <span className="text-slate-500">Booking Details</span>
              <span className="font-bold text-slate-900 text-right">{ctx.title}</span>
            </div>
          )}
          {ctx?.facility_name && (
            <div className="flex justify-between">
              <span className="text-slate-500 flex items-center gap-1"><Building2 className="w-3.5 h-3.5" /> Facility</span>
              <span className="font-bold text-slate-900 text-right">{ctx.facility_name}</span>
            </div>
          )}
          {ctx?.date && (
            <div className="flex justify-between">
              <span className="text-slate-500 flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> Date</span>
              <span className="font-bold text-slate-900">{ctx.date}</span>
            </div>
          )}
          {ctx?.time && (
            <div className="flex justify-between">
              <span className="text-slate-500 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Time Slot</span>
              <span className="font-bold text-slate-900">{ctx.time}</span>
            </div>
          )}
          {payment?.amount != null && (
            <div className="flex justify-between pt-2 border-t border-slate-200">
              <span className="font-bold text-slate-700">Amount Paid Online</span>
              <span className="font-black text-emerald-700">₹{Number(payment.amount).toLocaleString()}</span>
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
            <span>Print Confirmation</span>
          </button>
          <Link
            to="/my-appointments"
            className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs"
          >
            My Appointments
          </Link>
          <Link
            to="/dashboard/patient"
            className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs"
          >
            Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
};

export default BookingConfirmationPage;
