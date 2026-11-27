import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { serviceCatalogService } from '../../services/serviceCatalogService';
import { useAuth } from '../../context/AuthContext';
import { formatINR } from '../../utils/currency';
import { 
  Wrench, 
  CalendarClock, 
  ShieldCheck, 
  Clock, 
  Car, 
  CheckCircle2, 
  ArrowRight, 
  Search, 
  Activity, 
  Sparkles,
  Phone,
  MapPin,
  ChevronRight,
  Shield,
  Layers,
  FileCheck
} from 'lucide-react';

export default function LandingPage() {
  const { isAuthenticated, role } = useAuth();
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [services, setServices] = useState([]);
  const [loadingServices, setLoadingServices] = useState(true);
  const [trackingReference, setTrackingReference] = useState('');
  const [activeCategoryTab, setActiveCategoryTab] = useState('all');

  useEffect(() => {
    const fetchCatalog = async () => {
      setLoadingServices(true);
      try {
        const [catRes, srvRes] = await Promise.all([
          serviceCatalogService.listCategories(),
          serviceCatalogService.listServices()
        ]);
        setCategories(catRes.data || []);
        setServices(srvRes.data || []);
      } catch (err) {
        console.error('Failed to load services on landing page:', err);
      } finally {
        setLoadingServices(false);
      }
    };
    fetchCatalog();
  }, []);

  const handleTrackLookup = (e) => {
    e.preventDefault();
    if (!trackingReference.trim()) return;
    // If input is a booking number or ID, navigate to /bookings or search
    navigate(`/bookings?search=${encodeURIComponent(trackingReference.trim())}`);
  };

  const filteredServices = services.filter((s) => {
    if (activeCategoryTab === 'all') return true;
    return s.category_id === parseInt(activeCategoryTab);
  });

  return (
    <div className="space-y-20 pb-16">
      {/* 1. Hero Section */}
      <section className="relative overflow-hidden pt-8 pb-12 sm:pt-14 sm:pb-20 border-b border-slate-200 bg-gradient-to-b from-blue-50/60 via-slate-50 to-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {/* Left Col: Main Value Proposition */}
            <div className="lg:col-span-7 space-y-6 text-left">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100/80 border border-blue-200 text-blue-800 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                <span>Certified Automotive Service Center &bull; Real-time Digital Tracking</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-slate-900 tracking-tight leading-[1.1]">
                Precision vehicle maintenance,{' '}
                <span className="text-blue-600 underline decoration-blue-200 underline-offset-8">
                  booked online.
                </span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl font-normal">
                Select certified automotive service packages, reserve verified workshop bay capacity, and track your car's diagnostic and repair progress live on digital job cards.
              </p>

              {/* CTAs */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <Link
                  to="/book"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-md shadow-blue-600/20 transition group"
                >
                  <CalendarClock className="w-4 h-4" />
                  <span>Book a Service Appointment</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition" />
                </Link>

                <Link
                  to={isAuthenticated ? (role === 'customer' ? '/dashboard' : '/staff/dashboard') : '/login'}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm border border-slate-300 shadow-sm transition"
                >
                  <Car className="w-4 h-4 text-slate-500" />
                  <span>{isAuthenticated ? 'Go to My Dashboard' : 'Customer Sign In'}</span>
                </Link>
              </div>

              {/* Trust Metrics Bar */}
              <div className="grid grid-cols-3 gap-4 pt-6 border-t border-slate-200/80 text-xs text-slate-600">
                <div>
                  <div className="text-xl font-black text-slate-900 font-mono">100%</div>
                  <div className="text-[11px] text-slate-500">Genuine OEM Parts</div>
                </div>
                <div>
                  <div className="text-xl font-black text-slate-900 font-mono">3 Bays</div>
                  <div className="text-[11px] text-slate-500">Active Workshop Capacity</div>
                </div>
                <div>
                  <div className="text-xl font-black text-slate-900 font-mono">5 Stages</div>
                  <div className="text-[11px] text-slate-500">Live Stage Tracker</div>
                </div>
              </div>
            </div>

            {/* Right Col: Instant Appointment & Tracking Card */}
            <div className="lg:col-span-5">
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xl p-6 sm:p-7 space-y-6">
                <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 font-bold">
                      <Wrench className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-sm font-bold text-slate-900">Digital Workshop Desk</h2>
                      <p className="text-[11px] text-slate-500">Instant appointment intake & tracking</p>
                    </div>
                  </div>
                  <span className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    Bays Open
                  </span>
                </div>

                {/* Fast Action 1: Book Service Quick Card */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">Need Service or Repair?</span>
                    <span className="text-[11px] font-semibold text-blue-600">Takes 2 minutes</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Pick your vehicle, select from our transparent service menu, and choose a guaranteed appointment slot.
                  </p>
                  <Link
                    to="/book"
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition shadow-sm"
                  >
                    <span>Start Booking Wizard</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                {/* Fast Action 2: Quick Tracking Search */}
                <div className="space-y-2 pt-2">
                  <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                    <span>Already Have an Appointment?</span>
                    <span className="text-[10px] text-slate-400 font-normal">Search by reference</span>
                  </label>
                  <form onSubmit={handleTrackLookup} className="flex gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        placeholder="e.g., BK-20261127-8B9C"
                        value={trackingReference}
                        onChange={(e) => setTrackingReference(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 bg-slate-50 focus:bg-white text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500 transition"
                      />
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl shadow-sm transition"
                    >
                      Track
                    </button>
                  </form>
                </div>

                {/* Workshop Information Footer */}
                <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Mon - Sat: 8:00 AM - 7:00 PM</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    <span>+1 (555) 0199</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Step-by-Step "How It Works" */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto space-y-3 mb-12">
          <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
            Simple 4-Step Process
          </span>
          <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">
            How online service booking works
          </h2>
          <p className="text-sm text-slate-600">
            No guesswork, no phone tags, and no surprise charges. Everything is digitized from appointment to vehicle release.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {[
            {
              step: '01',
              title: 'Select Your Vehicle',
              desc: 'Select from your registered cars or enter make, model, license plate and current odometer.',
              icon: Car
            },
            {
              step: '02',
              title: 'Choose Service Packages',
              desc: 'Browse clear service catalog with estimated hours and upfront price snapshots locked at booking.',
              icon: Wrench
            },
            {
              step: '03',
              title: 'Pick Available Slot',
              desc: 'Select your preferred appointment date and time slot, verified against real-time bay capacity.',
              icon: CalendarClock
            },
            {
              step: '04',
              title: 'Track Live Progress',
              desc: 'Receive live updates as mechanics perform inspection, parts installation, and road testing.',
              icon: Activity
            }
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div 
                key={item.step}
                className="bg-white rounded-2xl p-6 border border-slate-200/90 shadow-sm hover:shadow-md transition text-left space-y-4 relative"
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="font-mono text-xl font-black text-slate-300">
                    {item.step}
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">{item.title}</h3>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Live Service Catalog Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div className="space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
              Transparent Service Menu
            </span>
            <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">
              Featured automotive service packages
            </h2>
            <p className="text-sm text-slate-600 max-w-xl">
              All prices shown are baseline estimates locked into your booking snapshot upon reservation.
            </p>
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-2 md:pb-0 text-xs">
            <button
              onClick={() => setActiveCategoryTab('all')}
              className={`px-3 py-1.5 rounded-lg font-medium transition whitespace-nowrap ${
                activeCategoryTab === 'all'
                  ? 'bg-blue-600 text-white font-semibold shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              All Packages ({services.length})
            </button>
            {categories.map((c) => (
              <button
                key={c.id}
                onClick={() => setActiveCategoryTab(c.id.toString())}
                className={`px-3 py-1.5 rounded-lg font-medium transition whitespace-nowrap ${
                  activeCategoryTab === c.id.toString()
                    ? 'bg-blue-600 text-white font-semibold shadow-sm'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        {/* Services Grid */}
        {loadingServices ? (
          <div className="p-16 text-center text-slate-400 bg-white rounded-2xl border border-slate-200">
            <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            <p className="text-xs">Loading live workshop service catalogue...</p>
          </div>
        ) : filteredServices.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500 bg-white rounded-2xl border border-slate-200">
            No service packages found in this category.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredServices.map((service) => (
              <div
                key={service.id}
                className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm hover:shadow-md transition flex flex-col justify-between text-left space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-100">
                      {service.category_name}
                    </span>
                    <span className="text-xs text-slate-500 font-medium flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{service.estimated_hours} hrs</span>
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-slate-900 leading-snug">
                    {service.name}
                  </h3>

                  <p className="text-xs text-slate-600 leading-relaxed line-clamp-3">
                    {service.description}
                  </p>
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-slate-400 block uppercase font-bold">Standard Estimate</span>
                    <span className="font-mono text-xl font-black text-slate-900">
                      {formatINR(service.base_price)}
                    </span>
                  </div>

                  <Link
                    to="/book"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-sm transition"
                  >
                    <span>Book Service</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. "Why Drivers Choose Us" Trust Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-slate-900 rounded-3xl p-8 sm:p-12 text-white text-left relative overflow-hidden shadow-2xl">
          <div className="max-w-2xl space-y-3 mb-10">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-400">
              The GearShift Advantage
            </span>
            <h2 className="text-3xl font-extrabold tracking-tight">
              Why vehicle owners trust our workshop
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              We replaced traditional workshop ambiguity with digital transparency, certified technicians, and real-time progress.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="p-5 rounded-2xl bg-slate-800/80 border border-slate-700/80 space-y-2">
              <Shield className="w-6 h-6 text-blue-400" />
              <h4 className="text-sm font-bold text-white">Genuine OEM Spares</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                We only source factory-certified parts with full manufacturer replacement warranties.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-slate-800/80 border border-slate-700/80 space-y-2">
              <FileCheck className="w-6 h-6 text-emerald-400" />
              <h4 className="text-sm font-bold text-white">Locked Estimates</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Base prices are captured as immutable snapshots at booking time with zero hidden additions.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-slate-800/80 border border-slate-700/80 space-y-2">
              <Layers className="w-6 h-6 text-amber-400" />
              <h4 className="text-sm font-bold text-white">Guaranteed Bay Capacity</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Database-level slot allocation prevents double-booking and workshop overcrowding.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-slate-800/80 border border-slate-700/80 space-y-2">
              <Activity className="w-6 h-6 text-purple-400" />
              <h4 className="text-sm font-bold text-white">Live Workshop Stepper</h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                Track inspection, parts ordering, active wrenching, and road QC directly from your phone.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Location & Contact Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center text-left">
            <div className="space-y-3">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
                Visit Our Facility
              </span>
              <h3 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                Central Automotive Workshop
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Equipped with 3 full diagnostic bays, computerized wheel alignment, and dedicated component clean rooms.
              </p>
            </div>

            <div className="space-y-3 text-xs text-slate-700">
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-900 block font-semibold">Address</strong>
                  <span>104 Industrial Auto Park, West Avenue, Bay 4</span>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Clock className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-900 block font-semibold">Working Hours</strong>
                  <span>Mon to Sat: 8:00 AM – 7:00 PM (Sun: Drop-off only)</span>
                </div>
              </div>
            </div>

            <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-3">
              <div className="text-xs font-bold text-slate-900">Need Immediate Assistance?</div>
              <div className="text-lg font-black text-blue-600 font-mono">+1 (555) 0199</div>
              <p className="text-[11px] text-slate-500">Service advisory desk & towing support</p>
              <Link
                to="/book"
                className="w-full inline-block py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition shadow-sm"
              >
                Book Appointment Now
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
