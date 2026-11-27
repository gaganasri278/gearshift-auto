import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { bookingService } from '../../services/bookingService';
import { workshopService } from '../../services/workshopService';
import { useToast } from '../../context/ToastContext';
import StatusBadge from '../../components/common/StatusBadge';
import { formatINR } from '../../utils/currency';
import { 
  ClipboardCheck, 
  Search, 
  Check, 
  X, 
  PlusCircle, 
  Car, 
  User, 
  Calendar, 
  Clock, 
  Wrench, 
  AlertCircle,
  FileText,
  Sliders,
  ChevronRight
} from 'lucide-react';

export default function WorkshopQueue() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [bookings, setBookings] = useState([]);
  const [mechanics, setMechanics] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Reject Modal State
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [selectedBookingForReject, setSelectedBookingForReject] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [rejecting, setRejecting] = useState(false);

  // Create Job Card Modal State
  const [createJcModalOpen, setCreateJcModalOpen] = useState(false);
  const [selectedBookingForJc, setSelectedBookingForJc] = useState(null);
  const [jcForm, setJcForm] = useState({
    odometer_reading_in: '',
    customer_complaints: '',
    diagnostic_notes: '',
    mechanic_id: ''
  });
  const [creatingJc, setCreatingJc] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [bookingsRes, mechanicsRes] = await Promise.all([
        bookingService.list(),
        workshopService.getMechanics()
      ]);
      setBookings(bookingsRes.data || []);
      setMechanics(mechanicsRes.data || []);

      const action = searchParams.get('action');
      const bookingId = searchParams.get('booking_id');
      if (action === 'create_jc' && bookingId) {
        const target = (bookingsRes.data || []).find(b => b.id === parseInt(bookingId));
        if (target) {
          openCreateJcModal(target);
        }
      }
    } catch (err) {
      addToast(err.message || 'Failed to fetch workshop queue.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleAccept = async (id) => {
    try {
      await workshopService.acceptBooking(id);
      addToast('Booking accepted successfully.', 'success');
      fetchData();
    } catch (err) {
      addToast(err.message || 'Failed to accept booking.', 'error');
    }
  };

  const openRejectModal = (b) => {
    setSelectedBookingForReject(b);
    setRejectionReason('');
    setRejectModalOpen(true);
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectionReason.trim()) {
      addToast('Rejection reason is required.', 'error');
      return;
    }
    setRejecting(true);
    try {
      await workshopService.rejectBooking(selectedBookingForReject.id, rejectionReason.trim());
      addToast('Booking rejected. Capacity released.', 'success');
      setRejectModalOpen(false);
      setSelectedBookingForReject(null);
      fetchData();
    } catch (err) {
      addToast(err.message || 'Failed to reject booking.', 'error');
    } finally {
      setRejecting(false);
    }
  };

  const openCreateJcModal = (b) => {
    setSelectedBookingForJc(b);
    setJcForm({
      odometer_reading_in: '',
      customer_complaints: b.customer_notes || '',
      diagnostic_notes: '',
      mechanic_id: mechanics.length > 0 ? mechanics[0].id : ''
    });
    setCreateJcModalOpen(true);
  };

  const handleCreateJcSubmit = async (e) => {
    e.preventDefault();
    setCreatingJc(true);
    try {
      const payload = {
        booking_id: selectedBookingForJc.id,
        odometer_reading_in: jcForm.odometer_reading_in ? parseInt(jcForm.odometer_reading_in) : null,
        customer_complaints: jcForm.customer_complaints,
        diagnostic_notes: jcForm.diagnostic_notes,
        mechanic_id: jcForm.mechanic_id ? parseInt(jcForm.mechanic_id) : null
      };
      const res = await workshopService.createJobCard(payload);
      addToast(`Job Card #${res.data.job_card_number} created!`, 'success');
      setCreateJcModalOpen(false);
      navigate(`/job-cards/${res.data.id}`);
    } catch (err) {
      addToast(err.message || 'Failed to create job card.', 'error');
    } finally {
      setCreatingJc(false);
    }
  };

  const filteredBookings = bookings.filter((b) => {
    const matchesStatus = statusFilter === 'all' || b.status === statusFilter;
    const q = searchQuery.toLowerCase();
    const matchesSearch = !q ||
      b.booking_number.toLowerCase().includes(q) ||
      (b.customer_name && b.customer_name.toLowerCase().includes(q)) ||
      (b.vehicle_details && b.vehicle_details.toLowerCase().includes(q));
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold mb-2">
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Workshop Reception Desk</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Intake & Booking Queue
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Accept incoming requests, verify slot allocations, and dispatch vehicles into repair bays.
          </p>
        </div>

        <Link
          to="/job-cards"
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold border border-slate-300 shadow-sm transition self-start sm:self-auto"
        >
          <Sliders className="w-4 h-4 text-slate-500" />
          <span>Active Floor Cards</span>
        </Link>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-xl bg-white border border-slate-200/80 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
          <input
            type="text"
            placeholder="Search booking #, customer, car..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {['all', 'pending', 'confirmed', 'in_progress', 'completed', 'rejected', 'cancelled'].map((st) => (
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

      {/* Queue Table */}
      <div className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-20 text-center text-sm text-slate-400">Loading workshop booking queue...</div>
        ) : filteredBookings.length === 0 ? (
          <div className="py-16 text-center border-2 border-dashed border-slate-200 m-6 rounded-xl p-8">
            <ClipboardCheck className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <h3 className="text-sm font-bold text-slate-900">No records found</h3>
            <p className="text-xs text-slate-500 mt-1">No bookings match the selected criteria.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-bold uppercase tracking-wider text-[10px] border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Booking Ref</th>
                  <th className="py-3 px-4">Customer & Phone</th>
                  <th className="py-3 px-4">Vehicle Details</th>
                  <th className="py-3 px-4">Scheduled Slot</th>
                  <th className="py-3 px-4">Est. Cost</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                      {b.booking_number}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-bold text-slate-900 block">{b.customer_name}</span>
                      <span className="text-slate-400 text-[11px]">{b.customer_phone || 'No phone'}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-bold text-slate-800 block">{b.vehicle_details}</span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      <span className="font-medium">{b.scheduled_date}</span>
                      <span className="block text-[11px] text-blue-600 font-semibold">{b.scheduled_slot}</span>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">
                      {formatINR(b.estimated_cost)}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={b.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {b.status === 'pending' && (
                          <>
                            <button
                              onClick={() => handleAccept(b.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold transition shadow-xs"
                              title="Accept booking"
                            >
                              Accept
                            </button>
                            <button
                              onClick={() => openRejectModal(b)}
                              className="px-2 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 font-semibold transition"
                              title="Reject booking"
                            >
                              Reject
                            </button>
                          </>
                        )}

                        {b.status === 'confirmed' && (
                          <button
                            onClick={() => openCreateJcModal(b)}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition shadow-xs"
                          >
                            <PlusCircle className="w-3.5 h-3.5" />
                            <span>Create Job Card</span>
                          </button>
                        )}

                        {b.status === 'in_progress' && b.job_card_id && (
                          <Link
                            to={`/job-cards/${b.job_card_id}`}
                            className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold transition"
                          >
                            Workbench
                          </Link>
                        )}

                        {['completed', 'cancelled', 'rejected'].includes(b.status) && (
                          <Link
                            to={`/track/${b.id}`}
                            className="px-2.5 py-1 text-slate-500 hover:text-slate-800 transition"
                          >
                            View
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Reject Modal */}
      {rejectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <h3 className="text-base font-bold text-slate-900 mb-2">
              Reject Booking #{selectedBookingForReject?.booking_number}
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              A rejection reason is mandatory. The reserved slot and capacity will be released immediately.
            </p>
            <form onSubmit={handleRejectSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Rejection Reason *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Specify why this booking cannot be accepted..."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="w-full p-3 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500 transition"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:text-slate-800 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={rejecting}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm"
                >
                  {rejecting ? 'Rejecting...' : 'Confirm Rejection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Job Card Modal */}
      {createJcModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full p-6 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-2 mb-2 text-blue-600">
              <Wrench className="w-5 h-5" />
              <h3 className="text-base font-bold text-slate-900">
                Initialize Job Card for Booking #{selectedBookingForJc?.booking_number}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mb-5">
              Record odometer intake, review customer complaints, and assign an active technician.
            </p>

            <form onSubmit={handleCreateJcSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Odometer In (km)
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="e.g. 45200"
                    value={jcForm.odometer_reading_in}
                    onChange={(e) => setJcForm({ ...jcForm, odometer_reading_in: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Assign Mechanic
                  </label>
                  <select
                    value={jcForm.mechanic_id}
                    onChange={(e) => setJcForm({ ...jcForm, mechanic_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select Technician</option>
                    {mechanics.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name} ({m.email})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Customer Complaints / Request
                </label>
                <textarea
                  rows={2}
                  value={jcForm.customer_complaints}
                  onChange={(e) => setJcForm({ ...jcForm, customer_complaints: e.target.value })}
                  placeholder="Reported issues..."
                  className="w-full p-3 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Initial Diagnostic Notes
                </label>
                <textarea
                  rows={2}
                  value={jcForm.diagnostic_notes}
                  onChange={(e) => setJcForm({ ...jcForm, diagnostic_notes: e.target.value })}
                  placeholder="Technician preliminary observation..."
                  className="w-full p-3 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCreateJcModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:text-slate-800 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingJc}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition disabled:opacity-50"
                >
                  {creatingJc ? 'Creating...' : 'Open Job Card'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
