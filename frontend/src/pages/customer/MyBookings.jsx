import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { bookingService } from '../../services/bookingService';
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
  Eye, 
  AlertCircle,
  FileText,
  Calendar,
  Activity,
  Plus,
  RotateCcw
} from 'lucide-react';

export default function MyBookings() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [cancelModalBooking, setCancelModalBooking] = useState(null);
  const [cancellationReasonInput, setCancellationReasonInput] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const { addToast } = useToast();

  const fetchBookings = async () => {
    setLoading(true);
    try {
      const res = await bookingService.list();
      setBookings(res.data || []);
    } catch (err) {
      addToast(err.message || 'Failed to fetch bookings', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookings();
  }, []);

  const handleCancelBooking = async () => {
    if (!cancelModalBooking) return;
    setCancelling(true);
    try {
      await bookingService.cancel(cancelModalBooking.id, cancellationReasonInput.trim() || 'Customer requested cancellation.');
      addToast(`Booking #${cancelModalBooking.booking_number} cancelled.`, 'success');
      setCancelModalBooking(null);
      setCancellationReasonInput('');
      fetchBookings();
    } catch (err) {
      addToast(err.message || 'Failed to cancel booking.', 'error');
      setCancelModalBooking(null);
    } finally {
      setCancelling(false);
    }
  };

  // Filter and search
  const filteredBookings = bookings.filter((b) => {
    const matchesStatus = statusFilter === 'all' || b.status === statusFilter;
    const matchesSearch =
      !searchQuery ||
      b.booking_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (b.vehicle_details && b.vehicle_details.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold mb-2">
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Appointment Registry</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Service Bookings
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Review your upcoming, active, and past workshop service appointments.
          </p>
        </div>

        <Link
          to="/book"
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition active:scale-[0.98] self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Book New Service</span>
        </Link>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="p-4 rounded-xl bg-white border border-slate-200/80 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
          <input
            type="text"
            placeholder="Search booking # or car..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {['all', 'pending', 'confirmed', 'in_progress', 'completed', 'cancelled'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition shrink-0 capitalize ${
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

      {/* Bookings List */}
      {loading ? (
        <div className="py-16 text-center text-sm text-slate-400 bg-white rounded-2xl border border-slate-200">
          Loading booking history...
        </div>
      ) : filteredBookings.length === 0 ? (
        <div className="py-16 text-center bg-white rounded-2xl border-2 border-dashed border-slate-200 p-8">
          <CalendarClock className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-900">No bookings found</h3>
          <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
            {searchQuery || statusFilter !== 'all'
              ? 'No appointments matched your search or status filter.'
              : 'You have not booked any workshop services yet.'}
          </p>
          <Link
            to="/book"
            className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition"
          >
            <span>Book Appointment</span>
          </Link>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredBookings.map((b) => {
            const canCancel = ['pending', 'confirmed'].includes(b.status);
            return (
              <div
                key={b.id}
                className="p-5 rounded-2xl bg-white border border-slate-200/80 hover:border-slate-300 shadow-sm transition flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2.5 py-0.5 rounded border border-slate-200">
                      {b.booking_number}
                    </span>
                    <StatusBadge status={b.status} />
                  </div>

                  <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Car className="w-4 h-4 text-slate-400" />
                    <span>{b.vehicle_details || `Vehicle #${b.vehicle_id}`}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      {b.scheduled_date} ({b.scheduled_slot})
                    </span>
                    <span>•</span>
                    <span className="font-semibold text-slate-800">
                      Est. Cost: {formatINR(b.estimated_cost || 0)}
                    </span>
                    {b.cancellation_reason && (
                      <>
                        <span>•</span>
                        <span className="text-rose-600">Reason: {b.cancellation_reason}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2.5 self-end md:self-center">
                  <Link
                    to={`/track/${b.id}`}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition"
                  >
                    <Activity className="w-4 h-4" />
                    <span>Track Live</span>
                  </Link>

                  {b.status === 'completed' && (
                    <Link
                      to={b.vehicle_id ? `/book?vehicle_id=${b.vehicle_id}` : '/book'}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Rebook</span>
                    </Link>
                  )}

                  {canCancel && (
                    <button
                      onClick={() => setCancelModalBooking(b)}
                      className="px-3 py-2 rounded-xl text-rose-600 hover:text-rose-700 hover:bg-rose-50 text-xs font-semibold transition"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Cancel Reason Modal */}
      {cancelModalBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Cancel Service Appointment</h3>
              <button
                onClick={() => setCancelModalBooking(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
              >
                &times;
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="text-slate-600">
                Are you sure you want to cancel booking <strong>#{cancelModalBooking.booking_number}</strong>? This immediately releases your reserved workshop slot.
              </p>
              <div>
                <label className="block text-slate-700 font-bold mb-1">Reason for cancellation (optional)</label>
                <textarea
                  rows="2"
                  value={cancellationReasonInput}
                  onChange={(e) => setCancellationReasonInput(e.target.value)}
                  placeholder="e.g., Plan changed, vehicle already serviced elsewhere..."
                  className="w-full p-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500 text-xs"
                />
              </div>
            </div>
            <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelModalBooking(null)}
                className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-100"
              >
                Keep Booking
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={handleCancelBooking}
                className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold shadow-sm"
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
