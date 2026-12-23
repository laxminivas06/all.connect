import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { PatientAppHeader } from './PatientAppHeader';
import { PatientBottomNav } from './PatientBottomNav';
import { HealthIdCardModal } from '../HealthIdCardModal';
import { ErrorBoundary } from '../ErrorBoundary';

export const PatientAppLayout = ({
  children,
  title: explicitTitle,
  showBack: explicitShowBack
}) => {
  const location = useLocation();
  const { user } = useAuth() || {};
  const [patientData, setPatientData] = useState(user?.patient || null);
  const [healthCardOpen, setHealthCardOpen] = useState(false);

  // Auto-detect title and showBack if not explicitly given
  const path = location.pathname;
  const isHome = path === '/dashboard/patient' || path === '/dashboard/patient/';

  let computedTitle = explicitTitle;
  let computedShowBack = explicitShowBack;

  if (computedTitle === undefined) {
    if (isHome) {
      computedTitle = null;
      computedShowBack = false;
    } else if (path.startsWith('/my-appointments') || path.startsWith('/appointments')) {
      computedTitle = 'My Appointments';
      computedShowBack = true;
    } else if (path.startsWith('/my-doctors')) {
      computedTitle = 'My Doctors';
      computedShowBack = true;
    } else if (path.startsWith('/profile')) {
      computedTitle = 'My Profile & ID';
      computedShowBack = true;
    } else if (path.startsWith('/settings')) {
      computedTitle = 'Account Settings';
      computedShowBack = true;
    } else if (path.startsWith('/notifications')) {
      computedTitle = 'Notifications';
      computedShowBack = true;
    } else if (path.startsWith('/payments') || path.startsWith('/dashboard/patient/payments')) {
      computedTitle = 'Payments & Receipts';
      computedShowBack = true;
    } else if (path.startsWith('/hospitals')) {
      computedTitle = 'Hospitals Directory';
      computedShowBack = true;
    } else if (path.startsWith('/clinics')) {
      computedTitle = 'Clinics Directory';
      computedShowBack = true;
    } else if (path.startsWith('/book-opd')) {
      computedTitle = 'Book OPD Appointment';
      computedShowBack = true;
    } else if (path.startsWith('/offers')) {
      computedTitle = 'Health Packages & Offers';
      computedShowBack = true;
    } else if (path.startsWith('/doctors')) {
      computedTitle = 'Doctor Profile';
      computedShowBack = true;
    } else if (path.startsWith('/specialties')) {
      computedTitle = 'Find Specialists';
      computedShowBack = true;
    } else if (path.startsWith('/book-package')) {
      computedTitle = 'Book Health Package';
      computedShowBack = true;
    } else if (path.startsWith('/booking-confirmation')) {
      computedTitle = 'Booking Confirmation';
      computedShowBack = true;
    } else if (path.startsWith('/packages')) {
      computedTitle = 'Health Package';
      computedShowBack = true;
    } else {
      computedTitle = 'All.Connect';
      computedShowBack = true;
    }
  }

  // Load patient details if not present
  useEffect(() => {
    if (!patientData && user && user.role === 'patient') {
      api.getMyPatientData()
        .then(res => {
          if (res?.patient) {
            setPatientData(res.patient);
          }
        })
        .catch(() => {});
    }
  }, [user, patientData]);

  // Fallback patient object for All.Connect Patient ID card
  const activePatient = patientData || {
    id: user?.id || 'AC-PAT-000001',
    patient_id: user?.patient_id || user?.entity_id || 'AC-PAT-000001',
    full_name: user?.name || user?.full_name || 'Verified Patient',
    phone: user?.phone || '',
    gender: user?.gender || ''
  };

  return (
    <div className="min-h-screen bg-slate-100/70 sm:py-0 md:py-6 flex flex-col items-center justify-start antialiased text-slate-800">
      {/* Centered Mobile App Container */}
      <div className="w-full max-w-2xl min-h-screen md:min-h-[92vh] bg-slate-50 md:rounded-3xl md:shadow-2xl md:border md:border-slate-200/90 flex flex-col relative overflow-hidden pb-20">
        {/* App Top Header */}
        <PatientAppHeader
          title={computedTitle}
          showBack={computedShowBack}
          onOpenHealthCard={() => setHealthCardOpen(true)}
        />

        {/* Scrollable Main Content */}
        <main className="flex-1 overflow-y-auto">
          <ErrorBoundary level="page" title="Health Module Unavailable">
            {children}
          </ErrorBoundary>
        </main>

        {/* App Bottom Navigation */}
        <PatientBottomNav />

        {/* Universal Health ID Modal */}
        <HealthIdCardModal
          isOpen={healthCardOpen}
          onClose={() => setHealthCardOpen(false)}
          patient={activePatient}
        />
      </div>
    </div>
  );
};

export default PatientAppLayout;
