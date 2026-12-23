import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Pagination } from '../../components/Pagination';
import {
  Users,
  Search,
  Calendar,
  Phone,
  ShieldCheck,
  UserCheck,
  ArrowLeft,
  Eye,
  RefreshCw,
  User,
  Clock
} from 'lucide-react';
import { api } from '../../services/api';

export const PatientsTab = ({ orgType = 'hospital', data }) => {
  const appointments = data?.recent_appointments || data?.appointments || [];
  const doctors = data?.doctors || [];
  const orgName = data?.hospital?.name || data?.clinic?.name || (orgType === 'hospital' ? 'Hospital' : 'Clinic');

  const [searchParams, setSearchParams] = useSearchParams();
  const patientIdFromUrl = searchParams.get('patient_id');

  // Search, Filters & Sort
  const [searchTerm, setSearchTerm] = useState('');
  const [regDateFilter, setRegDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [doctorFilter, setDoctorFilter] = useState('All');
  const [sortBy, setSortBy] = useState('date-desc'); // date-desc, date-asc, name-asc, name-desc
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Selected Patient for Patient Details View (persisted via searchParams)
  const [selectedPatientId, setSelectedPatientId] = useState(patientIdFromUrl || null);
  const [patientDetails, setPatientDetails] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  useEffect(() => {
    if (patientIdFromUrl && patientIdFromUrl !== selectedPatientId) {
      setSelectedPatientId(patientIdFromUrl);
    } else if (!patientIdFromUrl && selectedPatientId) {
      setSelectedPatientId(null);
    }
  }, [patientIdFromUrl]);

  const handleOpenPatientDetails = (pId) => {
    setSelectedPatientId(pId);
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.set('patient_id', pId);
      return next;
    });
  };

  const handleBackToList = () => {
    setSelectedPatientId(null);
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.delete('patient_id');
      return next;
    });
  };

  // Derive unique patient booking records at this organization from actual appointments
  const patientsList = useMemo(() => {
    const patientMap = new Map();

    appointments.forEach((appt, idx) => {
      const pId = appt.patient_id || `AC-PAT-${String(idx + 1).padStart(6, '0')}`;
      const apptDate = appt.appointment_date || '';
      if (!patientMap.has(pId)) {
        patientMap.set(pId, {
          patient_id: pId,
          name: appt.patient_name || 'Patient',
          profile_photo_url: appt.patient_photo_url || '',
          phone: appt.patient_mobile || appt.patient_phone || '',
          email: appt.patient_email || '',
          gender: appt.patient_gender || '',
          age: appt.patient_age || null,
          dob: appt.patient_dob || '',
          registration_date: apptDate || (appt.created_at ? appt.created_at.split('T')[0] : '2026-01-15'),
          last_visit: apptDate,
          appointment_status: appt.status || 'Confirmed',
          doctor_names: appt.doctor_name ? [appt.doctor_name] : [],
          total_visits: 1
        });
      } else {
        const existing = patientMap.get(pId);
        existing.total_visits += 1;
        if (appt.doctor_name && !existing.doctor_names.includes(appt.doctor_name)) {
          existing.doctor_names.push(appt.doctor_name);
        }
        if (apptDate && (!existing.last_visit || new Date(apptDate) >= new Date(existing.last_visit))) {
          existing.last_visit = apptDate;
          existing.appointment_status = appt.status || existing.appointment_status;
        }
      }
    });

    return Array.from(patientMap.values());
  }, [appointments]);

  // Load detailed patient profile when View Details is clicked
  useEffect(() => {
    if (!selectedPatientId) {
      setPatientDetails(null);
      return;
    }

    let isMounted = true;
    const fetchPatientDossier = async () => {
      setDetailsLoading(true);
      try {
        const res = await api.getPatientProfile(selectedPatientId);
        if (isMounted) setPatientDetails(res);
      } catch {
        if (isMounted) {
          const localRecord = patientsList.find(p => p.patient_id === selectedPatientId);
          setPatientDetails({
            ...(localRecord || { patient_id: selectedPatientId, full_name: 'Patient Record' }),
            appointment_history: appointments.filter(a => a.patient_id === selectedPatientId)
          });
        }
      } finally {
        if (isMounted) setDetailsLoading(false);
      }
    };

    fetchPatientDossier();
    return () => { isMounted = false; };
  }, [selectedPatientId, patientsList, appointments]);

  // Filtering & Sorting
  const filteredAndSortedPatients = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    const result = patientsList.filter(p => {
      const matchSearch = !q ||
        p.name.toLowerCase().includes(q) ||
        p.patient_id.toLowerCase().includes(q) ||
        String(p.phone || '').toLowerCase().includes(q);

      const matchRegDate = !regDateFilter || p.registration_date === regDateFilter;
      const matchStatus = statusFilter === 'All' || p.appointment_status === statusFilter;
      const matchDoctor = doctorFilter === 'All' || p.doctor_names.includes(doctorFilter);

      return matchSearch && matchRegDate && matchStatus && matchDoctor;
    });

    result.sort((a, b) => {
      if (sortBy === 'name-asc') return a.name.localeCompare(b.name);
      if (sortBy === 'name-desc') return b.name.localeCompare(a.name);
      if (sortBy === 'date-asc') return new Date(a.last_visit || a.registration_date) - new Date(b.last_visit || b.registration_date);
      return new Date(b.last_visit || b.registration_date) - new Date(a.last_visit || a.registration_date);
    });

    return result;
  }, [patientsList, searchTerm, regDateFilter, statusFilter, doctorFilter, sortBy]);

  // Pagination
  const totalItems = filteredAndSortedPatients.length;
  const totalPages = Math.ceil(totalItems / pageSize) || 1;
  const paginatedPatients = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredAndSortedPatients.slice(startIndex, startIndex + pageSize);
  }, [filteredAndSortedPatients, currentPage, pageSize]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, regDateFilter, statusFilter, doctorFilter, sortBy]);

  const getInitials = (name) =>
    (name || 'PT')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map(s => s[0]?.toUpperCase())
      .join('') || 'PT';

  // -------------------------------------------------------------
  // VIEW: SEPARATE 4-SECTION PATIENT DETAILS PAGE
  // -------------------------------------------------------------
  if (selectedPatientId) {
    const localFallback = patientsList.find(p => p.patient_id === selectedPatientId) || {};
    const pat = patientDetails || localFallback;
    const patName = pat.full_name || pat.name || localFallback.name || 'Patient';
    const patAppts = (patientDetails?.appointment_history && patientDetails.appointment_history.length > 0)
      ? patientDetails.appointment_history
      : appointments.filter(a => a.patient_id === selectedPatientId);

    const upcomingCount = patAppts.filter(a => ['Confirmed', 'Checked In', 'Waiting', 'In Consultation'].includes(a.status)).length;
    const completedCount = patAppts.filter(a => a.status === 'Completed').length;
    const cancelledCount = patAppts.filter(a => a.status === 'Cancelled').length;
    const pendingCount = patAppts.filter(a => a.status === 'Pending').length;

    return (
      <div className="space-y-6 animate-in fade-in">
        {/* Top Navigation Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-white rounded-3xl border border-slate-200/90 shadow-2xs">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={handleBackToList}
              className="px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 transition flex items-center gap-1.5 text-xs font-bold shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Directory</span>
            </button>
            <div className="h-6 w-px bg-slate-200 hidden sm:block" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-black text-slate-900 tracking-tight truncate">{patName}</h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-blue-50 text-blue-700 border border-blue-200">
                  {pat.patient_id || selectedPatientId}
                </span>
              </div>
              <p className="text-xs text-slate-500">Patient Booking &amp; Account Profile</p>
            </div>
          </div>
        </div>

        {detailsLoading ? (
          <div className="p-12 text-center text-slate-500 space-y-2 bg-white rounded-3xl border border-slate-200/90">
            <RefreshCw className="w-6 h-6 animate-spin text-blue-600 mx-auto" />
            <p className="text-xs font-semibold">Loading patient details...</p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* A. Basic Information */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-2xs space-y-4">
              <h3 className="font-extrabold text-sm text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
                <User className="w-4 h-4 text-blue-600" />
                <span>A. Basic Information</span>
              </h3>

              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                {pat.profile_photo_url ? (
                  <img
                    src={pat.profile_photo_url}
                    alt={patName}
                    className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-blue-600 to-teal-500 text-white font-black text-xl flex items-center justify-center shrink-0">
                    {getInitials(patName)}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 text-xs">
                  <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                    <span className="text-slate-400 font-semibold block text-[10px] uppercase">Patient ID</span>
                    <span className="font-mono font-bold text-blue-700 text-sm">{pat.patient_id || selectedPatientId}</span>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                    <span className="text-slate-400 font-semibold block text-[10px] uppercase">Full Name</span>
                    <span className="font-bold text-slate-900 text-sm">{patName}</span>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                    <span className="text-slate-400 font-semibold block text-[10px] uppercase">Phone Number</span>
                    <span className="font-bold text-slate-900 text-sm">{pat.phone || pat.mobile || 'Not provided'}</span>
                  </div>
                  {pat.email && (
                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                      <span className="text-slate-400 font-semibold block text-[10px] uppercase">Email Address</span>
                      <span className="font-bold text-slate-900 truncate block">{pat.email}</span>
                    </div>
                  )}
                  {(pat.dob || pat.age) && (
                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                      <span className="text-slate-400 font-semibold block text-[10px] uppercase">Date of Birth / Age</span>
                      <span className="font-bold text-slate-900">{pat.dob || `${pat.age} Years`}</span>
                    </div>
                  )}
                  {pat.gender && (
                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                      <span className="text-slate-400 font-semibold block text-[10px] uppercase">Gender</span>
                      <span className="font-bold text-slate-900">{pat.gender}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* B. Appointment Overview */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-2xs space-y-4">
              <h3 className="font-extrabold text-sm text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-600" />
                <span>B. Appointment Overview</span>
              </h3>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">Total</span>
                  <span className="text-xl font-black text-slate-900">{patAppts.length}</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200/80">
                  <span className="text-[10px] font-bold uppercase text-blue-700 block">Upcoming</span>
                  <span className="text-xl font-black text-blue-800">{upcomingCount}</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80">
                  <span className="text-[10px] font-bold uppercase text-emerald-700 block">Completed</span>
                  <span className="text-xl font-black text-emerald-800">{completedCount}</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80">
                  <span className="text-[10px] font-bold uppercase text-amber-700 block">Pending</span>
                  <span className="text-xl font-black text-amber-800">{pendingCount}</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200/80">
                  <span className="text-[10px] font-bold uppercase text-rose-700 block">Cancelled</span>
                  <span className="text-xl font-black text-rose-800">{cancelledCount}</span>
                </div>
              </div>
            </div>

            {/* C. Appointment History */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-blue-600" />
                  <span>C. Appointment History ({patAppts.length})</span>
                </h3>
                <span className="text-xs text-slate-400">Scoped to {orgName}</span>
              </div>

              {patAppts.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">No appointments recorded for this patient.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                        <th className="py-2.5 px-3">Appointment ID</th>
                        <th className="py-2.5 px-3">Doctor Name</th>
                        <th className="py-2.5 px-3">Facility</th>
                        <th className="py-2.5 px-3">Date</th>
                        <th className="py-2.5 px-3">Time</th>
                        <th className="py-2.5 px-3 text-right">Booking Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {patAppts.map((a, i) => (
                        <tr key={a.id || a.appointment_id || i} className="hover:bg-slate-50/70 transition">
                          <td className="py-2.5 px-3 font-mono font-bold text-blue-700">{a.appointment_id || a.id}</td>
                          <td className="py-2.5 px-3 font-bold text-slate-900">{a.doctor_name || 'Assigned Doctor'}</td>
                          <td className="py-2.5 px-3 text-slate-600">{a.organization_name || orgName}</td>
                          <td className="py-2.5 px-3 font-semibold text-slate-800">{a.appointment_date}</td>
                          <td className="py-2.5 px-3 text-slate-600">{a.appointment_time}</td>
                          <td className="py-2.5 px-3 text-right">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-50 text-blue-700 border border-blue-200">
                              {a.status || 'Confirmed'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* D. Account Information */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-2xs space-y-4">
              <h3 className="font-extrabold text-sm text-slate-900 border-b border-slate-100 pb-3 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>D. Account Information</span>
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                  <span className="text-slate-400 font-semibold block text-[10px] uppercase">Registration Date</span>
                  <span className="font-bold text-slate-900 text-sm">
                    {pat.created_at ? String(pat.created_at).split('T')[0] : (localFallback.registration_date || 'N/A')}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                  <span className="text-slate-400 font-semibold block text-[10px] uppercase">Account Status</span>
                  <span className="font-extrabold text-emerald-700 text-sm capitalize">
                    {pat.account_status || 'Active'}
                  </span>
                </div>
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                  <span className="text-slate-400 font-semibold block text-[10px] uppercase">Last Updated</span>
                  <span className="font-bold text-slate-900 text-sm">
                    {pat.updated_at ? String(pat.updated_at).split('T')[0] : (localFallback.last_visit || 'N/A')}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // -------------------------------------------------------------
  // MAIN VIEW: PATIENT DIRECTORY (TABLE + RESPONSIVE MOBILE CARDS)
  // -------------------------------------------------------------
  const uniqueDoctorNames = Array.from(
    new Set([
      ...doctors.map(d => d.name).filter(Boolean),
      ...patientsList.flatMap(p => p.doctor_names)
    ])
  );

  return (
    <div className="space-y-5">
      {/* Overview KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200/90 p-4 rounded-3xl shadow-2xs">
          <span className="text-[11px] text-slate-500 block font-bold uppercase">Total Patients</span>
          <span className="text-2xl font-black text-slate-900 mt-1 block">{patientsList.length}</span>
          <span className="text-[10px] text-blue-600 font-semibold">Booked at {orgName}</span>
        </div>

        <div className="bg-white border border-slate-200/90 p-4 rounded-3xl shadow-2xs">
          <span className="text-[11px] text-slate-500 block font-bold uppercase">Total Bookings</span>
          <span className="text-2xl font-black text-slate-900 mt-1 block">{appointments.length}</span>
          <span className="text-[10px] text-emerald-600 font-semibold">Synchronized</span>
        </div>

        <div className="bg-white border border-slate-200/90 p-4 rounded-3xl shadow-2xs">
          <span className="text-[11px] text-slate-500 block font-bold uppercase">Completed Visits</span>
          <span className="text-2xl font-black text-emerald-700 mt-1 block">
            {appointments.filter(a => a.status === 'Completed').length}
          </span>
          <span className="text-[10px] text-slate-400 font-semibold">Fulfilled</span>
        </div>

        <div className="bg-white border border-slate-200/90 p-4 rounded-3xl shadow-2xs">
          <span className="text-[11px] text-slate-500 block font-bold uppercase">Active / Pending</span>
          <span className="text-2xl font-black text-amber-600 mt-1 block">
            {appointments.filter(a => ['Pending', 'Confirmed', 'Waiting', 'Checked In', 'In Consultation'].includes(a.status)).length}
          </span>
          <span className="text-[10px] text-slate-400 font-semibold">In Pipeline</span>
        </div>
      </div>

      {/* Search, Filters & Sort Toolbar */}
      <div className="bg-white p-4 rounded-3xl border border-slate-200/90 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          {/* Search by Name, ID, Phone */}
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by patient name, ID, or phone..."
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
          </div>

          {/* Filter by Registration Date */}
          <div>
            <input
              type="date"
              value={regDateFilter}
              onChange={(e) => setRegDateFilter(e.target.value)}
              title="Filter by registration date"
              className="w-full px-3 py-2 border border-slate-200 rounded-xl font-medium text-slate-700 bg-white"
            />
          </div>

          {/* Filter by Status */}
          <div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl font-semibold text-slate-700 bg-white"
            >
              <option value="All">All Statuses</option>
              <option value="Confirmed">Confirmed</option>
              <option value="Pending">Pending</option>
              <option value="Waiting">Waiting</option>
              <option value="In Consultation">In Consultation</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>

          {/* Filter by Doctor */}
          <div>
            <select
              value={doctorFilter}
              onChange={(e) => setDoctorFilter(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl font-semibold text-slate-700 bg-white"
            >
              <option value="All">All Doctors</option>
              {uniqueDoctorNames.map(dn => (
                <option key={dn} value={dn}>{dn}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <span className="text-slate-500 font-medium">
            Showing <strong>{totalItems}</strong> patient{totalItems === 1 ? '' : 's'}
          </span>

          <div className="flex items-center gap-2">
            {(searchTerm || regDateFilter || statusFilter !== 'All' || doctorFilter !== 'All') && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setRegDateFilter('');
                  setStatusFilter('All');
                  setDoctorFilter('All');
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px]"
              >
                Reset Filters
              </button>
            )}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3 py-1.5 border border-slate-200 rounded-xl font-bold text-slate-700 bg-white text-[11px]"
            >
              <option value="date-desc">Newest First</option>
              <option value="date-asc">Oldest First</option>
              <option value="name-asc">Name (A - Z)</option>
              <option value="name-desc">Name (Z - A)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Patient Directory Table (Desktop/Tablet) + Cards (Mobile) */}
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xs overflow-hidden">
        {paginatedPatients.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Users className="w-10 h-10 text-slate-300 mx-auto" />
            <h4 className="text-sm font-bold text-slate-800">No patient records found</h4>
            <p className="text-xs text-slate-400">Try adjusting your search criteria or resetting filters.</p>
          </div>
        ) : (
          <>
            {/* Mobile Card Layout (< md) */}
            <div className="md:hidden divide-y divide-slate-100">
              {paginatedPatients.map((patient) => (
                <div key={patient.patient_id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {patient.profile_photo_url ? (
                        <img src={patient.profile_photo_url} alt={patient.name} className="w-10 h-10 rounded-xl object-cover shrink-0" />
                      ) : (
                        <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 font-black text-xs flex items-center justify-center shrink-0">
                          {getInitials(patient.name)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-extrabold text-sm text-slate-900 truncate">{patient.name}</p>
                        <p className="font-mono text-[11px] font-bold text-blue-600">{patient.patient_id}</p>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0">
                      {patient.appointment_status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                    <span>Phone: <strong>{patient.phone || 'N/A'}</strong></span>
                    <span>Total Appts: <strong>{patient.total_visits}</strong></span>
                    <span>Latest: <strong>{patient.last_visit || 'N/A'}</strong></span>
                    <span>Reg: <strong>{patient.registration_date}</strong></span>
                  </div>

                  <button
                    onClick={() => handleOpenPatientDetails(patient.patient_id)}
                    className="w-full py-2 rounded-xl border border-slate-200 hover:bg-blue-50 text-blue-700 font-bold text-xs flex items-center justify-center gap-1.5"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View Details</span>
                  </button>
                </div>
              ))}
            </div>

            {/* Desktop/Tablet Table Layout (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-4">Patient ID</th>
                    <th className="py-3 px-4">Patient</th>
                    <th className="py-3 px-4">Contact</th>
                    <th className="py-3 px-4">Age / Gender</th>
                    <th className="py-3 px-4">Reg Date</th>
                    <th className="py-3 px-4">Total Appts</th>
                    <th className="py-3 px-4">Latest Appt</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedPatients.map((patient) => (
                    <tr key={patient.patient_id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4 font-mono font-bold text-blue-600 whitespace-nowrap">
                        {patient.patient_id}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          {patient.profile_photo_url ? (
                            <img src={patient.profile_photo_url} alt={patient.name} className="w-8 h-8 rounded-xl object-cover shrink-0" />
                          ) : (
                            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 font-black text-[11px] flex items-center justify-center shrink-0">
                              {getInitials(patient.name)}
                            </div>
                          )}
                          <span className="font-extrabold text-slate-900 text-xs">{patient.name}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-700 whitespace-nowrap">
                        {patient.phone || '—'}
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {patient.age ? `${patient.age} Yrs` : '—'} {patient.gender ? `• ${patient.gender}` : ''}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {patient.registration_date}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900">
                        {patient.total_visits}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        {patient.last_visit || '—'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                          patient.appointment_status === 'Completed'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : patient.appointment_status === 'In Consultation'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : patient.appointment_status === 'Cancelled'
                            ? 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                        }`}>
                          {patient.appointment_status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          onClick={() => handleOpenPatientDetails(patient.patient_id)}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 text-slate-700 font-bold text-xs transition inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Details</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {totalItems > 0 && (
          <Pagination
            totalItems={totalItems}
            pageSize={pageSize}
            currentPage={currentPage}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
          />
        )}
      </div>
    </div>
  );
};

export default PatientsTab;
