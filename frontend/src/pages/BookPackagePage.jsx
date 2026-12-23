import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  ChevronLeft,
  Building2,
  Calendar,
  Clock,
  Tag,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  ArrowRight
} from 'lucide-react';

const PACKAGE_SLOTS = [
  '07:30 AM', '08:00 AM', '08:30 AM', '09:00 AM',
  '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM',
  '02:00 PM', '03:00 PM', '04:00 PM', '05:00 PM'
];

export const BookPackagePage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth() || {};

  const [pkg, setPkg] = useState(null);
  const [facilities, setFacilities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  const [selectedSlot, setSelectedSlot] = useState('09:00 AM');
  const [paymentMethod, setPaymentMethod] = useState('Online UPI');

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.getPublishedOffers(),
      api.getHospitals().catch(() => []),
      api.getClinics().catch(() => [])
    ])
      .then(([offersList, hospList, clinicList]) => {
        const found = (offersList || []).find((o) => String(o.id) === String(id));
        if (!found) {
          setError('Healthcare package not found or no longer active.');
        } else {
          setPkg(found);
          setSelectedOrgId(found.organization_id || '');
        }
        const combined = [...(Array.isArray(hospList) ? hospList : []), ...(Array.isArray(clinicList) ? clinicList : [])];
        setFacilities(combined);
      })
      .catch((err) => setError(err.message || 'Unable to load package booking details.'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="p-8 text-center">
        <p className="text-xs text-slate-500 font-semibold animate-pulse">Loading package booking page...</p>
      </div>
    );
  }

  if (error || !pkg) {
    return (
      <div className="p-6 max-w-md mx-auto text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-base font-black text-slate-900">Package Booking Unavailable</h2>
        <p className="text-xs text-slate-500">{error || 'Package not found.'}</p>
        <button
          type="button"
          onClick={() => navigate('/offers')}
          className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold"
        >
          Explore Health Packages
        </button>
      </div>
    );
  }

  const originalPrice = Number(pkg.original_price || pkg.mrp || pkg.discounted_price || pkg.offer_price || pkg.price || 999);
  const finalPayable = Number(pkg.discounted_price || pkg.offer_price || pkg.price || originalPrice);
  const discountAmount = Math.max(0, originalPrice - finalPayable);
  const additionalCharges = 0;

  const selectedFacility = facilities.find((f) => f.id === selectedOrgId);
  const facilityName = selectedFacility?.name || pkg.organization_name || 'Diagnostic & Hospital Centre';

  const handleProceedToPayment = (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/login', { state: { from: { pathname: `/book-package/${pkg.id}` } } });
      return;
    }
    if (!selectedDate || !selectedSlot) {
      setError('Please select an appointment date and time slot.');
      return;
    }

    const bookingRef = `${pkg.id}-${selectedDate}-${selectedSlot.replace(/\s+/g, '')}`;
    navigate('/payment', {
      state: {
        purpose: 'health_package',
        reference_id: bookingRef,
        package_id: pkg.id,
        organization_id: selectedOrgId || pkg.organization_id,
        amount: finalPayable + additionalCharges,
        description: `${pkg.title} • ${facilityName}`,
        selected_method: paymentMethod,
        booking_context: {
          type: 'Health Package',
          title: pkg.title,
          facility_name: facilityName,
          date: selectedDate,
          time: selectedSlot,
          original_price: originalPrice,
          discount: discountAmount,
          additional_charges: additionalCharges,
          final_amount: finalPayable + additionalCharges
        }
      }
    });
  };

  return (
    <div className="p-4 sm:p-5 max-w-2xl mx-auto space-y-5">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-blue-600 transition"
      >
        <ChevronLeft className="w-4 h-4" />
        <span>Back to Package Details</span>
      </button>

      {/* Selected Package Summary */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-extrabold uppercase">
              Health Package Booking
            </span>
            <h1 className="text-lg font-black text-slate-900 mt-1.5">{pkg.title}</h1>
            <p className="text-xs text-slate-500 mt-0.5">{pkg.description}</p>
          </div>
          <Tag className="w-5 h-5 text-blue-600 shrink-0" />
        </div>
      </div>

      <form onSubmit={handleProceedToPayment} className="space-y-5">
        {/* Step 3: Booking Details */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm space-y-4">
          <h2 className="text-sm font-black text-slate-900">1. Select Hospital / Diagnostic Centre &amp; Slot</h2>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-blue-600" />
              <span>Hospital / Diagnostic Centre</span>
            </label>
            <select
              value={selectedOrgId}
              onChange={(e) => setSelectedOrgId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900 bg-white"
            >
              {pkg.organization_id && !facilities.some((f) => f.id === pkg.organization_id) && (
                <option value={pkg.organization_id}>{pkg.organization_name}</option>
              )}
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.area || 'Hyderabad'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-blue-600" />
              <span>Preferred Date</span>
            </label>
            <input
              type="date"
              required
              min={new Date().toISOString().split('T')[0]}
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900 bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-teal-600" />
              <span>Available Time Slots</span>
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {PACKAGE_SLOTS.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setSelectedSlot(slot)}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border transition ${
                    selectedSlot === slot
                      ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                      : 'bg-emerald-50/70 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  {slot}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Step 4: Price Confirmation */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm space-y-3 text-xs">
          <h2 className="text-sm font-black text-slate-900">2. Price Confirmation</h2>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
            <div className="flex justify-between text-slate-600">
              <span>Package Price</span>
              <span className="font-bold text-slate-900">₹{originalPrice.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Additional Charges</span>
              <span className="font-bold text-slate-900">₹{additionalCharges}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Applicable Discount</span>
                <span className="font-bold">- ₹{discountAmount.toLocaleString()}</span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-slate-200 text-sm">
              <span className="font-black text-slate-900">Final Payable Amount</span>
              <span className="font-black text-blue-700">₹{(finalPayable + additionalCharges).toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Step 5: Payment Method Selection */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm space-y-3 text-xs">
          <h2 className="text-sm font-black text-slate-900">3. Select Online Payment Method</h2>
          <div className="grid grid-cols-2 gap-2.5">
            {['Online UPI', 'Credit Card', 'Debit Card', 'NetBanking / Other'].map((method) => (
              <button
                key={method}
                type="button"
                onClick={() => setPaymentMethod(method)}
                className={`p-3 rounded-xl border text-left font-bold transition flex items-center justify-between ${
                  paymentMethod === method
                    ? 'bg-blue-50 border-blue-500 text-blue-800'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{method}</span>
                {paymentMethod === method && <CheckCircle2 className="w-4 h-4 text-blue-600" />}
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit"
          className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md transition flex items-center justify-center gap-2"
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Proceed to Online Payment (₹{(finalPayable + additionalCharges).toLocaleString()})</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};

export default BookPackagePage;
