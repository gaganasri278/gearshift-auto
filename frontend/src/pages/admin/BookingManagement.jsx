import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { adminService } from '../../services/adminService';
import { useToast } from '../../context/ToastContext';
import StatusBadge from '../../components/common/StatusBadge';
import ConfirmationModal from '../../components/common/ConfirmationModal';
import { formatINR } from '../../utils/currency';
import { 
  CalendarClock, 
  Search, 
  Filter, 
  Car, 
  Clock, 
  XCircle, 
  CheckCircle2, 
  Activity, 
  Eye, 
  Calendar,
  AlertCircle,
  X,
  ChevronLeft,
  ChevronRight,
  ShieldAlert
} from 'lucide-react';

export default function BookingManagement() {
  const { addToast } = useToast();
  const [bookings, setBookings] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, per_page: 10, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');

  // Status Action Modal State
  const [targetActionBooking, setTargetActionBooking] = useState(null); // { booking, action: 'accept' | 'reject' | 'cancel' }
  const [actionReason, setActionReason] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  const fetchBookings = async (page = 1) => {
    setLoading(true);
    try {
      const res = await adminService.getBookings({
        page,
        per_page: 10,
        search,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        date: dateFilter || undefined
      });
      setBookings(res.data || []);
      setPagination(res.pagination || { page: 1, per_page: 10, total: 0, total_pages: 1 });
    } catch (err) {
      addToast(err.message || 'Failed to retrieve workshop bookings.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookings(1);
  }, [search, statusFilter, dateFilter]);

  const handleExecuteAction = async () => {
    if (!targetActionBooking) return;
    const { booking, action } = targetActionBooking;

    if (action === 'reject' && !actionReason.trim()) {
      addToast('A rejection reason is mandatory.', 'error');
      return;
    }

    setSubmittingAction(true);
    try {
      let targetStatus = 'confirmed';
      if (action === 'reject') targetStatus = 'rejected';
      else if (action === 'cancel') targetStatus = 'cancelled';

      await adminService.updateBookingStatus(booking.id, targetStatus, actionReason);
      addToast(`Booking #${booking.booking_number} updated to ${targetStatus}.`, 'success');
      setTargetActionBooking(null);
      setActionReason('');
      fetchBookings(pagination.page);
    } catch (err) {
      addToast(err.message || 'Failed to update booking status.', 'error');
    } finally {
      setSubmittingAction(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-50 border border-purple-200 text-purple-700 text-xs font-semibold mb-2">
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Master Booking Registry</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Workshop Appointments & Bookings
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Global repository of customer service bookings, bay slot assignments, and status overrides.
          </p>
        </div>

        <div className="px-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 font-medium self-start sm:self-auto">
          Total Appointments: <span className="font-bold text-slate-900">{pagination.total}</span>
        </div>
      </div>

      {/* Toolbar: Search, Date & Status Filters */}
      <div className="p-4 rounded-xl bg-white border border-slate-200/80 shadow-sm flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto flex-1">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
            <input
              type="text"
              placeholder="Search booking #, car, or customer..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
            />
          </div>

          <div className="relative w-full sm:w-44">
            <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
            />
          </div>
          {dateFilter && (
            <button
              onClick={() => setDateFilter('')}
              className="text-xs text-slate-500 hover:text-slate-800 font-semibold"
            >
              Clear Date
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
          {['all', 'pending', 'confirmed', 'in_progress', 'completed', 'cancelled', 'rejected'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize shrink-0 transition ${
                statusFilter === st
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === 'all' ? 'All' : st.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Bookings Master Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-20 text-center text-xs text-slate-400">Loading workshop appointments...</div>
        ) : bookings.length === 0 ? (
          <div className="py-16 text-center p-8">
            <CalendarClock className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-sm font-bold text-slate-800">No appointments found</h3>
            <p className="text-xs text-slate-500 mt-1">No bookings match the current search or status criteria.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Booking Ref</th>
                  <th className="py-3 px-4">Customer Info</th>
                  <th className="py-3 px-4">Vehicle Details</th>
                  <th className="py-3 px-4">Scheduled Slot</th>
                  <th className="py-3 px-4">Est. Cost</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/60 transition">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                      {b.booking_number}
                      {b.job_card_id && (
                        <span className="block text-[10px] text-emerald-600 font-mono">JC #{b.job_card_id}</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-bold text-slate-800 block">{b.customer_name || 'Customer'}</span>
                      <span className="text-[11px] text-slate-500 block">{b.customer_phone || b.customer_email || '—'}</span>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-800">
                      {b.vehicle_details || `Vehicle #${b.vehicle_id}`}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      <span className="font-semibold text-slate-900 block">{b.scheduled_date}</span>
                      <span className="text-[11px] text-slate-500">{b.scheduled_slot}</span>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-900 font-mono">
                      {formatINR(b.estimated_cost || 0)}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={b.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <Link
                        to={`/track/${b.id}`}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold transition"
                      >
                        Track
                      </Link>

                      {b.status === 'pending' && (
                        <>
                          <button
                            onClick={() => setTargetActionBooking({ booking: b, action: 'accept' })}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 font-semibold transition"
                          >
                            Accept
                          </button>
                          <button
                            onClick={() => setTargetActionBooking({ booking: b, action: 'reject' })}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 font-semibold transition"
                          >
                            Reject
                          </button>
                        </>
                      )}

                      {['pending', 'confirmed'].includes(b.status) && (
                        <button
                          onClick={() => setTargetActionBooking({ booking: b, action: 'cancel' })}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold transition"
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {pagination.total_pages > 1 && (
          <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>
              Showing page {pagination.page} of {pagination.total_pages} ({pagination.total} total)
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={pagination.page <= 1}
                onClick={() => fetchBookings(pagination.page - 1)}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={pagination.page >= pagination.total_pages}
                onClick={() => fetchBookings(pagination.page + 1)}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Admin Action Modal (Accept, Reject with Reason, Cancel) */}
      {targetActionBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <h3 className="text-sm font-bold text-slate-900 capitalize">
                {targetActionBooking.action === 'accept' && 'Accept Appointment Request'}
                {targetActionBooking.action === 'reject' && 'Reject Booking Request'}
                {targetActionBooking.action === 'cancel' && 'Administrator Booking Cancellation'}
              </h3>
              <button
                onClick={() => setTargetActionBooking(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="font-mono text-xs font-bold text-slate-900 block">
                  #{targetActionBooking.booking.booking_number}
                </span>
                <span className="text-slate-700 font-semibold block mt-1">
                  {targetActionBooking.booking.customer_name} &bull; {targetActionBooking.booking.vehicle_details}
                </span>
                <span className="text-[11px] text-slate-500 block">
                  Scheduled {targetActionBooking.booking.scheduled_date} at {targetActionBooking.booking.scheduled_slot}
                </span>
              </div>

              {targetActionBooking.action !== 'accept' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {targetActionBooking.action === 'reject' ? 'Mandatory Rejection Reason *' : 'Cancellation Reason (Optional)'}
                  </label>
                  <textarea
                    rows={3}
                    required={targetActionBooking.action === 'reject'}
                    placeholder={targetActionBooking.action === 'reject' ? 'Explain why the appointment cannot be accepted...' : 'Reason for administrative cancellation...'}
                    value={actionReason}
                    onChange={(e) => setActionReason(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  />
                </div>
              )}

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setTargetActionBooking(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:text-slate-800 font-semibold transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleExecuteAction}
                  disabled={submittingAction}
                  className={`px-5 py-2 rounded-xl text-white font-bold shadow-xs transition disabled:opacity-50 ${
                    targetActionBooking.action === 'accept'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {submittingAction ? 'Processing...' : targetActionBooking.action === 'accept' ? 'Confirm Acceptance' : 'Confirm Action'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
