import React, { useState, useEffect } from 'react';
import { adminService } from '../../services/adminService';
import { useToast } from '../../context/ToastContext';
import ConfirmationModal from '../../components/common/ConfirmationModal';
import StatusBadge from '../../components/common/StatusBadge';
import { formatINR } from '../../utils/currency';
import { 
  Users, 
  Search, 
  Filter, 
  Car, 
  CalendarClock, 
  CheckCircle2, 
  XCircle, 
  Eye, 
  X, 
  AlertCircle,
  Phone,
  Mail,
  Calendar,
  ShieldAlert,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';

export default function CustomerManagement() {
  const { addToast } = useToast();
  const [customers, setCustomers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, per_page: 10, total: 0, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Customer Detail View Modal
  const [selectedCustomerId, setSelectedCustomerId] = useState(null);
  const [customerDetails, setCustomerDetails] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // Status Toggle Confirmation
  const [targetToggleUser, setTargetToggleUser] = useState(null);
  const [submittingStatus, setSubmittingStatus] = useState(false);

  const fetchCustomers = async (page = 1) => {
    setLoading(true);
    try {
      const res = await adminService.getCustomers({
        page,
        per_page: 10,
        search,
        status: statusFilter !== 'all' ? statusFilter : undefined
      });
      setCustomers(res.data || []);
      setPagination(res.pagination || { page: 1, per_page: 10, total: 0, total_pages: 1 });
    } catch (err) {
      addToast(err.message || 'Failed to load customers.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCustomers(1);
  }, [search, statusFilter]);

  const handleOpenDetails = async (userId) => {
    setSelectedCustomerId(userId);
    setLoadingDetails(true);
    try {
      const res = await adminService.getCustomer(userId);
      setCustomerDetails(res.data);
    } catch (err) {
      addToast(err.message || 'Failed to load customer details.', 'error');
      setSelectedCustomerId(null);
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!targetToggleUser) return;
    setSubmittingStatus(true);
    try {
      const newStatus = !targetToggleUser.is_active;
      await adminService.toggleCustomerStatus(targetToggleUser.id, newStatus);
      addToast(`Customer account ${newStatus ? 'activated' : 'suspended'} successfully.`, 'success');
      setTargetToggleUser(null);
      fetchCustomers(pagination.page);
    } catch (err) {
      addToast(err.message || 'Failed to update customer status.', 'error');
    } finally {
      setSubmittingStatus(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold mb-2">
            <Users className="w-3.5 h-3.5" />
            <span>User Management</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Registered Customers
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Directory of customer profiles, verified vehicles, booking histories, and account status controls.
          </p>
        </div>

        <div className="px-4 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 font-medium self-start sm:self-auto">
          Total Customers: <span className="font-bold text-slate-900">{pagination.total}</span>
        </div>
      </div>

      {/* Toolbar: Search & Filters */}
      <div className="p-4 rounded-xl bg-white border border-slate-200/80 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by name, email, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {['all', 'active', 'inactive'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition ${
                statusFilter === st
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === 'inactive' ? 'Suspended' : st}
            </button>
          ))}
        </div>
      </div>

      {/* Customers Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-20 text-center text-xs text-slate-400">Loading customer directory...</div>
        ) : customers.length === 0 ? (
          <div className="py-16 text-center p-8">
            <Users className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-sm font-bold text-slate-800">No customers found</h3>
            <p className="text-xs text-slate-500 mt-1">No customer accounts matched your current search criteria.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200/80 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Customer Name</th>
                  <th className="py-3 px-4">Contact Info</th>
                  <th className="py-3 px-4 text-center">Vehicles</th>
                  <th className="py-3 px-4 text-center">Bookings</th>
                  <th className="py-3 px-4">Joined Date</th>
                  <th className="py-3 px-4">Account Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60 transition">
                    <td className="py-3.5 px-4 font-bold text-slate-900">
                      {c.full_name}
                      <span className="block text-[11px] font-normal text-slate-400">ID: #{c.id}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5 text-slate-700">
                        <Mail className="w-3.5 h-3.5 text-slate-400" />
                        <span>{c.email}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-500 text-[11px] mt-0.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400" />
                        <span>{c.phone}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-center font-bold text-slate-800">
                      {c.vehicles_count}
                    </td>
                    <td className="py-3.5 px-4 text-center font-bold text-slate-800">
                      {c.bookings_count}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                      {c.created_at ? new Date(c.created_at).toLocaleDateString() : 'N/A'}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        c.is_active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${c.is_active ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                        {c.is_active ? 'Active' : 'Suspended'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-2">
                      <button
                        onClick={() => handleOpenDetails(c.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold transition"
                        title="View profile & garage"
                      >
                        View
                      </button>
                      <button
                        onClick={() => setTargetToggleUser(c)}
                        className={`px-2.5 py-1.5 rounded-lg font-semibold transition ${
                          c.is_active 
                            ? 'bg-rose-50 text-rose-700 hover:bg-rose-100' 
                            : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                      >
                        {c.is_active ? 'Suspend' : 'Activate'}
                      </button>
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
                onClick={() => fetchCustomers(pagination.page - 1)}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={pagination.page >= pagination.total_pages}
                onClick={() => fetchCustomers(pagination.page + 1)}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Customer Full Details Modal */}
      {selectedCustomerId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {customerDetails?.full_name || 'Customer Profile'}
                  </h3>
                  <p className="text-[11px] text-slate-500">{customerDetails?.email}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedCustomerId(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
              {loadingDetails ? (
                <div className="py-12 text-center text-slate-400">Loading profile details...</div>
              ) : customerDetails ? (
                <>
                  {/* Account Metadata */}
                  <div className="grid grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200/60">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Phone</span>
                      <span className="font-semibold text-slate-800">{customerDetails.phone}</span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Status</span>
                      <span className={`font-semibold ${customerDetails.is_active ? 'text-emerald-600' : 'text-rose-600'}`}>
                        {customerDetails.is_active ? 'Active Account' : 'Suspended'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Registered On</span>
                      <span className="font-semibold text-slate-800">
                        {new Date(customerDetails.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </div>

                  {/* Registered Vehicles */}
                  <div>
                    <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] mb-2.5 flex items-center gap-1.5">
                      <Car className="w-3.5 h-3.5 text-blue-600" />
                      <span>Registered Garage Vehicles ({customerDetails.vehicles?.length || 0})</span>
                    </h4>
                    {customerDetails.vehicles?.length === 0 ? (
                      <p className="text-slate-400 italic">No vehicles registered.</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {customerDetails.vehicles.map((v) => (
                          <div key={v.id} className="p-3 rounded-xl border border-slate-200 bg-white shadow-xs">
                            <span className="font-mono text-[10px] font-black bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                              {v.license_plate}
                            </span>
                            <div className="font-bold text-slate-800 mt-1.5">{v.make} {v.model}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              Year {v.year} &bull; {v.current_mileage?.toLocaleString()} km &bull; <span className="capitalize">{v.fuel_type}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Booking History */}
                  <div>
                    <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px] mb-2.5 flex items-center gap-1.5">
                      <CalendarClock className="w-3.5 h-3.5 text-blue-600" />
                      <span>Booking History ({customerDetails.bookings?.length || 0})</span>
                    </h4>
                    {customerDetails.bookings?.length === 0 ? (
                      <p className="text-slate-400 italic">No bookings recorded yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {customerDetails.bookings.map((b) => (
                          <div key={b.id} className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-slate-900 text-[10px]">{b.booking_number}</span>
                                <StatusBadge status={b.status} />
                              </div>
                              <span className="text-[11px] text-slate-500 mt-0.5 block">
                                {b.scheduled_date} ({b.scheduled_slot}) &bull; Est. {formatINR(b.estimated_cost || 0)}
                              </span>
                            </div>
                            <span className="font-semibold text-slate-700">{b.vehicle_details}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : null}
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex justify-end">
              <button
                onClick={() => setSelectedCustomerId(null)}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold transition"
              >
                Close Profile
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toggle Customer Status Confirmation Modal */}
      <ConfirmationModal
        isOpen={!!targetToggleUser}
        onClose={() => setTargetToggleUser(null)}
        onConfirm={handleToggleStatus}
        title={targetToggleUser?.is_active ? 'Suspend Customer Account' : 'Activate Customer Account'}
        message={`Are you sure you want to ${targetToggleUser?.is_active ? 'suspend' : 'activate'} the account for ${targetToggleUser?.full_name} (${targetToggleUser?.email})? ${
          targetToggleUser?.is_active ? 'Suspended customers cannot log in or schedule new appointments.' : 'The customer will immediately regain access to their portal.'
        }`}
        confirmText={targetToggleUser?.is_active ? 'Yes, Suspend Account' : 'Yes, Activate Account'}
        variant={targetToggleUser?.is_active ? 'danger' : 'primary'}
        isLoading={submittingStatus}
      />
    </div>
  );
}
