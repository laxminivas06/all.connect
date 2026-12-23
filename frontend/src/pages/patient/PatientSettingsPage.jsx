import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { PatientSubNav } from '../../components/patient/PatientSubNav';
import {
  Settings,
  Lock,
  Bell,
  ShieldCheck,
  User,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Save,
  KeyRound,
  Trash2,
  FileText
} from 'lucide-react';

export const PatientSettingsPage = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Password state
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState(null);
  const [passwordError, setPasswordError] = useState(null);

  // Notification toggles
  const [bookingAlerts, setBookingAlerts] = useState(true);
  const [promotionalAlerts, setPromotionalAlerts] = useState(false);
  const [nearbyOffersPush, setNearbyOffersPush] = useState(false);
  const [reminderSaved, setReminderSaved] = useState(false);
  const [compliance, setCompliance] = useState(null);
  const [showComplianceModal, setShowComplianceModal] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    api.getNotificationPreferences()
      .then(res => {
        if (res?.preferences) {
          setBookingAlerts(Boolean(res.preferences.booking_notifications));
          setPromotionalAlerts(Boolean(res.preferences.promotional_notifications));
          setNearbyOffersPush(Boolean(res.preferences.nearby_offers_push));
        }
      })
      .catch(() => {});
  }, []);

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('Password must be at least 6 characters long');
      return;
    }

    setPasswordLoading(true);
    try {
      await api.changePassword({
        current_password: oldPassword,
        new_password: newPassword
      });
      setPasswordSuccess('Password successfully updated! Please keep your new credentials secure.');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPasswordError(err.message || 'Failed to update password');
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleSaveNotifications = async (e) => {
    e.preventDefault();
    if (nearbyOffersPush && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {}
    }
    try {
      await api.updateNotificationPreferences({
        booking_notifications: bookingAlerts,
        promotional_notifications: promotionalAlerts,
        nearby_offers_push: nearbyOffersPush
      });
      setReminderSaved(true);
      setTimeout(() => setReminderSaved(false), 3000);
    } catch {}
  };

  const handleOpenCompliance = async () => {
    try {
      const res = await api.getCompliancePolicies();
      setCompliance(res);
    } catch {}
    setShowComplianceModal(true);
  };

  const handleDeleteAccount = async () => {
    if (!window.confirm('Are you sure you want to permanently delete and anonymize your All.Connect account? This action cannot be undone.')) {
      return;
    }
    setDeletingAccount(true);
    try {
      await api.deleteAccount();
      logout();
      navigate('/login');
    } catch (err) {
      alert(err.message || 'Failed to delete account');
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <PatientSubNav />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 w-full flex-1 space-y-6">
        {/* Header */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-blue-50 text-blue-700 border border-blue-200">
              <Settings className="w-3.5 h-3.5 text-blue-600" />
              <span>Account Preferences</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              Settings & Privacy
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Manage security credentials, notification preferences, DPDP privacy rights, and account controls.
            </p>
          </div>
        </div>

        {/* Account Info Box */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <User className="w-5 h-5 text-blue-600" />
            <span>Account Profile Identification</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Account Holder</span>
              <span className="font-extrabold text-slate-900 text-sm">{user?.name || user?.username || 'Patient'}</span>
            </div>
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Associated Phone</span>
              <span className="font-bold text-slate-800 text-sm">{user?.phone || user?.mobile || 'Registered'}</span>
            </div>
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Role & Privileges</span>
              <span className="font-bold text-blue-600 text-sm">All.Connect Patient</span>
            </div>
          </div>
        </div>

        {/* Change Password Card */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-extrabold text-sm text-slate-900">Change Password</h3>
                <p className="text-[11px] text-slate-400">Keep your patient health portal secure</p>
              </div>
            </div>
          </div>

          {passwordSuccess && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-800 font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{passwordSuccess}</span>
            </div>
          )}

          {passwordError && (
            <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-800 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{passwordError}</span>
            </div>
          )}

          <form onSubmit={handlePasswordChange} className="space-y-4 max-w-md text-xs">
            <div>
              <label className="font-bold text-slate-700 block mb-1">Current Password *</label>
              <input
                type="password"
                required
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                placeholder="Enter current password"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 bg-white"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">New Password *</label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 bg-white"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Confirm New Password *</label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm your new password"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl font-semibold text-slate-900 focus:ring-2 focus:ring-blue-500 bg-white"
              />
            </div>

            <button
              type="submit"
              disabled={passwordLoading}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center gap-2"
            >
              <Lock className="w-4 h-4" />
              <span>{passwordLoading ? 'Updating Password...' : 'Save New Password'}</span>
            </button>
          </form>
        </div>

        {/* Notifications & Alert Preferences */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Bell className="w-5 h-5 text-blue-600" />
            <span>Consultation & Queue Alerts</span>
          </h2>

          {reminderSaved && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-800 font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Notification preferences saved!</span>
            </div>
          )}

          <div className="space-y-3 divide-y divide-slate-100 text-xs">
            <div className="flex items-center justify-between pt-2">
              <div>
                <p className="font-bold text-slate-800">Booking & Queue Notifications</p>
                <p className="text-slate-400 text-[11px]">Receive appointment confirmations, reschedules, and live queue token updates</p>
              </div>
              <input
                type="checkbox"
                checked={bookingAlerts}
                onChange={(e) => setBookingAlerts(e.target.checked)}
                className="w-4 h-4 rounded-md text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between pt-3">
              <div>
                <p className="font-bold text-slate-800">Promotional & Health Package Offers</p>
                <p className="text-slate-400 text-[11px]">Opt in to hospital promotions and health package discounts</p>
              </div>
              <input
                type="checkbox"
                checked={promotionalAlerts}
                onChange={(e) => setPromotionalAlerts(e.target.checked)}
                className="w-4 h-4 rounded-md text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between pt-3">
              <div>
                <p className="font-bold text-slate-800">Nearby Hospital Web Push Offers</p>
                <p className="text-slate-400 text-[11px]">Optional browser push alerts when checking nearby facilities (no background tracking)</p>
              </div>
              <input
                type="checkbox"
                checked={nearbyOffersPush}
                onChange={(e) => setNearbyOffersPush(e.target.checked)}
                className="w-4 h-4 rounded-md text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={handleSaveNotifications}
              className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition flex items-center gap-2"
            >
              <Save className="w-4 h-4" />
              <span>Save Alert Preferences</span>
            </button>
          </div>
        </div>

        {/* DPDP Privacy, Compliance & Account Deletion */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-600" />
                <span>Privacy Policy, Terms & DPDP Compliance</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Review our Data Collection Notice, Retention Policy, and Breach Response procedures under India&apos;s DPDP Act.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenCompliance}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center gap-1.5 shrink-0"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>View Policies</span>
            </button>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h4 className="font-extrabold text-xs text-rose-700">Delete Account & Personal Data</h4>
              <p className="text-[11px] text-slate-500">Permanently anonymize your profile and deactivate access.</p>
            </div>
            <button
              type="button"
              disabled={deletingAccount}
              onClick={handleDeleteAccount}
              className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs border border-rose-200 flex items-center gap-1.5 shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{deletingAccount ? 'Deleting...' : 'Delete My Account'}</span>
            </button>
          </div>
        </div>

        {/* Sign Out Card */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-extrabold text-sm text-slate-900">Sign Out of AllConnect</h3>
            <p className="text-xs text-slate-500">End your current session securely on this device</p>
          </div>

          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="px-5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs border border-rose-200 flex items-center justify-center gap-2 transition"
          >
            <LogOut className="w-4 h-4 text-rose-600" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {showComplianceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 border border-slate-200 shadow-2xl max-h-[85vh] overflow-y-auto text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-sm text-slate-900">Privacy, Terms & DPDP Act Compliance</h3>
              <button onClick={() => setShowComplianceModal(false)} className="text-slate-400 hover:text-slate-700 font-bold">✕</button>
            </div>
            <div className="space-y-3 text-slate-600 leading-relaxed">
              <div><strong className="text-slate-900 block">Privacy Policy</strong>{compliance?.privacy_policy}</div>
              <div><strong className="text-slate-900 block">Terms & Conditions</strong>{compliance?.terms_and_conditions}</div>
              <div><strong className="text-slate-900 block">Data Collection Notice</strong>{compliance?.data_collection_notice}</div>
              <div><strong className="text-slate-900 block">Data Retention Policy</strong>{compliance?.data_retention_policy}</div>
              <div><strong className="text-slate-900 block">Data Breach Response</strong>{compliance?.data_breach_response}</div>
            </div>
            <button
              type="button"
              onClick={() => setShowComplianceModal(false)}
              className="w-full py-2.5 rounded-xl bg-blue-600 text-white font-bold text-xs"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default PatientSettingsPage;
