import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { 
  Sliders, 
  ClipboardCheck, 
  Wrench, 
  CalendarClock, 
  Car, 
  Activity, 
  Users, 
  FileText,
  ShieldCheck, 
  ChevronRight,
  UserCheck,
  Tag,
  Receipt
} from 'lucide-react';

const staffNavItems = [
  { name: 'Floor Overview', path: '/staff/dashboard', icon: Sliders, badge: 'Live' },
  { name: 'Booking Queue', path: '/queue', icon: ClipboardCheck },
  { name: 'Job Cards', path: '/job-cards', icon: Wrench },
  { name: 'Service Tracking', path: '/bookings', icon: CalendarClock },
  { name: 'Invoices & Billing', path: '/invoices', icon: FileText },
];

const adminNavItems = [
  { name: 'Executive Dashboard', path: '/admin/dashboard', icon: Sliders, badge: 'HQ' },
  { name: 'Customer Directory', path: '/admin/customers', icon: Users },
  { name: 'Staff & Mechanics', path: '/admin/staff', icon: UserCheck },
  { name: 'Catalog & Pricing', path: '/admin/services', icon: Tag },
  { name: 'All Bookings', path: '/admin/bookings', icon: CalendarClock },
  { name: 'Invoices & Finance', path: '/admin/invoices', icon: Receipt, badge: 'Finance' },
];

export default function Sidebar({ isOpen, onClose }) {
  const { user, role } = useAuth();
  const location = useLocation();

  return (
    <>
      {isOpen && (
        <div 
          onClick={onClose}
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm lg:hidden transition-opacity"
        />
      )}

      <aside className={`
        fixed top-16 bottom-0 left-0 z-50 w-60 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 ease-in-out
        lg:static lg:translate-x-0 lg:z-30
        ${isOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        {/* Staff Identity Snippet */}
        <div className="p-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white font-black text-xs flex items-center justify-center shrink-0">
              WS
            </div>
            <div className="overflow-hidden">
              <span className="text-xs font-bold text-slate-900 truncate block">
                {user?.full_name || 'Workshop Staff'}
              </span>
              <span className="text-[10px] uppercase font-semibold text-blue-600 tracking-wider">
                {role === 'admin' ? 'Administrator' : 'Technician Desk'}
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto text-xs font-medium">
          <div className="px-3 pb-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            Floor Operations
          </div>

          {staffNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path || 
              (item.path === '/staff/dashboard' && location.pathname === '/') ||
              (item.path === '/job-cards' && location.pathname.startsWith('/job-cards'));

            return (
              <Link
                key={item.name}
                to={item.path}
                onClick={() => onClose && onClose()}
                className={`
                  w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition font-medium
                  ${isActive 
                    ? 'bg-blue-50 text-blue-700 font-bold border border-blue-200/60' 
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'}
                `}
              >
                <div className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${isActive ? 'text-blue-600' : 'text-slate-400'}`} />
                  <span>{item.name}</span>
                </div>
                {item.badge && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}

          {/* Administration Section if Admin */}
          {role === 'admin' && (
            <>
              <div className="pt-4 px-3 pb-2 text-[10px] font-bold text-purple-600 uppercase tracking-wider">
                Administration
              </div>
              {adminNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname === item.path;

                return (
                  <Link
                    key={item.name}
                    to={item.path}
                    onClick={() => onClose && onClose()}
                    className={`
                      w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition font-medium
                      ${isActive 
                        ? 'bg-purple-50 text-purple-700 font-bold border border-purple-200/60' 
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'}
                    `}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className={`w-4 h-4 ${isActive ? 'text-purple-600' : 'text-slate-400'}`} />
                      <span>{item.name}</span>
                    </div>
                    {item.badge && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-purple-100 text-purple-800">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </>
          )}
        </nav>

        {/* Operational Security Invariant Box */}
        <div className="p-3 border-t border-slate-200 bg-slate-50/50">
          <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-slate-800 text-[11px]">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
              <span>Capacity Guaranteed</span>
            </div>
            <p className="text-[10px] text-slate-500 leading-relaxed">
              3 active workshop bays managed by database-level concurrency serialization.
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}
