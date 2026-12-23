import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import {
  Tag,
  Calendar,
  Building2,
  MapPin,
  CheckCircle2,
  ChevronLeft,
  AlertCircle,
  Sparkles,
  Clock
} from 'lucide-react';
import { AppointmentBookingModal } from '../components/AppointmentBookingModal';

const DEFAULT_PACKAGE_BANNER =
  'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=1200&q=80';

export const PackageDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [pkg, setPkg] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [bookingModalOpen, setBookingModalOpen] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError(null);
    api.getPublishedOffers()
      .then((list) => {
        const found = (list || []).find((item) => String(item.id) === String(id));
        if (!found) {
          setError('Healthcare package not found or no longer active.');
        } else {
          setPkg(found);
        }
      })
      .catch((err) => setError(err.message || 'Unable to load package details.'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="p-8 text-center">
        <p className="text-xs text-slate-500 font-semibold animate-pulse">Loading package details...</p>
      </div>
    );
  }

  if (error || !pkg) {
    return (
      <div className="p-6 max-w-md mx-auto text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-base font-black text-slate-900">Package Unavailable</h2>
        <p className="text-xs text-slate-500">{error || 'This healthcare package is no longer available.'}</p>
        <Link to="/offers" className="inline-block px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold">
          Browse All Packages
        </Link>
      </div>
    );
  }

  const bannerUrl = pkg.banner_image || pkg.image_url || DEFAULT_PACKAGE_BANNER;
  const price = pkg.offer_price || pkg.discounted_price || pkg.price;
  const originalPrice = pkg.original_price || pkg.mrp;
  const validUntil = pkg.end_date || pkg.valid_to || pkg.valid_until;

  return (
    <div className="p-4 sm:p-5 max-w-2xl mx-auto space-y-5">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-blue-600 transition"
      >
        <ChevronLeft className="w-4 h-4" />
        <span>Back</span>
      </button>

      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="relative h-48 sm:h-56 bg-slate-100">
          <img src={bannerUrl} alt={pkg.title} className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900/75 via-slate-900/20 to-transparent" />
          <div className="absolute bottom-4 left-4 right-4 text-white space-y-1">
            <span className="px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-extrabold uppercase tracking-wider inline-block">
              {pkg.category || 'Health Package'}
            </span>
            <h1 className="text-lg sm:text-xl font-black leading-tight">{pkg.title}</h1>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* Price & Validity */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Package Price</span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl font-black text-slate-900">
                  {price ? `₹${Number(price).toLocaleString()}` : pkg.discount_text || 'Special Offer'}
                </span>
                {originalPrice && (
                  <span className="text-xs text-slate-400 line-through">
                    ₹{Number(originalPrice).toLocaleString()}
                  </span>
                )}
              </div>
            </div>

            {validUntil && (
              <div className="text-right">
                <span className="text-[10px] uppercase font-bold text-slate-400 block">Valid Until</span>
                <span className="text-xs font-bold text-emerald-700 flex items-center gap-1 justify-end">
                  <Calendar className="w-3.5 h-3.5" />
                  {validUntil}
                </span>
              </div>
            )}
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <h2 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              <span>Package Overview</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {pkg.description || 'Comprehensive preventive screening and outpatient consultation package.'}
            </p>
          </div>

          {/* Highlights */}
          {Array.isArray(pkg.highlights) && pkg.highlights.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider">Included Benefits</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {pkg.highlights.map((hl, idx) => (
                  <div key={idx} className="flex items-center gap-2 text-xs text-slate-700 bg-emerald-50/60 border border-emerald-100 px-3 py-2 rounded-xl">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{hl}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Offering Facility */}
          <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-100 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[10px] uppercase font-bold text-blue-700 block">Offered By</span>
              <p className="text-xs font-extrabold text-slate-900 truncate flex items-center gap-1.5 mt-0.5">
                <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>{pkg.organization_name || 'Verified Healthcare Facility'}</span>
              </p>
              {pkg.area && (
                <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span>{pkg.area}</span>
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigate(`/book-package/${pkg.id}`)}
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm transition shrink-0"
              >
                Book This Package
              </button>
            </div>
          </div>
        </div>
      </div>

      <AppointmentBookingModal
        isOpen={bookingModalOpen}
        onClose={() => setBookingModalOpen(false)}
        initialOrganizationId={pkg.organization_id}
      />
    </div>
  );
};

export default PackageDetailPage;
