import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { workshopService } from '../../services/workshopService';
import { useToast } from '../../context/ToastContext';
import StatusBadge from '../../components/common/StatusBadge';
import ConfirmationModal from '../../components/common/ConfirmationModal';
import { formatINR } from '../../utils/currency';
import { 
  ClipboardCheck, 
  CalendarClock, 
  Sliders, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  Wrench, 
  Car, 
  User, 
  ArrowRight, 
  Check, 
  X, 
  PlusCircle,
  FileSpreadsheet,
  ChevronRight
} from 'lucide-react';

export default function StaffDashboard() {
  const { addToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Reject modal state
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejecting, setRejecting] = useState(false);

  const fetchDashboardData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await workshopService.getDashboard();
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load operational dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const handleAccept = async (bookingId) => {
    try {
      await workshopService.acceptBooking(bookingId);
      addToast('Booking accepted and confirmed.', 'success');
      fetchDashboardData();
    } catch (err) {
      addToast(err.message || 'Failed to accept booking.', 'error');
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectionReason.trim()) {
      addToast('Rejection reason is mandatory.', 'error');
      return;
    }

    setRejecting(true);
    try {
      await workshopService.rejectBooking(selectedBooking.id, rejectionReason.trim());
      addToast('Booking rejected. Slot and capacity released.', 'success');
      setRejectModalOpen(false);
      setSelectedBooking(null);
      setRejectionReason('');
      fetchDashboardData();
    } catch (err) {
      addToast(err.message || 'Failed to reject booking.', 'error');
    } finally {
      setRejecting(false);
    }
  };

  const openRejectModal = (booking) => {
    setSelectedBooking(booking);
    setRejectionReason('');
    setRejectModalOpen(true);
  };

  if (loading) {
    return (
      <div className="py-24 text-center bg-white rounded-2xl border border-slate-200">
        <div className="text-sm font-semibold text-slate-500">Loading workshop operations data...</div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center justify-between">
        <div className="flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
          <span>{error || 'Unable to retrieve dashboard metrics.'}</span>
        </div>
        <button
          onClick={fetchDashboardData}
          className="px-3.5 py-1.5 rounded-xl bg-white border border-rose-300 text-rose-700 hover:bg-rose-100 text-xs font-semibold transition"
        >
          Retry
        </button>
      </div>
    );
  }

  const metrics = data.metrics || {
    pending_requests: data.stats?.pending_bookings || 0,
    confirmed_appointments: data.stats?.confirmed_bookings || 0,
    vehicles_in_service: data.stats?.active_jobs || 0,
    completed_jobs: data.stats?.completed_jobs || 0,
  };
  const pending_bookings = data.pending_bookings || [];
  const active_job_cards = data.active_job_cards || data.active_jobs || [];
  const upcoming_appointments = data.upcoming_appointments || [];

  return (
    <div className="space-y-6">
      {/* Floor Overview Header */}
      <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold mb-2">
            <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
            <span>Workshop Operations Desk</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Floor Management & Queue
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Real-time workshop intake, bay allocation, active technician job cards, and slot capacities.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/queue"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition"
          >
            <ClipboardCheck className="w-4 h-4" />
            <span>Full Booking Queue ({pending_bookings.length})</span>
          </Link>
          <Link
            to="/job-cards"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold border border-slate-300 shadow-sm transition"
          >
            <Wrench className="w-4 h-4 text-slate-500" />
            <span>Active Job Cards</span>
          </Link>
        </div>
      </div>

      {/* 4 Key Operations Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Pending Requests</span>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <ClipboardCheck className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 mt-3 tracking-tight">
            {metrics.pending_requests}
          </div>
          <div className="text-xs text-amber-600 font-semibold mt-1">Requires staff review</div>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Confirmed Bookings</span>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <CalendarClock className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 mt-3 tracking-tight">
            {metrics.confirmed_appointments}
          </div>
          <div className="text-xs text-blue-600 font-semibold mt-1">Awaiting vehicle intake</div>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">In Workshop Bays</span>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Sliders className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 mt-3 tracking-tight">
            {metrics.vehicles_in_service}
          </div>
          <div className="text-xs text-indigo-600 font-semibold mt-1">Active repair stages</div>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Completed Jobs</span>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 mt-3 tracking-tight">
            {metrics.completed_jobs}
          </div>
          <div className="text-xs text-emerald-600 font-semibold mt-1">Ready for invoice/release</div>
        </div>
      </div>

      {/* Today's Bay & Slot Utilization Widget */}
      {data.slot_utilization && data.slot_utilization.length > 0 && (
        <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-bold text-slate-900">Today's Workshop Bay & Slot Capacity Utilization</h2>
            </div>
            <span className="text-[11px] font-semibold text-slate-500">
              Capacity: {data.workshop_slot_capacity || 3} concurrent vehicles per slot
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3.5">
            {data.slot_utilization.map((s) => {
              const isFull = s.available === 0;
              return (
                <div key={s.slot} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-slate-800">{s.slot}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      isFull 
                        ? 'bg-rose-50 text-rose-700 border border-rose-200' 
                        : s.booked > 0 
                        ? 'bg-amber-50 text-amber-700 border border-amber-200' 
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}>
                      {isFull ? 'FULL' : `${s.available} bays free`}
                    </span>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                    <div 
                      className={`h-full rounded-full transition-all duration-300 ${
                        isFull ? 'bg-rose-600' : s.booked > 0 ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${s.percentage}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium pt-0.5">
                    <span>{s.booked} of {s.capacity} Booked</span>
                    <span>{s.percentage}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Floor Grid: Pending Intake vs Active Floor Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending Intake Approval Queue */}
        <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-amber-600" />
              <h2 className="text-base font-bold text-slate-900">Incoming Booking Requests</h2>
            </div>
            <Link to="/queue" className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1">
              <span>View All</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {pending_bookings.length === 0 ? (
            <div className="py-12 text-center border-2 border-dashed border-slate-200 rounded-xl p-4">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-800">Booking queue is clear</p>
              <p className="text-[11px] text-slate-400 mt-0.5">All customer requests have been processed.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {pending_bookings.slice(0, 4).map((b) => (
                <div
                  key={b.id}
                  className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-slate-300 transition space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900 bg-white px-2.5 py-0.5 rounded border border-slate-200">
                          {b.booking_number}
                        </span>
                        <StatusBadge status={b.status} />
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 mt-1.5 flex items-center gap-1.5">
                        <Car className="w-3.5 h-3.5 text-slate-400" />
                        <span>{b.vehicle_details}</span>
                      </h4>
                      <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                        <User className="w-3 h-3 text-slate-400" />
                        <span>Customer: {b.customer_name}</span>
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-xs font-bold text-slate-900 block">
                        {formatINR(b.estimated_cost)}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {b.scheduled_date} ({b.scheduled_slot})
                      </span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/60 flex items-center justify-end gap-2">
                    <button
                      onClick={() => openRejectModal(b)}
                      className="px-3 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-semibold transition"
                    >
                      Reject
                    </button>
                    <button
                      onClick={() => handleAccept(b.id)}
                      className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs transition"
                    >
                      Accept Booking
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Active Technician Job Cards Floor */}
        <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900">Active Workshop Floor Cards</h2>
            </div>
            <Link to="/job-cards" className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1">
              <span>All Cards</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {active_job_cards.length === 0 ? (
            <div className="py-12 text-center border-2 border-dashed border-slate-200 rounded-xl p-4">
              <Sliders className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-800">No active job cards</p>
              <p className="text-[11px] text-slate-400 mt-0.5">Accept confirmed bookings to initialize repair job cards.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {active_job_cards.slice(0, 4).map((jc) => (
                <div
                  key={jc.id}
                  className="p-4 rounded-xl border border-slate-200/80 bg-white hover:border-slate-300 transition flex items-center justify-between gap-3 shadow-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2.5 py-0.5 rounded border border-slate-200">
                        {jc.job_card_number}
                      </span>
                      <StatusBadge status={jc.status} />
                    </div>

                    <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Car className="w-3.5 h-3.5 text-slate-400" />
                      <span>{jc.vehicle_plate}</span>
                    </div>

                    <div className="text-xs text-slate-500 flex items-center gap-2">
                      <User className="w-3 h-3 text-slate-400" />
                      <span>Mechanic: <strong className="text-slate-800">{jc.mechanic_name || 'Unassigned'}</strong></span>
                    </div>
                  </div>

                  <Link
                    to={`/job-cards/${jc.id}`}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold transition shrink-0"
                  >
                    <span>Workbench</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Upcoming Confirmed Appointments Section */}
      <div className="p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-blue-600" />
          <h2 className="text-base font-bold text-slate-900">Upcoming Confirmed Appointments</h2>
        </div>

        {upcoming_appointments.length === 0 ? (
          <p className="text-xs text-slate-400 italic py-4">No upcoming confirmed appointments scheduled.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {upcoming_appointments.map((a) => (
              <div key={a.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-slate-800 bg-white px-2 py-0.5 rounded border border-slate-200">
                    {a.booking_number}
                  </span>
                  <span className="text-xs font-bold text-blue-600">{a.scheduled_slot}</span>
                </div>
                <div className="text-sm font-bold text-slate-900">{a.vehicle_details}</div>
                <div className="text-xs text-slate-500 flex items-center justify-between">
                  <span>Customer: {a.customer_name}</span>
                  <span className="font-semibold text-slate-700">{a.scheduled_date}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Rejection Modal with Mandatory Reason */}
      {rejectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-2 mb-3 text-rose-600">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <h3 className="text-base font-bold text-slate-900">Reject Booking #{selectedBooking?.booking_number}</h3>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Rejecting this booking will immediately release the vehicle constraint and slot capacity back to the workshop calendar. A reason is mandatory.
            </p>

            <form onSubmit={handleRejectSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Rejection Reason *
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="e.g. Workshop full capacity due to emergency repairs, parts unavailable..."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="w-full p-3 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-transparent transition"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:text-slate-800 text-xs font-semibold transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={rejecting}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition disabled:opacity-50"
                >
                  {rejecting ? 'Rejecting...' : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
