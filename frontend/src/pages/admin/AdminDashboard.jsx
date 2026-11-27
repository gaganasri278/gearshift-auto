import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { adminService } from '../../services/adminService';
import { formatINR } from '../../utils/currency';
import StatusBadge from '../../components/common/StatusBadge';
import { 
  Sliders, 
  Users, 
  Car, 
  CalendarClock, 
  Wrench, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  ShieldCheck, 
  ArrowRight, 
  ChevronRight,
  TrendingUp,
  Tag,
  FileText,
  UserCheck,
  RefreshCw,
  IndianRupee
} from 'lucide-react';

export default function AdminDashboard() {
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const fetchDashboard = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await adminService.getDashboard();
      setDashboardData(res);
    } catch (err) {
      setError(err.message || 'Failed to retrieve administrator metrics.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  const metrics = dashboardData?.metrics || {};
  const recentBookings = dashboardData?.recent_bookings || [];
  const recentUsers = dashboardData?.recent_users || [];
  const categories = dashboardData?.category_distribution || [];

  return (
    <div className="space-y-6">
      {/* Top Welcome / Header Banner */}
      <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-50 border border-purple-200 text-purple-700 text-xs font-semibold mb-3">
            <span className="w-2 h-2 rounded-full bg-purple-600 animate-pulse" />
            <span>Administrator Control Hub</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Workshop Operations & Platform Analytics
          </h1>
          <p className="text-sm text-slate-500 mt-1.5 max-w-xl leading-relaxed">
            Consolidated overview of active workshop bay performance, booking queues, user directories, catalog pricing, and realized revenue in Indian Rupees (₹).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            onClick={() => fetchDashboard(true)}
            disabled={refreshing}
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold border border-slate-300 shadow-xs transition disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-blue-600' : ''}`} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh Metrics'}</span>
          </button>
          <Link
            to="/admin/services"
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition"
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Manage Catalog & Pricing</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Primary KPI Metrics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {/* Total Revenue */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm transition hover:border-slate-300">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Realized Revenue</span>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <IndianRupee className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-3 tracking-tight">
            {loading ? '—' : formatINR(metrics.total_revenue || 0)}
          </div>
          <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
            <span className="text-emerald-600 font-medium">Services & repairs in ₹</span>
          </div>
        </div>

        {/* Total Bookings */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm transition hover:border-slate-300">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">All-Time Bookings</span>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <CalendarClock className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-3 tracking-tight">
            {loading ? '—' : metrics.total_bookings || 0}
          </div>
          <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
            <span className="text-blue-600 font-medium">{metrics.pending_bookings || 0} pending intake</span>
          </div>
        </div>

        {/* Active Floor Services */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm transition hover:border-slate-300">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active Bay Repair Jobs</span>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Wrench className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-3 tracking-tight">
            {loading ? '—' : metrics.active_job_cards || 0}
          </div>
          <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
            <span className="text-indigo-600 font-medium">Under active technician work</span>
          </div>
        </div>

        {/* Registered Customers */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm transition hover:border-slate-300">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Customer Accounts</span>
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-3 tracking-tight">
            {loading ? '—' : metrics.total_customers || 0}
          </div>
          <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
            <span className="text-purple-600 font-medium">{metrics.total_vehicles || 0} vehicles registered</span>
          </div>
        </div>
      </div>

      {/* Quick Navigation / Administrative Shortcuts */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Link
          to="/admin/customers"
          className="p-4 rounded-xl bg-white border border-slate-200 hover:border-blue-300 hover:shadow-xs transition group"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center group-hover:bg-blue-600 group-hover:text-white transition">
                <Users className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold text-slate-900">Customer Directory</span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
          </div>
        </Link>

        <Link
          to="/admin/staff"
          className="p-4 rounded-xl bg-white border border-slate-200 hover:border-blue-300 hover:shadow-xs transition group"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition">
                <UserCheck className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold text-slate-900">Staff & Mechanics</span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
          </div>
        </Link>

        <Link
          to="/admin/services"
          className="p-4 rounded-xl bg-white border border-slate-200 hover:border-blue-300 hover:shadow-xs transition group"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center group-hover:bg-amber-600 group-hover:text-white transition">
                <Tag className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold text-slate-900">Catalog & Pricing</span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
          </div>
        </Link>

        <Link
          to="/admin/bookings"
          className="p-4 rounded-xl bg-white border border-slate-200 hover:border-blue-300 hover:shadow-xs transition group"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center group-hover:bg-purple-600 group-hover:text-white transition">
                <CalendarClock className="w-4 h-4" />
              </div>
              <span className="text-xs font-bold text-slate-900">All Workshop Bookings</span>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
          </div>
        </Link>
      </div>

      {/* Main Content: Recent Workshop Bookings & Recent Users */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Recent Workshop Bookings (2 cols) */}
        <div className="lg:col-span-2 space-y-4">
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Recent Customer Bookings</h3>
                <p className="text-xs text-slate-500">Latest service appointment requests received</p>
              </div>
              <Link
                to="/admin/bookings"
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
              >
                <span>View All Bookings</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="py-12 text-center text-xs text-slate-400">Loading bookings...</div>
            ) : recentBookings.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 italic">No bookings recorded yet.</div>
            ) : (
              <div className="space-y-3">
                {recentBookings.map((b) => (
                  <div
                    key={b.id}
                    className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/70 hover:bg-slate-50 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200 text-[11px]">
                          {b.booking_number}
                        </span>
                        <StatusBadge status={b.status} />
                      </div>
                      <div className="font-bold text-slate-800">
                        {b.customer_name || 'Customer'} &bull; <span className="font-normal text-slate-600">{b.vehicle_details || `Vehicle #${b.vehicle_id}`}</span>
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Scheduled {b.scheduled_date} ({b.scheduled_slot}) &bull; <span className="font-semibold text-slate-700">Est. {formatINR(b.estimated_cost || 0)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <Link
                        to={`/track/${b.id}`}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold text-[11px] transition"
                      >
                        Track
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Service Category Distribution & Recent User Registrations */}
        <div className="space-y-6">
          {/* Categories Overview */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900">Catalog Packages</h3>
              <Link to="/admin/services" className="text-xs font-semibold text-blue-600 hover:text-blue-700">
                Manage
              </Link>
            </div>
            <div className="space-y-2.5">
              {categories.map((c) => (
                <div key={c.category_id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">{c.name}</span>
                  <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 font-mono text-[10px] font-bold">
                    {c.services_count} services
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Registrations */}
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900">New Registrations</h3>
              <Link to="/admin/customers" className="text-xs font-semibold text-blue-600 hover:text-blue-700">
                All Users
              </Link>
            </div>
            <div className="space-y-2.5 text-xs">
              {recentUsers.map((u) => (
                <div key={u.id} className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/70 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-800 block">{u.full_name}</span>
                    <span className="text-[11px] text-slate-500 truncate block">{u.email}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                    u.role === 'admin' 
                      ? 'bg-purple-100 text-purple-800' 
                      : u.role === 'staff' 
                      ? 'bg-blue-100 text-blue-800' 
                      : 'bg-slate-200 text-slate-700'
                  }`}>
                    {u.role}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
