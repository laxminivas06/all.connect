import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import {
  User,
  QrCode,
  Settings,
  Phone,
  Mail,
  Save,
  Edit3,
  CheckCircle2,
  AlertCircle,
  Calendar,
  LogIn,
  UserPlus,
  Camera
} from 'lucide-react';
import { HealthIdCardModal } from '../../components/HealthIdCardModal';

export const PatientPortalPage = () => {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [cardModalOpen, setCardModalOpen] = useState(false);

  const [profileForm, setProfileForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    dob: '',
    gender: '',
    profile_photo_url: ''
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState(null);
  const [profileError, setProfileError] = useState(null);

  const populateForm = (patientObj) => {
    if (!patientObj) return;
    setProfileForm({
      full_name: patientObj.full_name || user?.name || '',
      phone: patientObj.phone || patientObj.mobile || user?.phone || '',
      email: patientObj.email || user?.email || '',
      dob: patientObj.dob || '',
      gender: patientObj.gender || '',
      profile_photo_url: patientObj.profile_photo_url || ''
    });
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await api.getMyPatientData();
      setData(res);
      populateForm(res.patient);
    } catch (err) {
      console.error('Failed to fetch patient portal data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user && user.role === 'patient') {
      fetchData();
    } else {
      setLoading(false);
    }
  }, [user]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileError(null);
    setProfileMessage(null);
    try {
      const res = await api.updateMyPatientProfile(profileForm);
      setData(prev => ({ ...prev, patient: res.patient }));
      if (updateUser && res.patient) {
        updateUser({
          name: res.patient.full_name,
          full_name: res.patient.full_name,
          phone: res.patient.phone,
          email: res.patient.email
        });
      }
      setProfileMessage('Basic profile updated successfully.');
      setIsEditingProfile(false);
    } catch (err) {
      setProfileError(err.message || 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  if (!user || user.role !== 'patient') {
    return (
      <div className="p-6 max-w-md mx-auto text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
          <User className="w-7 h-7" />
        </div>
        <h2 className="text-lg font-black text-slate-900">Sign in to view your Profile</h2>
        <p className="text-xs text-slate-500">
          Access your All.Connect Patient ID, QR Pass, and appointment history.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link to="/login" className="px-4 py-2.5 rounded-xl bg-blue-600 text-white font-bold text-xs flex items-center gap-1.5">
            <LogIn className="w-4 h-4" />
            <span>Sign In</span>
          </Link>
          <Link to="/register" className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-800 font-bold text-xs flex items-center gap-1.5">
            <UserPlus className="w-4 h-4" />
            <span>Register</span>
          </Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="p-8 text-center">
        <p className="text-xs text-slate-500 font-semibold animate-pulse">Loading your profile...</p>
      </div>
    );
  }

  const patient = data?.patient || {};

  return (
    <div className="p-4 sm:p-5 space-y-5 max-w-2xl mx-auto">
      {/* Identity Card Summary */}
      <div className="bg-gradient-to-br from-blue-700 via-indigo-700 to-teal-700 text-white rounded-3xl p-5 shadow-md">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {patient.profile_photo_url ? (
              <img
                src={patient.profile_photo_url}
                alt={patient.full_name}
                className="w-14 h-14 rounded-2xl object-cover border-2 border-white/40 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center font-black text-xl shrink-0">
                {(patient.full_name || 'P').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-blue-200 block">
                All.Connect Patient ID
              </span>
              <h2 className="text-lg font-black truncate">{patient.full_name}</h2>
              <p className="font-mono text-xs font-bold text-amber-300 mt-0.5">
                {patient.patient_id}
              </p>
            </div>
          </div>

          <button
            onClick={() => setCardModalOpen(true)}
            className="px-3.5 py-2.5 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/30 text-white font-bold text-xs flex flex-col items-center gap-1 shrink-0 transition active:scale-95"
          >
            <QrCode className="w-5 h-5 text-amber-300" />
            <span className="text-[10px]">QR ID</span>
          </button>
        </div>
      </div>

      {/* Messages */}
      {profileMessage && (
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{profileMessage}</span>
        </div>
      )}
      {profileError && (
        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{profileError}</span>
        </div>
      )}

      {/* Basic Profile Card */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-2xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">Basic Profile</h3>
            <p className="text-[11px] text-slate-500">Identification details used for OPD & package bookings</p>
          </div>
          {!isEditingProfile && (
            <button
              onClick={() => setIsEditingProfile(true)}
              className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs flex items-center gap-1.5 transition"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
          )}
        </div>

        {isEditingProfile ? (
          <form onSubmit={handleSaveProfile} className="space-y-3.5 text-xs">
            <div>
              <label className="font-bold text-slate-700 block mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={profileForm.full_name}
                onChange={(e) => setProfileForm({ ...profileForm, full_name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Mobile Number *</label>
              <input
                type="tel"
                required
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Email Address (Optional)</label>
              <input
                type="email"
                value={profileForm.email}
                onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-slate-700 block mb-1">Date of Birth (Optional)</label>
                <input
                  type="date"
                  value={profileForm.dob}
                  onChange={(e) => setProfileForm({ ...profileForm, dob: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">Gender (Optional)</label>
                <select
                  value={profileForm.gender}
                  onChange={(e) => setProfileForm({ ...profileForm, gender: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900 bg-white"
                >
                  <option value="">Prefer not to say</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1 flex items-center gap-1">
                <Camera className="w-3.5 h-3.5 text-slate-400" />
                <span>Profile Photo URL (Optional)</span>
              </label>
              <input
                type="url"
                value={profileForm.profile_photo_url}
                onChange={(e) => setProfileForm({ ...profileForm, profile_photo_url: e.target.value })}
                placeholder="https://..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-900"
              />
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <Save className="w-4 h-4" />
                <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsEditingProfile(false);
                  populateForm(patient);
                }}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Full Name</span>
              <span className="font-bold text-slate-900">{patient.full_name || 'Not set'}</span>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
              <span className="text-[10px] text-slate-400 font-bold uppercase block">All.Connect Patient ID</span>
              <span className="font-mono font-bold text-blue-700">{patient.patient_id || 'AC-PAT-000001'}</span>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
              <span className="text-[10px] text-slate-400 font-bold uppercase flex items-center gap-1">
                <Phone className="w-3 h-3" /> Mobile Number
              </span>
              <span className="font-bold text-slate-900">{patient.phone || patient.mobile || 'Not set'}</span>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
              <span className="text-[10px] text-slate-400 font-bold uppercase flex items-center gap-1">
                <Mail className="w-3 h-3" /> Email Address
              </span>
              <span className="font-bold text-slate-900 truncate block">{patient.email || 'Optional'}</span>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
              <span className="text-[10px] text-slate-400 font-bold uppercase flex items-center gap-1">
                <Calendar className="w-3 h-3" /> Date of Birth
              </span>
              <span className="font-bold text-slate-900">{patient.dob || 'Optional'}</span>
            </div>
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Gender</span>
              <span className="font-bold text-slate-900">{patient.gender || 'Optional'}</span>
            </div>
          </div>
        )}
      </div>

      {/* Quick Links */}
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => navigate('/my-appointments')}
          className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-2xs text-left hover:border-blue-300 transition"
        >
          <Calendar className="w-5 h-5 text-blue-600 mb-1.5" />
          <p className="font-extrabold text-xs text-slate-900">My Appointments</p>
          <p className="text-[10px] text-slate-500">Upcoming & previous visits</p>
        </button>

        <button
          onClick={() => navigate('/settings')}
          className="p-4 bg-white rounded-2xl border border-slate-200/80 shadow-2xs text-left hover:border-indigo-300 transition"
        >
          <Settings className="w-5 h-5 text-indigo-600 mb-1.5" />
          <p className="font-extrabold text-xs text-slate-900">Settings & Privacy</p>
          <p className="text-[10px] text-slate-500">Notifications, DPDP & account</p>
        </button>
      </div>

      <HealthIdCardModal
        isOpen={cardModalOpen}
        onClose={() => setCardModalOpen(false)}
        patient={patient}
      />
    </div>
  );
};

export default PatientPortalPage;
