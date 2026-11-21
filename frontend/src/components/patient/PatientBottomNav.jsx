import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Home,
  Building2,
  Calendar,
  Stethoscope,
  User
} from 'lucide-react';

export const PatientBottomNav = () => {
  const location = useLocation();
  const currentPath = location.pathname;

  const isHomeActive = currentPath === '/dashboard/patient' || currentPath === '/dashboard/patient/';
  const isFacilitiesActive = currentPath.startsWith('/hospitals') || currentPath.startsWith('/clinics');
  const isBookingsActive = currentPath.startsWith('/my-appointments') || currentPath.startsWith('/appointments') || currentPath.startsWith('/book-opd');
  const isDoctorsActive = currentPath.startsWith('/my-doctors') || currentPath.startsWith('/doctors');
  const isProfileActive = currentPath.startsWith('/profile') || currentPath.startsWith('/settings') || currentPath.startsWith('/prescriptions');

  const navItems = [
    {
      label: 'Home',
      to: '/dashboard/patient',
      icon: Home,
      isActive: isHomeActive
    },
    {
      label: 'Facilities',
      to: '/hospitals',
      icon: Building2,
      isActive: isFacilitiesActive
    },
    {
      label: 'Bookings',
      to: '/my-appointments',
      icon: Calendar,
      isActive: isBookingsActive
    },
    {
      label: 'My Doctors',
      to: '/my-doctors',
      icon: Stethoscope,
      isActive: isDoctorsActive
    },
    {
      label: 'Profile',
      to: '/profile',
      icon: User,
      isActive: isProfileActive
    }
  ];

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-lg border-t border-slate-200/90 shadow-lg pointer-events-auto"
      style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 0.5rem)' }}
      aria-label="Bottom Patient Navigation"
    >
      <div className="max-w-2xl mx-auto px-2 pt-2 pb-1 flex items-center justify-around">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = item.isActive;
          return (
            <NavLink
              key={item.label}
              to={item.to}
              className={`flex-1 flex flex-col items-center justify-center py-1 px-1 rounded-2xl transition-all duration-200 select-none ${
                active
                  ? 'text-blue-600 font-extrabold'
                  : 'text-slate-500 hover:text-slate-900 font-medium'
              }`}
            >
              <div
                className={`relative p-1.5 rounded-xl transition-all duration-200 ${
                  active
                    ? 'bg-blue-50 text-blue-600 scale-110 shadow-2xs'
                    : 'text-slate-500 group-hover:text-slate-700'
                }`}
              >
                <Icon className="w-5 h-5 stroke-[2.2]" />
                {active && (
                  <span className="absolute -top-1 -right-1 w-2 h-2 bg-blue-600 rounded-full ring-2 ring-white animate-pulse" />
                )}
              </div>
              <span className={`text-[11px] tracking-tight mt-0.5 ${active ? 'font-extrabold text-blue-600' : 'font-medium text-slate-500'}`}>
                {item.label}
              </span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
};

export default PatientBottomNav;
