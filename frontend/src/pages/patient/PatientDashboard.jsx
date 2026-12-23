import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import {
  Calendar,
  QrCode,
  ShieldCheck,
  Plus,
  Search,
  Clock,
  ChevronRight,
  ChevronLeft,
  Building2,
  Stethoscope,
  User,
  MapPin,
  Tag,
  Navigation,
  Settings,
  Sparkles
} from 'lucide-react';
import { AppointmentBookingModal } from '../../components/AppointmentBookingModal';
import { HealthIdCardModal } from '../../components/HealthIdCardModal';

export const PatientDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [nearbyHospitals, setNearbyHospitals] = useState([]);
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState('');
  const [recentPackages, setRecentPackages] = useState([]);
  const [adSlideIndex, setAdSlideIndex] = useState(0);
  const [touchStartX, setTouchStartX] = useState(null);

  // Modals
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [cardModalOpen, setCardModalOpen] = useState(false);

  const fetchDashboardData = () => {
    setLoading(true);
    Promise.all([
      api.getMyPatientData(),
      api.getPublishedOffers().catch(() => [])
    ])
      .then(([res, offersList]) => {
        setData(res);
        const nowMs = Date.now();
        const cutoffMs = 48 * 60 * 60 * 1000;
        const seenIds = new Set();
        const fresh = (Array.isArray(offersList) ? offersList : [])
          .filter((pkg) => {
            if (!pkg || !pkg.id || seenIds.has(pkg.id)) return false;
            if (pkg.workflow_status && pkg.workflow_status !== 'published') return false;
            if (pkg.is_active === false) return false;
            const dateStr = pkg.published_at || pkg.created_at || pkg.updated_at;
            if (!dateStr) return false;
            const ts = Date.parse(dateStr);
            if (Number.isNaN(ts)) return false;
            const ageMs = nowMs - ts;
            if (ageMs < 0 || ageMs > cutoffMs) return false;
            seenIds.add(pkg.id);
            return true;
          })
          .sort((a, b) => {
            const ta = Date.parse(a.published_at || a.created_at || a.updated_at) || 0;
            const tb = Date.parse(b.published_at || b.created_at || b.updated_at) || 0;
            return tb - ta;
          });
        setRecentPackages(fresh);
        setAdSlideIndex(0);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  // Auto-slide every 4.5s when multiple recent packages exist
  useEffect(() => {
    if (recentPackages.length <= 1) return;
    const timer = setInterval(() => {
      setAdSlideIndex((prev) => (prev + 1) % recentPackages.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [recentPackages.length]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    navigate(`/hospitals?search=${encodeURIComponent(searchQuery.trim())}`);
  };

  const handleFindNearby = () => {
    if (!navigator.geolocation) {
      setLocationNotice('Location services are not supported on this browser.');
      return;
    }
    setLocating(true);
    setLocationNotice('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await api.getHospitals({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude
          });
          setNearbyHospitals(Array.isArray(res) ? res.slice(0, 3) : []);
          setLocationNotice('Showing closest hospitals based on your current location.');
        } catch {
          setLocationNotice('Unable to load nearby hospitals right now.');
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setLocationNotice('Location permission denied. You can search manually by area or city.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  if (loading) {
    return (
      <div className="p-8 text-center space-y-3">
        <div className="w-10 h-10 border-3 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs text-slate-500 font-semibold animate-pulse">Loading All.Connect marketplace...</p>
      </div>
    );
  }

  const { patient, appointments = [], available_organizations = [] } = data || {};
  const upcomingAppointment = appointments.find(a => a.status !== 'Cancelled' && a.status !== 'Completed');
  const displayHospitals = nearbyHospitals.length > 0 ? nearbyHospitals : available_organizations.slice(0, 3);

  const healthConcerns = [
    { name: 'General Physician', icon: '🩺', query: 'General' },
    { name: 'Cardiology', icon: '❤️', query: 'Cardiology' },
    { name: 'Dental Care', icon: '🦷', query: 'Dental' },
    { name: 'Orthopedics', icon: '🦴', query: 'Orthopedics' },
    { name: 'Pediatrics', icon: '👶', query: 'Pediatrics' },
    { name: 'Dermatology', icon: '🧴', query: 'Dermatology' },
    { name: 'Ophthalmology', icon: '👁️', query: 'Ophthalmology' },
    { name: 'Neurology', icon: '🧠', query: 'Neurology' },
    { name: 'ENT Specialist', icon: '👂', query: 'ENT' }
  ];

  const quickActions = [
    {
      title: 'Book OPD',
      subtitle: 'Doctor slot',
      icon: Plus,
      color: 'bg-blue-50 text-blue-600 border-blue-200/80',
      action: () => setBookingModalOpen(true)
    },
    {
      title: 'Hospitals',
      subtitle: 'Multi-speciality',
      icon: Building2,
      color: 'bg-indigo-50 text-indigo-600 border-indigo-200/80',
      action: () => navigate('/hospitals')
    },
    {
      title: 'Clinics',
      subtitle: 'Independent',
      icon: Stethoscope,
      color: 'bg-teal-50 text-teal-600 border-teal-200/80',
      action: () => navigate('/clinics')
    },
    {
      title: 'Packages',
      subtitle: 'Health deals',
      icon: Tag,
      color: 'bg-emerald-50 text-emerald-600 border-emerald-200/80',
      action: () => navigate('/offers')
    },
    {
      title: 'My Doctors',
      subtitle: 'Care Team',
      icon: User,
      color: 'bg-violet-50 text-violet-600 border-violet-200/80',
      action: () => navigate('/my-doctors')
    },
    {
      title: 'Patient ID',
      subtitle: 'QR Pass',
      icon: QrCode,
      color: 'bg-amber-50 text-amber-700 border-amber-200/80',
      action: () => setCardModalOpen(true)
    }
  ];

  return (
    <div className="p-4 sm:p-5 space-y-5 max-w-2xl mx-auto">
      {/* 1. Touch-Friendly Search Bar */}
      <form onSubmit={handleSearchSubmit} className="relative">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search doctors, hospitals, clinics, or specializations..."
            className="w-full pl-10 pr-24 py-3 bg-white rounded-2xl border border-slate-200/90 text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 shadow-2xs transition"
          />
          <button
            type="submit"
            className="absolute right-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold rounded-xl shadow-xs transition active:scale-95"
          >
            Search
          </button>
        </div>
      </form>

      {/* 2. Quick Actions Grid */}
      <div>
        <div className="flex items-center justify-between mb-2.5 px-1">
          <h2 className="text-xs font-black text-slate-900 tracking-wider uppercase">
            Quick Services
          </h2>
          <span className="text-[10px] text-teal-600 font-bold">Instant Booking</span>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {quickActions.map((qa) => {
            const Icon = qa.icon;
            return (
              <button
                key={qa.title}
                onClick={qa.action}
                className="p-3 bg-white hover:bg-slate-50/80 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col items-center text-center transition-all duration-150 active:scale-95 group"
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center border mb-1.5 transition-transform group-hover:scale-105 ${qa.color}`}>
                  <Icon className="w-5 h-5 stroke-[2.2]" />
                </div>
                <span className="font-extrabold text-xs text-slate-800 tracking-tight">
                  {qa.title}
                </span>
                <span className="text-[10px] text-slate-400 font-medium leading-none mt-0.5">
                  {qa.subtitle}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2b. Recently Added Packages Advertisement Slider (Last 48 Hours Only) */}
      {recentPackages.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-black text-slate-900 tracking-wider uppercase flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              <span>Featured New Health Packages</span>
            </h2>
            {recentPackages.length > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAdSlideIndex((prev) => (prev - 1 + recentPackages.length) % recentPackages.length)}
                  className="w-6 h-6 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:text-blue-600 transition"
                  aria-label="Previous package"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setAdSlideIndex((prev) => (prev + 1) % recentPackages.length)}
                  className="w-6 h-6 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:text-blue-600 transition"
                  aria-label="Next package"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div
            className="relative overflow-hidden rounded-3xl shadow-md border border-slate-200/80 bg-white"
            onTouchStart={(e) => setTouchStartX(e.touches[0]?.clientX ?? null)}
            onTouchEnd={(e) => {
              if (touchStartX === null || recentPackages.length <= 1) return;
              const diff = (e.changedTouches[0]?.clientX ?? touchStartX) - touchStartX;
              if (diff > 40) {
                setAdSlideIndex((prev) => (prev - 1 + recentPackages.length) % recentPackages.length);
              } else if (diff < -40) {
                setAdSlideIndex((prev) => (prev + 1) % recentPackages.length);
              }
              setTouchStartX(null);
            }}
          >
            <div
              className="flex transition-transform duration-500 ease-out"
              style={{ transform: `translateX(-${adSlideIndex * 100}%)` }}
            >
              {recentPackages.map((pkg) => {
                const imgUrl = pkg.banner_image || pkg.image_url || 'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=1000&q=80';
                const priceVal = pkg.offer_price || pkg.discounted_price || pkg.price;
                return (
                  <div
                    key={pkg.id}
                    onClick={() => navigate(`/packages/${pkg.id}`)}
                    className="w-full flex-shrink-0 cursor-pointer group"
                  >
                    <div className="relative h-40 sm:h-44 overflow-hidden">
                      <img
                        src={imgUrl}
                        alt={pkg.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/35 to-transparent" />
                      <div className="absolute top-3 left-3 flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-white text-[9px] font-black uppercase tracking-wider shadow-xs">
                          New Offer
                        </span>
                        {pkg.category && (
                          <span className="px-2 py-0.5 rounded-full bg-white/20 backdrop-blur-xs text-white text-[9px] font-bold">
                            {pkg.category}
                          </span>
                        )}
                      </div>
                      <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-3 text-white">
                        <div className="min-w-0 space-y-0.5">
                          <h3 className="font-black text-sm sm:text-base truncate">{pkg.title}</h3>
                          <p className="text-[11px] text-slate-200 line-clamp-1">
                            {pkg.description || 'Recently launched preventive health package'}
                          </p>
                          {priceVal && (
                            <span className="inline-block font-mono text-xs font-black text-amber-300 pt-0.5">
                              ₹{Number(priceVal).toLocaleString()}
                            </span>
                          )}
                        </div>
                        <span className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold shrink-0 shadow-sm">
                          View Package
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {recentPackages.length > 1 && (
              <div className="flex items-center justify-center gap-1.5 py-2 bg-white">
                {recentPackages.map((pkg, idx) => (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => setAdSlideIndex(idx)}
                    aria-label={`Slide ${idx + 1}`}
                    className={`h-1.5 rounded-full transition-all ${
                      adSlideIndex === idx ? 'w-5 bg-blue-600' : 'w-1.5 bg-slate-300'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. Specialization Slider */}
      <div>
        <div className="flex items-center justify-between mb-2.5 px-1">
          <h2 className="text-xs font-black text-slate-900 tracking-wider uppercase">
            Search by Specialization
          </h2>
          <Link to="/hospitals" className="text-[10px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-0.5">
            <span>Explore all</span>
            <ChevronRight className="w-3 h-3" />
          </Link>
        </div>

        <div className="flex items-center gap-2.5 overflow-x-auto pb-2 scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0">
          {healthConcerns.map((hc) => (
            <button
              key={hc.name}
              onClick={() => navigate(`/specialties/${encodeURIComponent(hc.query)}`)}
              className="flex-shrink-0 flex items-center gap-2 px-3 py-2 bg-white rounded-2xl border border-slate-200/80 shadow-2xs hover:border-blue-300 hover:bg-blue-50/30 transition text-left active:scale-95"
            >
              <span className="text-lg">{hc.icon}</span>
              <div className="whitespace-nowrap">
                <p className="text-xs font-bold text-slate-800 leading-tight">{hc.name}</p>
                <p className="text-[10px] text-slate-400 leading-tight">View Doctors</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 4. Next Appointment Card */}
      <div>
        <div className="flex items-center justify-between mb-2.5 px-1">
          <h2 className="text-xs font-black text-slate-900 tracking-wider uppercase flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-blue-600" />
            <span>Next Appointment</span>
          </h2>
          <Link to="/my-appointments" className="text-[10px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-0.5">
            <span>View All ({appointments.length})</span>
            <ChevronRight className="w-3 h-3" />
          </Link>
        </div>

        {upcomingAppointment ? (
          <div className="bg-white rounded-2xl p-4 border border-blue-200/80 shadow-sm relative overflow-hidden">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 bg-blue-100 text-blue-800 font-extrabold text-[10px] rounded-lg">
                    TOKEN #{upcomingAppointment.token_number || upcomingAppointment.queue_number || '01'}
                  </span>
                  <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                    upcomingAppointment.status === 'Confirmed' ? 'bg-emerald-100 text-emerald-800' :
                    upcomingAppointment.status === 'Checked In' ? 'bg-blue-100 text-blue-800' :
                    'bg-amber-100 text-amber-800'
                  }`}>
                    {upcomingAppointment.status}
                  </span>
                </div>
                <h3 className="font-extrabold text-sm text-slate-900 pt-0.5">
                  {upcomingAppointment.doctor_name}
                </h3>
                <p className="text-xs text-blue-700 font-semibold">
                  {upcomingAppointment.specialization || upcomingAppointment.department} • {upcomingAppointment.organization_name}
                </p>
                <div className="flex items-center gap-3 text-[11px] text-slate-500 pt-1">
                  <span className="flex items-center gap-1 font-medium">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    {upcomingAppointment.appointment_date}
                  </span>
                  <span className="flex items-center gap-1 font-medium">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    {upcomingAppointment.appointment_time}
                  </span>
                </div>
              </div>

              <div className="flex flex-col items-end gap-2 shrink-0">
                <Link
                  to={`/my-appointments?category=upcoming`}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] rounded-xl shadow-xs transition active:scale-95 flex items-center gap-1"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Details</span>
                </Link>
                <Link
                  to={`/my-appointments`}
                  className="text-[11px] font-bold text-slate-600 hover:text-slate-900 transition"
                >
                  Reschedule
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-2xs flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-slate-800">No upcoming appointments</p>
              <p className="text-[11px] text-slate-500">Book an OPD slot at any registered hospital or clinic.</p>
            </div>
            <button
              onClick={() => setBookingModalOpen(true)}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition active:scale-95 shrink-0 flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Book OPD</span>
            </button>
          </div>
        )}
      </div>

      {/* 5. All.Connect Patient ID Pass */}
      <div>
        <div className="flex items-center justify-between mb-2.5 px-1">
          <h2 className="text-xs font-black text-slate-900 tracking-wider uppercase flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
            <span>All.Connect Patient ID</span>
          </h2>
          <button
            onClick={() => setCardModalOpen(true)}
            className="text-[10px] font-bold text-teal-700 hover:text-teal-800 flex items-center gap-0.5"
          >
            <span>Open QR Card</span>
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>

        <div className="bg-gradient-to-br from-blue-700 via-indigo-700 to-teal-700 text-white rounded-2xl p-4 shadow-md relative overflow-hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-white/20 text-white border border-white/25 uppercase tracking-wider">
                  All.Connect Member
                </span>
              </div>
              <h3 className="text-base font-black truncate">{patient?.full_name || user?.full_name}</h3>
              <div className="text-xs font-mono">
                <span className="text-[9px] text-blue-200 block uppercase">Patient ID</span>
                <span className="font-bold text-amber-300">{patient?.patient_id}</span>
              </div>
            </div>

            <button
              onClick={() => setCardModalOpen(true)}
              className="p-3 bg-white/15 hover:bg-white/25 rounded-2xl border border-white/30 flex flex-col items-center justify-center gap-1 text-center transition active:scale-95 shrink-0"
            >
              <QrCode className="w-8 h-8 text-amber-300" />
              <span className="text-[10px] font-bold text-white">Show QR</span>
            </button>
          </div>
        </div>
      </div>

      {/* 6. Health Packages & Promotions Carousel */}
      <div>
        <div className="flex items-center justify-between mb-2.5 px-1">
          <h2 className="text-xs font-black text-slate-900 tracking-wider uppercase flex items-center gap-1.5">
            <Tag className="w-3.5 h-3.5 text-amber-600" />
            <span>Health Packages & Promotions</span>
          </h2>
          <Link to="/offers" className="text-[10px] font-bold text-amber-600 hover:text-amber-700 flex items-center gap-0.5">
            <span>All Packages</span>
            <ChevronRight className="w-3 h-3" />
          </Link>
        </div>

        <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0">
          <div className="flex-shrink-0 w-64 bg-gradient-to-r from-amber-500 to-rose-500 text-white rounded-2xl p-3.5 shadow-sm space-y-1.5">
            <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-white/20 uppercase tracking-wider">
              Popular Package
            </span>
            <h4 className="font-extrabold text-sm leading-tight">Full Body Health Checkup</h4>
            <p className="text-[11px] text-amber-100">Comprehensive preventive screening package</p>
            <div className="flex items-center justify-between pt-1">
              <span className="font-mono text-sm font-black">₹999 <span className="line-through text-xs text-amber-200">₹2499</span></span>
              <Link to="/offers" className="px-2.5 py-1 bg-white text-slate-900 text-[10px] font-bold rounded-lg shadow-xs">
                Explore
              </Link>
            </div>
          </div>

          <div className="flex-shrink-0 w-64 bg-gradient-to-r from-teal-600 to-blue-600 text-white rounded-2xl p-3.5 shadow-sm space-y-1.5">
            <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-white/20 uppercase tracking-wider">
              Cardiac Screening
            </span>
            <h4 className="font-extrabold text-sm leading-tight">Heart Wellness Package</h4>
            <p className="text-[11px] text-teal-100">ECG, Lipid Profile & Cardiologist Visit</p>
            <div className="flex items-center justify-between pt-1">
              <span className="font-mono text-sm font-black">₹1,499 <span className="line-through text-xs text-teal-200">₹3200</span></span>
              <Link to="/offers" className="px-2.5 py-1 bg-white text-slate-900 text-[10px] font-bold rounded-lg shadow-xs">
                Explore
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* 7. Location-Based Nearby Hospitals & Clinics */}
      <div>
        <div className="flex items-center justify-between mb-2.5 px-1">
          <h2 className="text-xs font-black text-slate-900 tracking-wider uppercase flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-indigo-600" />
            <span>Hospitals & Facilities</span>
          </h2>
          <button
            onClick={handleFindNearby}
            disabled={locating}
            className="text-[10px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1"
          >
            <Navigation className="w-3 h-3" />
            <span>{locating ? 'Locating...' : 'Use My Location'}</span>
          </button>
        </div>

        {locationNotice && (
          <p className="text-[11px] text-blue-700 bg-blue-50 border border-blue-200/80 rounded-xl px-3 py-1.5 mb-2">
            {locationNotice}
          </p>
        )}

        <div className="space-y-2.5">
          {displayHospitals.map((org) => (
            <div
              key={org.id}
              className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-2xs flex items-center justify-between gap-3 hover:border-blue-300 transition"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 text-[9px] font-bold rounded-md">
                    {org.type === 'Clinic' || org.organization_type === 'clinic' ? 'Independent Clinic' : 'Hospital'}
                  </span>
                  {org.distance_km != null && (
                    <span className="text-[10px] text-emerald-700 font-bold">
                      {org.distance_km} km away
                    </span>
                  )}
                </div>
                <h4 className="font-bold text-xs text-slate-900 truncate">{org.name}</h4>
                <p className="text-[11px] text-slate-500 truncate flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                  <span>{org.area || 'Hyderabad'}</span>
                </p>
              </div>

              <button
                onClick={() => navigate(`/hospitals/${org.id}`)}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] rounded-xl shadow-xs transition active:scale-95 shrink-0"
              >
                Book OPD
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 8. Payments, Basic Profile & Settings Quick Links */}
      <div className="grid grid-cols-3 gap-2.5 pt-1">
        <Link
          to="/payments"
          className="p-3.5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs hover:border-emerald-300 transition flex flex-col justify-between"
        >
          <div className="space-y-1">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Tag className="w-4 h-4" />
            </div>
            <h4 className="font-extrabold text-xs text-slate-900">Payments</h4>
            <p className="text-[10px] text-slate-500 leading-tight">
              Pay fees &amp; receipts
            </p>
          </div>
          <div className="pt-2 text-[10px] font-bold text-emerald-600 flex items-center justify-between">
            <span>View</span>
            <ChevronRight className="w-3 h-3" />
          </div>
        </Link>

        <Link
          to="/profile"
          className="p-3.5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs hover:border-blue-300 transition flex flex-col justify-between"
        >
          <div className="space-y-1">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <User className="w-4 h-4" />
            </div>
            <h4 className="font-extrabold text-xs text-slate-900">Basic Profile</h4>
            <p className="text-[10px] text-slate-500 leading-tight">
              Name, contact & Patient ID
            </p>
          </div>
          <div className="pt-2 text-[10px] font-bold text-blue-600 flex items-center justify-between">
            <span>Manage</span>
            <ChevronRight className="w-3 h-3" />
          </div>
        </Link>

        <Link
          to="/settings"
          className="p-3.5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs hover:border-indigo-300 transition flex flex-col justify-between"
        >
          <div className="space-y-1">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Settings className="w-4 h-4" />
            </div>
            <h4 className="font-extrabold text-xs text-slate-900">Settings & Privacy</h4>
            <p className="text-[10px] text-slate-500 leading-tight">
              Notifications, DPDP & account
            </p>
          </div>
          <div className="pt-2 text-[10px] font-bold text-indigo-600 flex items-center justify-between">
            <span>Configure</span>
            <ChevronRight className="w-3 h-3" />
          </div>
        </Link>
      </div>

      {/* Modals */}
      <AppointmentBookingModal
        isOpen={bookingModalOpen}
        onClose={() => setBookingModalOpen(false)}
        onSuccess={fetchDashboardData}
      />
      <HealthIdCardModal
        isOpen={cardModalOpen}
        onClose={() => setCardModalOpen(false)}
        patient={patient}
      />
    </div>
  );
};

export default PatientDashboard;
