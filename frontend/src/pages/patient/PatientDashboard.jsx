import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useNavigate, Link } from 'react-router-dom';
import {
  Calendar,
  FileText,
  ShoppingBag,
  FolderHeart,
  QrCode,
  ShieldCheck,
  Plus,
  Camera,
  Search,
  Clock,
  CheckCircle2,
  AlertCircle,
  Pill,
  ArrowRight,
  ChevronRight,
  Building2,
  Stethoscope,
  User,
  Settings,
  Sparkles,
  MapPin,
  Heart,
  Activity,
  Phone,
  Tag,
  Shield
} from 'lucide-react';
import { AppointmentBookingModal } from '../../components/AppointmentBookingModal';
import { PrescriptionUploadModal } from '../../components/PrescriptionUploadModal';
import { HealthIdCardModal } from '../../components/HealthIdCardModal';
import { ConsentModal } from '../../components/ConsentModal';

export const PatientDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [consentModalOpen, setConsentModalOpen] = useState(false);

  const fetchDashboardData = () => {
    setLoading(true);
    api.getMyPatientData()
      .then(res => setData(res))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    navigate(`/hospitals?search=${encodeURIComponent(searchQuery.trim())}`);
  };

  if (loading) {
    return (
      <div className="p-8 text-center space-y-3">
        <div className="w-10 h-10 border-3 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs text-slate-500 font-semibold animate-pulse">Loading patient health record mesh...</p>
      </div>
    );
  }

  const { patient, metrics, appointments = [], prescriptions = [], orders = [], medical_records = [], available_organizations = [] } = data || {};

  // Next upcoming appointment
  const upcomingAppointment = appointments.find(a => a.status !== 'Cancelled' && a.status !== 'Completed');

  // Health concerns / specialties list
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
      subtitle: 'Federated',
      icon: Building2,
      color: 'bg-indigo-50 text-indigo-600 border-indigo-200/80',
      action: () => navigate('/hospitals')
    },
    {
      title: 'Clinics',
      subtitle: 'Nearby care',
      icon: Stethoscope,
      color: 'bg-teal-50 text-teal-600 border-teal-200/80',
      action: () => navigate('/clinics')
    },
    {
      title: 'Prescriptions',
      subtitle: 'Digital Vault',
      icon: FileText,
      color: 'bg-emerald-50 text-emerald-600 border-emerald-200/80',
      action: () => navigate('/prescriptions')
    },
    {
      title: 'My Doctors',
      subtitle: 'Care Team',
      icon: User,
      color: 'bg-violet-50 text-violet-600 border-violet-200/80',
      action: () => navigate('/my-doctors')
    },
    {
      title: 'Health ID',
      subtitle: 'Digital Pass',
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
            placeholder="Search doctors, hospitals, clinics, or specialties..."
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

      {/* 2. Compact Touch Quick Actions Grid (6 Clean App Pills) */}
      <div>
        <div className="flex items-center justify-between mb-2.5 px-1">
          <h2 className="text-xs font-black text-slate-900 tracking-wider uppercase">
            Quick Health Services
          </h2>
          <span className="text-[10px] text-teal-600 font-bold">24/7 Verified</span>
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

      {/* 3. Health Concerns / Specialties Horizontal Slider */}
      <div>
        <div className="flex items-center justify-between mb-2.5 px-1">
          <h2 className="text-xs font-black text-slate-900 tracking-wider uppercase">
            Find by Specialty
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
              onClick={() => navigate(`/hospitals?specialty=${encodeURIComponent(hc.query)}`)}
              className="flex-shrink-0 flex items-center gap-2 px-3 py-2 bg-white rounded-2xl border border-slate-200/80 shadow-2xs hover:border-blue-300 hover:bg-blue-50/30 transition text-left active:scale-95"
            >
              <span className="text-lg">{hc.icon}</span>
              <div className="whitespace-nowrap">
                <p className="text-xs font-bold text-slate-800 leading-tight">{hc.name}</p>
                <p className="text-[10px] text-slate-400 leading-tight">View care</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 4. Upcoming Appointment Card (Mobile App Touch Pass) */}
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
            <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/5 rounded-full -mr-8 -mt-8 pointer-events-none" />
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
                  <span>OPD Pass</span>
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
              <p className="text-xs font-bold text-slate-800">No appointments scheduled</p>
              <p className="text-[11px] text-slate-500">Need a general checkup or specialist advice?</p>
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

      {/* 5. Universal Digital Health ID Pass Preview */}
      <div>
        <div className="flex items-center justify-between mb-2.5 px-1">
          <h2 className="text-xs font-black text-slate-900 tracking-wider uppercase flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
            <span>Universal Health ID Pass</span>
          </h2>
          <button
            onClick={() => setCardModalOpen(true)}
            className="text-[10px] font-bold text-teal-700 hover:text-teal-800 flex items-center gap-0.5"
          >
            <span>View Full Card</span>
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>

        <div className="bg-gradient-to-br from-blue-700 via-indigo-700 to-teal-700 text-white rounded-2xl p-4 shadow-md relative overflow-hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-white/20 text-white border border-white/25 uppercase tracking-wider">
                  Verified EHR Pass
                </span>
                <span className="text-[10px] text-blue-200 font-mono">HYD-TELANGANA</span>
              </div>
              <h3 className="text-base font-black truncate">{patient?.full_name}</h3>
              <div className="flex items-center gap-3 text-xs font-mono">
                <div>
                  <span className="text-[9px] text-blue-200 block uppercase">Health ID</span>
                  <span className="font-bold text-amber-300">{patient?.health_id}</span>
                </div>
                <div>
                  <span className="text-[9px] text-blue-200 block uppercase">Blood Group</span>
                  <span className="font-bold text-rose-200">{patient?.blood_group || 'B+'}</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => setCardModalOpen(true)}
              className="p-3 bg-white/15 hover:bg-white/25 rounded-2xl border border-white/30 flex flex-col items-center justify-center gap-1 text-center transition active:scale-95 shrink-0"
            >
              <QrCode className="w-8 h-8 text-amber-300" />
              <span className="text-[10px] font-bold text-white">Tap to Scan</span>
            </button>
          </div>

          <div className="mt-3 pt-3 border-t border-white/15 flex items-center justify-between text-[11px]">
            <span className="text-blue-100 font-medium">
              EHR Consent: {patient?.permitted_organizations?.length || 0} Facilities Allowed
            </span>
            <button
              onClick={() => setConsentModalOpen(true)}
              className="font-bold text-amber-300 hover:text-white underline underline-offset-2"
            >
              Manage Access
            </button>
          </div>
        </div>
      </div>

      {/* 6. Special Health Checkups & Offers Carousel */}
      <div>
        <div className="flex items-center justify-between mb-2.5 px-1">
          <h2 className="text-xs font-black text-slate-900 tracking-wider uppercase flex items-center gap-1.5">
            <Tag className="w-3.5 h-3.5 text-amber-600" />
            <span>Health Packages & Offers</span>
          </h2>
          <Link to="/offers" className="text-[10px] font-bold text-amber-600 hover:text-amber-700 flex items-center gap-0.5">
            <span>All Offers</span>
            <ChevronRight className="w-3 h-3" />
          </Link>
        </div>

        <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none -mx-4 px-4 sm:mx-0 sm:px-0">
          <div className="flex-shrink-0 w-64 bg-gradient-to-r from-amber-500 to-rose-500 text-white rounded-2xl p-3.5 shadow-sm space-y-1.5">
            <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-white/20 uppercase tracking-wider">
              Popular Checkup
            </span>
            <h4 className="font-extrabold text-sm leading-tight">Full Body Health Checkup</h4>
            <p className="text-[11px] text-amber-100">64 Essential Tests • Free Report Analysis</p>
            <div className="flex items-center justify-between pt-1">
              <span className="font-mono text-sm font-black">₹999 <span className="line-through text-xs text-amber-200">₹2499</span></span>
              <Link to="/offers" className="px-2.5 py-1 bg-white text-slate-900 text-[10px] font-bold rounded-lg shadow-xs">
                Book Now
              </Link>
            </div>
          </div>

          <div className="flex-shrink-0 w-64 bg-gradient-to-r from-teal-600 to-blue-600 text-white rounded-2xl p-3.5 shadow-sm space-y-1.5">
            <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-white/20 uppercase tracking-wider">
              Cardiac Health
            </span>
            <h4 className="font-extrabold text-sm leading-tight">Heart Wellness Screening</h4>
            <p className="text-[11px] text-teal-100">ECG, Lipid Profile, Cardiologist Consultation</p>
            <div className="flex items-center justify-between pt-1">
              <span className="font-mono text-sm font-black">₹1,499 <span className="line-through text-xs text-teal-200">₹3200</span></span>
              <Link to="/offers" className="px-2.5 py-1 bg-white text-slate-900 text-[10px] font-bold rounded-lg shadow-xs">
                Book Now
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* 7. Nearby Federated Facilities Preview */}
      <div>
        <div className="flex items-center justify-between mb-2.5 px-1">
          <h2 className="text-xs font-black text-slate-900 tracking-wider uppercase flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-indigo-600" />
            <span>Verified Hospitals in Hyderabad</span>
          </h2>
          <Link to="/hospitals" className="text-[10px] font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-0.5">
            <span>View All</span>
            <ChevronRight className="w-3 h-3" />
          </Link>
        </div>

        <div className="space-y-2.5">
          {available_organizations?.slice(0, 3).map((org) => (
            <div
              key={org.id}
              className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-2xs flex items-center justify-between gap-3 hover:border-blue-300 transition"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 text-[9px] font-bold rounded-md">
                    {org.type === 'hospital' ? 'Multi-Speciality' : 'Independent Clinic'}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium">★ 4.8</span>
                </div>
                <h4 className="font-bold text-xs text-slate-900 truncate">{org.name}</h4>
                <p className="text-[11px] text-slate-500 truncate flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                  <span>{org.area || 'Banjara Hills'}, Hyderabad</span>
                </p>
              </div>

              <button
                onClick={() => setBookingModalOpen(true)}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] rounded-xl shadow-xs transition active:scale-95 shrink-0"
              >
                Book OPD
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 8. Recent Prescriptions & Diagnostic Records Quick Link */}
      <div className="grid grid-cols-2 gap-3 pt-1">
        <Link
          to="/prescriptions"
          className="p-3.5 bg-white rounded-2xl border border-slate-200/80 shadow-2xs hover:border-emerald-300 transition flex flex-col justify-between"
        >
          <div className="space-y-1">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <h4 className="font-extrabold text-xs text-slate-900">Prescriptions</h4>
            <p className="text-[10px] text-slate-500 leading-tight">
              {prescriptions.length} digital records available
            </p>
          </div>
          <div className="pt-2 text-[10px] font-bold text-emerald-600 flex items-center justify-between">
            <span>View vault</span>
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
            <h4 className="font-extrabold text-xs text-slate-900">Health Profile</h4>
            <p className="text-[10px] text-slate-500 leading-tight">
              Demographics, vitals & EHR
            </p>
          </div>
          <div className="pt-2 text-[10px] font-bold text-blue-600 flex items-center justify-between">
            <span>Manage profile</span>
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
      <PrescriptionUploadModal
        isOpen={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        onSuccess={fetchDashboardData}
      />
      <HealthIdCardModal
        isOpen={cardModalOpen}
        onClose={() => setCardModalOpen(false)}
        patient={patient}
      />
      <ConsentModal
        isOpen={consentModalOpen}
        onClose={() => setConsentModalOpen(false)}
        currentConsents={patient?.permitted_organizations || []}
        availableOrgs={available_organizations || []}
        onUpdated={() => fetchDashboardData()}
      />
    </div>
  );
};

export default PatientDashboard;
