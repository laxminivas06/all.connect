import React from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  ChevronLeft,
  Bell,
  QrCode,
  MapPin,
  CreditCard,
  LogOut
} from 'lucide-react';

export const PatientAppHeader = ({
  title,
  showBack = false,
  onOpenHealthCard,
  customAction
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout = () => {}, unreadCount = 0 } = useAuth() || {};

  const patientName = user?.name || user?.full_name || 'Patient';
  const firstName = patientName.split(' ')[0];
  const userInitials = patientName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(p => p[0]?.toUpperCase())
    .join('') || 'PT';

  const isHome = !title && (location.pathname === '/dashboard/patient' || location.pathname === '/dashboard/patient/');

  const handleBack = () => {
    if (window.history.length > 2) {
      navigate(-1);
    } else {
      navigate('/dashboard/patient');
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 py-3 transition-all duration-200">
      <div className="flex items-center justify-between gap-3">
        {/* Left Side: Avatar/Greeting OR Back Button/Title */}
        {isHome ? (
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/profile"
              className="relative group shrink-0 focus:outline-hidden"
              title="View Health Profile"
            >
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-teal-500 text-white font-extrabold text-sm flex items-center justify-center shadow-md shadow-blue-500/20 ring-2 ring-blue-100 group-hover:scale-105 transition-transform">
                {userInitials}
              </div>
              <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 rounded-full border-2 border-white" />
            </Link>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500">Welcome back,</span>
              </div>
              <h1 className="text-base font-extrabold text-slate-900 truncate tracking-tight">
                {firstName} 👋
              </h1>
              <div className="flex items-center gap-1 text-[11px] text-teal-700 font-semibold mt-0.5">
                <MapPin className="w-3 h-3 text-teal-600 shrink-0" />
                <span className="truncate">Hyderabad, Telangana</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 min-w-0">
            {showBack && (
              <button
                onClick={handleBack}
                className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition shrink-0 active:scale-95"
                aria-label="Go back"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <div className="min-w-0">
              <h1 className="text-base font-extrabold text-slate-900 truncate">
                {title || 'All.Connect'}
              </h1>
              <p className="text-[11px] text-slate-500 truncate">
                Central Health Mesh
              </p>
            </div>
          </div>
        )}

        {/* Right Side: Payments, Quick Health ID & Notifications */}
        <div className="flex items-center gap-2 shrink-0">
          {customAction}

          <Link
            to="/payments"
            className="w-9 h-9 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/80 flex items-center justify-center transition active:scale-95"
            title="Payments & Receipts"
          >
            <CreditCard className="w-4 h-4" />
          </Link>

          {/* Universal Health ID QR Button */}
          <button
            onClick={onOpenHealthCard}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-blue-50 to-teal-50 hover:from-blue-100 hover:to-teal-100 text-blue-700 border border-blue-200/80 font-bold text-xs shadow-2xs transition active:scale-95"
            title="Open Universal Digital Health ID Pass"
          >
            <QrCode className="w-4 h-4 text-blue-600" />
            <span className="hidden sm:inline font-mono text-[11px]">Health ID</span>
          </button>

          {/* Notifications Bell */}
          <Link
            to="/notifications"
            className="relative w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition active:scale-95"
            title="Notifications"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-rose-600 text-white text-[10px] font-black rounded-full flex items-center justify-center shadow-xs animate-pulse">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </Link>

          {/* Visible Logout Button (Desktop & Mobile) */}
          {user && (
            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/login');
              }}
              className="flex items-center gap-1 px-2.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 font-bold text-xs transition active:scale-95"
              title="Logout"
              aria-label="Logout"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

export default PatientAppHeader;
