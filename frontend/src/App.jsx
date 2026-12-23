import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PatientAppLayout } from './components/patient/PatientAppLayout';

// Public Pages
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { BookOpdPage } from './pages/BookOpdPage';
import { DoctorDetailPage } from './pages/DoctorDetailPage';
import { SpecialtyDoctorsPage } from './pages/SpecialtyDoctorsPage';
import { PackageDetailPage } from './pages/PackageDetailPage';
import { HospitalsListPage } from './pages/HospitalsListPage';
import { HospitalDetailPage } from './pages/HospitalDetailPage';
import { ClinicsListPage } from './pages/ClinicsListPage';
import { ClinicDetailPage } from './pages/ClinicDetailPage';
import { OffersPage } from './pages/OffersPage';
import { PaymentCheckoutPage } from './pages/PaymentCheckoutPage';
import { PaymentSuccessPage } from './pages/PaymentSuccessPage';
import { PaymentFailurePage } from './pages/PaymentFailurePage';
import { BookPackagePage } from './pages/BookPackagePage';
import { BookingConfirmationPage } from './pages/BookingConfirmationPage';
import { VerifyPatientPage } from './pages/patient/VerifyPatientPage';
import { MyDoctorsPage } from './pages/patient/MyDoctorsPage';
import { MyAppointmentsPage } from './pages/patient/MyAppointmentsPage';
import { NotificationsPage } from './pages/patient/NotificationsPage';
import { PatientSettingsPage } from './pages/patient/PatientSettingsPage';
import { PatientPaymentsPage } from './pages/patient/PatientPaymentsPage';

// Dashboards
import { PatientDashboard } from './pages/patient/PatientDashboard';
import { PatientPortalPage } from './pages/patient/PatientPortalPage';
import { HospitalDashboard } from './pages/hospital/HospitalDashboard';
import { ClinicDashboard } from './pages/clinic/ClinicDashboard';
import { DoctorDashboard } from './pages/doctor/DoctorDashboard';
import { SuperAdminRouter } from './pages/admin/SuperAdminRouter';

// Role Protected Route Component for Hospital Admin, Clinic Admin, Doctor, Pharmacy, Super Admin (Strictly Desktop Website Layout)
const ProtectedDashboardLayout = ({ requiredRole, children }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  const [mobileSidebarOpen, setMobileSidebarOpen] = React.useState(false);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-xs text-slate-500 font-semibold animate-pulse">Authenticating...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Super Admin can inspect any dashboard
  if (user.role !== requiredRole && user.role !== 'super_admin') {
    // Redirect to user's assigned dashboard
    const map = {
      patient: '/dashboard/patient',
      hospital: '/dashboard/hospital',
      clinic: '/dashboard/clinic',
      doctor: '/dashboard/doctor',
      pharmacy: '/dashboard/pharmacy',
      super_admin: '/dashboard/admin'
    };
    return <Navigate to={map[user.role] || '/'} replace />;
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar
        role={requiredRole}
        isOpen={mobileSidebarOpen}
        onClose={() => setMobileSidebarOpen(false)}
      />
      <div className="flex-1 flex flex-col min-w-0">
        <Navbar onToggleSidebar={() => setMobileSidebarOpen(!mobileSidebarOpen)} />
        <main className="flex-1 overflow-y-auto bg-slate-50 text-slate-900">
          <ErrorBoundary level="page" title={`${requiredRole.replace('_', ' ').toUpperCase()} Dashboard Module Unavailable`}>
            {children}
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
};

// Public Marketing & Generic Landing Layout
const PublicLayout = ({ children }) => {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar />
      <main className="flex-1">
        <ErrorBoundary level="page" title="Page Section Unavailable">
          {children}
        </ErrorBoundary>
      </main>
      <footer className="bg-slate-900 text-slate-400 py-8 px-4 text-center text-xs border-t border-slate-800">
        <div className="max-w-7xl mx-auto space-y-2">
          <p className="font-extrabold text-white text-sm">AllConnect Healthcare Ecosystem</p>
          <p className="text-slate-500">Centralized Multi-Hospital Federation & Patient EHR Mesh • Hyderabad, Telangana</p>
          <p className="text-[11px] text-slate-600">Enterprise SaaS Architecture & Healthcare Marketplace Prototype</p>
        </div>
      </footer>
    </div>
  );
};

// Landing page route helper: if patient is already logged in, seamlessly forward to mobile app dashboard
const LandingPageRoute = () => {
  const { user } = useAuth();
  if (user?.role === 'patient') {
    return <Navigate to="/dashboard/patient" replace />;
  }
  return (
    <PublicLayout>
      <LandingPage />
    </PublicLayout>
  );
};

export default function App() {
  return (
    <ErrorBoundary level="app" title="AllConnect Application Status">
      <AuthProvider>
        <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Routes>
            {/* Landing & Authentication */}
            <Route path="/" element={<LandingPageRoute />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/payment" element={<PaymentCheckoutPage />} />
            <Route path="/payment/success" element={<PaymentSuccessPage />} />
            <Route path="/payment/failure" element={<PaymentFailurePage />} />

            {/* Patient Portal (Mobile App Experience Layout) */}
            <Route
              path="/dashboard/patient"
              element={
                <PatientAppLayout>
                  <PatientDashboard />
                </PatientAppLayout>
              }
            />
            <Route
              path="/dashboard/patient/*"
              element={
                <PatientAppLayout>
                  <PatientDashboard />
                </PatientAppLayout>
              }
            />
            <Route
              path="/dashboard/patient/doctors"
              element={
                <PatientAppLayout title="My Doctors">
                  <MyDoctorsPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/dashboard/patient/appointments"
              element={
                <PatientAppLayout title="My Appointments">
                  <MyAppointmentsPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/dashboard/patient/notifications"
              element={
                <PatientAppLayout title="Notifications">
                  <NotificationsPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/dashboard/patient/payments"
              element={
                <PatientAppLayout title="Payments & Receipts">
                  <PatientPaymentsPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/dashboard/patient/settings"
              element={
                <PatientAppLayout title="Settings">
                  <PatientSettingsPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/dashboard/patient/profile"
              element={
                <PatientAppLayout title="Health Profile">
                  <PatientPortalPage />
                </PatientAppLayout>
              }
            />

            {/* Patient Dedicated Sub-Modules (Mobile App Layout) */}
            <Route
              path="/my-doctors"
              element={
                <PatientAppLayout title="My Doctors">
                  <MyDoctorsPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/my-appointments"
              element={
                <PatientAppLayout title="My Appointments">
                  <MyAppointmentsPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/appointments"
              element={
                <PatientAppLayout title="My Appointments">
                  <MyAppointmentsPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/notifications"
              element={
                <PatientAppLayout title="Notifications">
                  <NotificationsPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/payments"
              element={
                <PatientAppLayout title="Payments & Receipts">
                  <PatientPaymentsPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/settings"
              element={
                <PatientAppLayout title="Settings">
                  <PatientSettingsPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/profile"
              element={
                <PatientAppLayout title="Health Profile">
                  <PatientPortalPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/profile/*"
              element={
                <PatientAppLayout title="Health Profile">
                  <PatientPortalPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/hospitals"
              element={
                <PatientAppLayout title="Hospitals">
                  <HospitalsListPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/hospitals/:id"
              element={
                <PatientAppLayout title="Hospital Details">
                  <HospitalDetailPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/clinics"
              element={
                <PatientAppLayout title="Clinics">
                  <ClinicsListPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/clinics/:id"
              element={
                <PatientAppLayout title="Clinic Details">
                  <ClinicDetailPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/book-opd"
              element={
                <PatientAppLayout title="Book OPD Slot">
                  <BookOpdPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/specialties/:specialty"
              element={
                <PatientAppLayout title="Specialists">
                  <SpecialtyDoctorsPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/doctors/:id"
              element={
                <PatientAppLayout title="Doctor Profile">
                  <DoctorDetailPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/packages/:id"
              element={
                <PatientAppLayout title="Health Package">
                  <PackageDetailPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/book-package/:id"
              element={
                <PatientAppLayout title="Book Health Package">
                  <BookPackagePage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/booking-confirmation"
              element={
                <PatientAppLayout title="Booking Confirmation">
                  <BookingConfirmationPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/offers"
              element={
                <PatientAppLayout title="Health Packages">
                  <OffersPage />
                </PatientAppLayout>
              }
            />
            <Route
              path="/verify-patient"
              element={
                <PatientAppLayout title="Verify Patient QR">
                  <VerifyPatientPage />
                </PatientAppLayout>
              }
            />

            {/* Provider Administrative Dashboards (Strictly Professional Desktop Website Architecture) */}
            <Route
              path="/dashboard/hospital/*"
              element={
                <ProtectedDashboardLayout requiredRole="hospital">
                  <HospitalDashboard />
                </ProtectedDashboardLayout>
              }
            />
            <Route
              path="/dashboard/clinic/*"
              element={
                <ProtectedDashboardLayout requiredRole="clinic">
                  <ClinicDashboard />
                </ProtectedDashboardLayout>
              }
            />
            <Route
              path="/dashboard/doctor/*"
              element={
                <ProtectedDashboardLayout requiredRole="doctor">
                  <DoctorDashboard />
                </ProtectedDashboardLayout>
              }
            />
            <Route
              path="/dashboard/admin/*"
              element={
                <ProtectedDashboardLayout requiredRole="super_admin">
                  <SuperAdminRouter />
                </ProtectedDashboardLayout>
              }
            />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Router>
      </AuthProvider>
    </ErrorBoundary>
  );
}
