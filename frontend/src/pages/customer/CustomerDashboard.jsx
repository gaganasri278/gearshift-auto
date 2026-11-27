import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { vehicleService } from '../../services/vehicleService';
import { bookingService } from '../../services/bookingService';
import StatusBadge from '../../components/common/StatusBadge';
import EmptyState from '../../components/common/EmptyState';
import { formatINR } from '../../utils/currency';
import { 
  Car, 
  CalendarClock, 
  Wrench, 
  CheckCircle2, 
  ArrowRight, 
  Plus, 
  AlertCircle,
  Activity,
  Clock,
  ChevronRight,
  ShieldCheck,
  FileText
} from 'lucide-react';

export default function CustomerDashboard() {
  const { user } = useAuth();
  const [vehicles, setVehicles] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchDashboardData = async () => {
      setLoading(true);
      setError(null);
      try {
        const [vehiclesRes, bookingsRes] = await Promise.all([
          vehicleService.list(),
          bookingService.list(),
        ]);
        setVehicles(vehiclesRes.data || []);
        setBookings(bookingsRes.data || []);
      } catch (err) {
        setError(err.message || 'Failed to load dashboard data');
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  // Compute live metrics from real API data
  const totalVehicles = vehicles.length;
  const upcomingBookings = bookings.filter((b) => ['pending', 'confirmed'].includes(b.status));
  const activeServices = bookings.filter((b) => b.status === 'in_progress');
  const completedServices = bookings.filter((b) => b.status === 'completed');
  const recentBookings = bookings.slice(0, 5);

  // Active vehicle currently in the workshop
  const activeVehicleInWorkshop = bookings.find((b) => b.status === 'in_progress') || 
                                  bookings.find((b) => b.status === 'confirmed' && b.job_card_id);

  return (
    <div className="space-y-6">
      {/* Top Welcome Banner */}
      <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold mb-3">
            <span className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
            <span>Customer Portal</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Welcome back, {user?.full_name}
          </h1>
          <p className="text-sm text-slate-500 mt-1.5 max-w-xl leading-relaxed">
            Manage your registered garage, schedule authorized workshop appointments, and track your ongoing vehicle servicing in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link
            to="/book"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition active:scale-[0.98]"
          >
            <CalendarClock className="w-4 h-4" />
            <span>Book Service</span>
          </Link>
          <Link
            to="/vehicles"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold border border-slate-300 shadow-sm transition"
          >
            <Car className="w-4 h-4 text-slate-500" />
            <span>My Garage ({totalVehicles})</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Active Vehicle In Workshop Live Banner */}
      {activeVehicleInWorkshop && (
        <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900 text-white shadow-lg border border-blue-500/30 flex flex-col md:flex-row md:items-center justify-between gap-5 relative overflow-hidden">
          <div className="space-y-1.5 relative z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-300 text-xs font-bold uppercase tracking-wider">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <span>Vehicle Under Active Service</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2.5">
              <span>{activeVehicleInWorkshop.vehicle_details || `Vehicle #${activeVehicleInWorkshop.vehicle_id}`}</span>
            </h2>
            <p className="text-xs text-blue-200/80 flex items-center gap-2">
              <span>Booking #{activeVehicleInWorkshop.booking_number}</span>
              <span>•</span>
              <span>Scheduled {activeVehicleInWorkshop.scheduled_date} at {activeVehicleInWorkshop.scheduled_slot}</span>
              <span>•</span>
              <span className="font-semibold text-emerald-300">In Bay</span>
            </p>
          </div>

          <div className="flex items-center gap-3 relative z-10 shrink-0">
            <Link
              to={`/track/${activeVehicleInWorkshop.id}`}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-500 hover:bg-blue-400 text-white text-xs font-bold shadow-md transition active:scale-[0.98]"
            >
              <Activity className="w-4 h-4" />
              <span>Track Live Workshop Progress</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}

      {/* Real Statistics Metric Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm transition hover:border-slate-300">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Registered Vehicles</span>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Car className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 mt-3 tracking-tight">
            {loading ? '—' : totalVehicles}
          </div>
          <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
            <span className="text-blue-600 font-medium">In your profile</span>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm transition hover:border-slate-300">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Upcoming Bookings</span>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <CalendarClock className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 mt-3 tracking-tight">
            {loading ? '—' : upcomingBookings.length}
          </div>
          <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
            <span className="text-amber-600 font-medium">Pending & confirmed</span>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm transition hover:border-slate-300">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active in Workshop</span>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Wrench className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 mt-3 tracking-tight">
            {loading ? '—' : activeServices.length}
          </div>
          <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
            <span className="text-indigo-600 font-medium">Under active service</span>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm transition hover:border-slate-300">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Completed Services</span>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>
          <div className="text-3xl font-black text-slate-900 mt-3 tracking-tight">
            {loading ? '—' : completedServices.length}
          </div>
          <div className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
            <span className="text-emerald-600 font-medium">Historical records</span>
          </div>
        </div>
      </div>

      {/* Main Content Layout: Registered Vehicles & Recent Bookings */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Registered Vehicles Quick Access */}
        <div className="lg:col-span-1 space-y-4">
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Car className="w-4 h-4 text-blue-600" />
                <h2 className="text-sm font-bold text-slate-900">Your Garage</h2>
              </div>
              <Link 
                to="/vehicles" 
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
              >
                <span>View All</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="py-8 text-center text-xs text-slate-400">Loading vehicles...</div>
            ) : vehicles.length === 0 ? (
              <div className="py-6 text-center border-2 border-dashed border-slate-200 rounded-xl p-4">
                <Car className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-medium text-slate-600">No vehicles registered yet</p>
                <p className="text-[11px] text-slate-400 mt-0.5 mb-3">Add your car to schedule service</p>
                <Link
                  to="/vehicles"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 text-xs font-semibold transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add First Vehicle</span>
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {vehicles.slice(0, 3).map((v) => (
                  <div 
                    key={v.id} 
                    className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/70 hover:bg-slate-50 transition flex items-center justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                          {v.license_plate}
                        </span>
                        <span className="text-xs font-bold text-slate-800">
                          {v.make} {v.model}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-3">
                        <span>Year {v.year}</span>
                        <span>•</span>
                        <span>{v.current_mileage ? `${Number(v.current_mileage).toLocaleString()} km` : '0 km'}</span>
                        <span>•</span>
                        <span className="capitalize">{v.fuel_type}</span>
                      </div>
                    </div>
                    <Link
                      to={`/book?vehicle_id=${v.id}`}
                      className="p-2 rounded-lg bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-600 border border-slate-200 transition"
                      title="Book service for this vehicle"
                    >
                      <CalendarClock className="w-4 h-4" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Service Guarantee Card */}
          <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 text-white shadow-sm">
            <div className="flex items-center gap-2 mb-2 text-blue-400">
              <ShieldCheck className="w-5 h-5" />
              <span className="text-xs font-bold uppercase tracking-wider">GearShift Certified</span>
            </div>
            <h3 className="text-sm font-bold">100% Genuine OEM Parts</h3>
            <p className="text-xs text-slate-300 mt-1 leading-relaxed">
              Every maintenance and repair operation logged on your job cards uses certified OEM spare parts with a 6-month workshop warranty.
            </p>
          </div>
        </div>

        {/* Right Column: Recent Booking Activity */}
        <div className="lg:col-span-2">
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm h-full flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Recent Service Activity</h2>
                <p className="text-xs text-slate-500 mt-0.5">Real-time status updates from our workshop floor</p>
              </div>
              <Link 
                to="/bookings" 
                className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
              >
                <span>All Bookings ({bookings.length})</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>

            {loading ? (
              <div className="flex-1 flex items-center justify-center py-12 text-xs text-slate-400">
                Loading appointments...
              </div>
            ) : recentBookings.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-12 text-center border-2 border-dashed border-slate-200 rounded-xl p-6">
                <CalendarClock className="w-10 h-10 text-slate-300 mb-2" />
                <h3 className="text-sm font-bold text-slate-800">No booking records yet</h3>
                <p className="text-xs text-slate-500 mt-1 max-w-sm">
                  Schedule your first vehicle service appointment in less than 2 minutes.
                </p>
                <Link
                  to="/book"
                  className="mt-4 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition"
                >
                  Book Service Now
                </Link>
              </div>
            ) : (
              <div className="space-y-3 flex-1">
                {recentBookings.map((b) => (
                  <div 
                    key={b.id} 
                    className="p-4 rounded-xl border border-slate-200/80 hover:border-slate-300 bg-white transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2.5 py-0.5 rounded border border-slate-200">
                          {b.booking_number}
                        </span>
                        <StatusBadge status={b.status} />
                      </div>
                      <div className="text-xs font-bold text-slate-800 flex items-center gap-2">
                        <Car className="w-3.5 h-3.5 text-slate-400" />
                        <span>{b.vehicle_details || `Vehicle #${b.vehicle_id}`}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-3">
                        <span className="flex items-center gap-1">
                          <CalendarClock className="w-3 h-3 text-slate-400" />
                          {b.scheduled_date} ({b.scheduled_slot})
                        </span>
                        <span>•</span>
                        <span className="font-medium text-slate-700">
                          Est: {formatINR(b.estimated_cost || 0)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <Link
                        to={`/track/${b.id}`}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold transition"
                      >
                        <Activity className="w-3.5 h-3.5" />
                        <span>Live Track</span>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
