import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import {
  Building2,
  MapPin,
  Award,
  Clock,
  Calendar,
  ChevronLeft,
  Search,
  AlertCircle,
  CheckCircle2,
  ArrowRight
} from 'lucide-react';

const TIME_SLOTS = [
  '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM',
  '11:30 AM', '12:00 PM', '02:30 PM', '04:00 PM',
  '04:30 PM', '05:00 PM', '05:30 PM'
];

export const SpecialtyDoctorsPage = () => {
  const { specialty } = useParams();
  const navigate = useNavigate();
  const decodedSpecialty = decodeURIComponent(specialty || 'General');

  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTime, setSelectedTime] = useState('');
  const [doctors, setDoctors] = useState([]);
  const [organizationsMap, setOrganizationsMap] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [filterText, setFilterText] = useState('');

  // Next 7 days date options
  const dateOptions = useMemo(() => {
    const list = [];
    const today = new Date();
    for (let i = 0; i < 7; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      const iso = d.toISOString().split('T')[0];
      const label = i === 0
        ? `Today (${d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })})`
        : d.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' });
      list.push({ iso, label });
    }
    return list;
  }, []);

  useEffect(() => {
    Promise.all([
      api.getHospitals().catch(() => []),
      api.getClinics().catch(() => [])
    ]).then(([hospList, clinicList]) => {
      const orgMap = {};
      [...(Array.isArray(hospList) ? hospList : []), ...(Array.isArray(clinicList) ? clinicList : [])].forEach((org) => {
        if (org && org.id) orgMap[org.id] = org;
      });
      setOrganizationsMap(orgMap);
    });
  }, []);

  useEffect(() => {
    if (!selectedDate || !selectedTime) {
      setDoctors([]);
      return;
    }
    setLoading(true);
    setError(null);
    api.getAvailableDoctorsAt({
      specialty: decodedSpecialty,
      date: selectedDate,
      time: selectedTime
    })
      .then((res) => {
        setDoctors(Array.isArray(res) ? res : []);
      })
      .catch((err) => setError(err.message || 'Failed to load available specialists.'))
      .finally(() => setLoading(false));
  }, [decodedSpecialty, selectedDate, selectedTime]);

  // Group available doctors under each relevant Hospital / Clinic (Hospital-First Discovery)
  const hospitalGroups = useMemo(() => {
    const q = filterText.toLowerCase().trim();
    const groups = new Map();

    doctors.forEach((doc) => {
      const orgId = doc.organization_id || 'hosp-001';
      const org = organizationsMap[orgId] || {
        id: orgId,
        name: doc.organization_name || 'Verified Healthcare Facility',
        area: doc.organization_area || doc.area || 'Hyderabad',
        address: doc.organization_address || doc.address || 'Hyderabad, Telangana'
      };

      const matchesFilter = !q ||
        String(org.name || '').toLowerCase().includes(q) ||
        String(org.area || '').toLowerCase().includes(q) ||
        String(doc.name || '').toLowerCase().includes(q) ||
        String(doc.specialization || '').toLowerCase().includes(q) ||
        String(doc.qualification || doc.qualifications || '').toLowerCase().includes(q);

      if (!matchesFilter) return;

      if (!groups.has(orgId)) {
        groups.set(orgId, { org, doctors: [] });
      }
      groups.get(orgId).doctors.push({
        ...doc,
        hospital_specific_days: doc.available_days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        hospital_specific_hours: doc.consultation_hours || doc.working_hours || '09:30 AM - 05:30 PM'
      });
    });

    return Array.from(groups.values());
  }, [doctors, organizationsMap, filterText]);

  return (
    <div className="p-4 sm:p-5 max-w-2xl mx-auto space-y-5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-blue-600 transition"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-extrabold uppercase tracking-wider">
          {decodedSpecialty} • Date &amp; Time First
        </span>
      </div>

      {/* Step 1 & Step 2: Select Date First, Then Preferred Time */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-2xs space-y-4">
        <div>
          <h1 className="text-lg sm:text-xl font-black text-slate-900">
            {decodedSpecialty} — Check Availability
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Select your preferred appointment date and time slot first to view available doctors.
          </p>
        </div>

        {/* Step 1: Appointment Date */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-blue-600" />
              <span>1. Select Appointment Date</span>
            </span>
            <input
              type="date"
              min={new Date().toISOString().split('T')[0]}
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setSelectedTime('');
              }}
              className="text-xs px-2.5 py-1 border border-slate-200 rounded-xl font-semibold text-slate-700"
            />
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {dateOptions.map((d) => (
              <button
                key={d.iso}
                type="button"
                onClick={() => {
                  setSelectedDate(d.iso);
                  setSelectedTime('');
                }}
                className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition ${
                  selectedDate === d.iso
                    ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        {/* Step 2: Preferred Time Slot (shown once Date is selected) */}
        {selectedDate && (
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <span className="text-xs font-black text-slate-800 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-teal-600" />
              <span>2. Select Preferred Time Slot</span>
            </span>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {TIME_SLOTS.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setSelectedTime(slot)}
                  className={`py-2 px-2.5 rounded-xl text-xs font-bold border transition text-center ${
                    selectedTime === slot
                      ? 'bg-teal-600 text-white border-teal-700 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-teal-50 hover:border-teal-300'
                  }`}
                >
                  {slot}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Filter box shown only after Date & Time selected */}
        {selectedDate && selectedTime && (
          <div className="relative flex items-center pt-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder={`Filter available ${decodedSpecialty} doctors or hospitals...`}
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        )}
      </div>

      {/* Prompt before Date & Time are both chosen */}
      {(!selectedDate || !selectedTime) ? (
        <div className="bg-blue-50/60 rounded-3xl p-7 text-center border border-blue-200/80 space-y-2">
          <Calendar className="w-8 h-8 text-blue-600 mx-auto" />
          <h3 className="text-sm font-black text-slate-900">
            {!selectedDate ? 'Select an Appointment Date Above' : 'Now Select Your Preferred Time Slot'}
          </h3>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            Doctors available for {decodedSpecialty} will be displayed once you choose both your preferred date and time slot.
          </p>
        </div>
      ) : loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="bg-white rounded-3xl p-5 border border-slate-200 animate-pulse space-y-3">
              <div className="h-4 w-48 bg-slate-200 rounded" />
              <div className="h-14 w-full bg-slate-100 rounded-2xl" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-white rounded-3xl p-8 text-center border border-rose-200 space-y-2">
          <AlertCircle className="w-9 h-9 text-rose-500 mx-auto" />
          <h3 className="text-sm font-bold text-slate-800">Unable to load available doctors</h3>
          <p className="text-xs text-slate-500">{error}</p>
        </div>
      ) : hospitalGroups.length === 0 ? (
        <div className="bg-white rounded-3xl p-8 text-center border border-slate-200/80 space-y-2">
          <Clock className="w-9 h-9 text-slate-300 mx-auto" />
          <h3 className="text-sm font-bold text-slate-800">
            No {decodedSpecialty} doctors available at {selectedTime} on {selectedDate}
          </h3>
          <p className="text-xs text-slate-500">
            Try selecting another time slot or date above.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-xs font-bold text-slate-600 px-1">
            Showing {doctors.length} available {decodedSpecialty} specialist{doctors.length === 1 ? '' : 's'} for{' '}
            <span className="text-blue-700">{selectedDate} • {selectedTime}</span>
          </p>

          {hospitalGroups.map(({ org, doctors: orgDoctors }) => (
            <div
              key={org.id}
              className="bg-white rounded-3xl border border-slate-200/80 shadow-2xs overflow-hidden"
            >
              {/* 1 & 2. Hospital Name, Location & Address First */}
              <div className="px-5 py-4 bg-gradient-to-r from-blue-50/80 to-indigo-50/50 border-b border-slate-200/80 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
                    <h2 className="text-sm sm:text-base font-black text-slate-900 truncate">
                      {org.name}
                    </h2>
                  </div>
                  <p className="text-[11px] text-slate-600 flex items-center gap-1 mt-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{org.address || `${org.area || 'Hyderabad'}, Telangana`}</span>
                  </p>
                </div>
                <Link
                  to={String(org.id).startsWith('clinic') ? `/clinics/${org.id}` : `/hospitals/${org.id}`}
                  className="text-[11px] font-bold text-blue-600 hover:text-blue-700 shrink-0 whitespace-nowrap"
                >
                  View Facility
                </Link>
              </div>

              {/* Doctors under this Hospital */}
              <div className="divide-y divide-slate-100">
                {orgDoctors.map((doc) => {
                  const photo = doc.profile_photo_url || doc.photo_url;
                  const initials = (doc.name || 'DR')
                    .replace(/^Dr\.?\s*/i, '')
                    .split(' ')
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((s) => s[0]?.toUpperCase())
                    .join('') || 'DR';

                  return (
                    <div key={`${org.id}-${doc.id}`} className="p-4 sm:p-5 space-y-3">
                      <div className="flex items-start gap-3.5">
                        {photo ? (
                          <img
                            src={photo}
                            alt={doc.name}
                            className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-blue-600 to-teal-500 text-white font-black text-base flex items-center justify-center shrink-0">
                            {initials}
                          </div>
                        )}

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-sm font-extrabold text-slate-900">{doc.name}</h3>
                              {doc.hospital_doctor_id && (
                                <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                                  {doc.hospital_doctor_id}
                                </span>
                              )}
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Available at {selectedTime}
                            </span>
                          </div>

                          <p className="text-xs font-bold text-blue-600">
                            {doc.specialization || decodedSpecialty} • {doc.qualification || doc.qualifications || 'MBBS, MD'}
                          </p>

                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 pt-0.5">
                            <span className="flex items-center gap-1">
                              <Award className="w-3.5 h-3.5 text-amber-500" />
                              <strong>{doc.experience_years || 5} Years</strong> Exp
                            </span>
                          </div>

                          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-[11px] text-slate-700 space-y-0.5 mt-1.5">
                            <div className="flex items-center gap-1.5 font-semibold">
                              <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                              <span>Days: {Array.isArray(doc.hospital_specific_days) ? doc.hospital_specific_days.join(', ') : doc.hospital_specific_days}</span>
                            </div>
                            <div className="flex items-center gap-1.5 text-slate-600">
                              <Clock className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                              <span>Timings: {doc.hospital_specific_hours}</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        <Link
                          to={`/doctors/${doc.id}?orgId=${encodeURIComponent(org.id)}`}
                          className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs transition"
                        >
                          View Profile
                        </Link>
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              `/book-opd?doctorId=${encodeURIComponent(doc.id)}&orgId=${encodeURIComponent(org.id)}&date=${encodeURIComponent(selectedDate)}&time=${encodeURIComponent(selectedTime)}`
                            )
                          }
                          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-2xs transition flex items-center gap-1.5"
                        >
                          <span>Book Appointment</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default SpecialtyDoctorsPage;
