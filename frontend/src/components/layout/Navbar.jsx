import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { notificationService } from '../../services/notificationService';
import { 
  Wrench, 
  Menu, 
  X, 
  User, 
  LogOut, 
  CalendarClock, 
  Car, 
  ListOrdered, 
  Sliders, 
  LogIn, 
  UserPlus,
  ShieldCheck,
  ChevronDown,
  Bell,
  Check,
  FileText,
  AlertCircle,
  ExternalLink
} from 'lucide-react';

export default function Navbar({ onToggleSidebar, isSidebarOpen }) {
  const { user, isAuthenticated, logout, role } = useAuth();
  const location = useLocation();
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const isStaffOrAdmin = role === 'staff' || role === 'admin';

  const fetchNotifications = async () => {
    if (!isAuthenticated) return;
    try {
      const res = await notificationService.list(false, 15);
      if (res && res.success) {
        setNotifications(res.data || []);
        setUnreadCount(res.unread_count || 0);
      }
    } catch (err) {
      // Quiet fail for background notification polling
    }
  };

  useEffect(() => {
    if (!isAuthenticated) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    let isMounted = true;

    const safeFetchNotifications = async () => {
      if (!isAuthenticated) return;
      try {
        const res = await notificationService.list(false, 15);
        if (isMounted && res && res.success) {
          setNotifications(res.data || []);
          setUnreadCount(res.unread_count || 0);
        }
      } catch (err) {
        // Quiet fail for background notification polling
      }
    };

    // 60-second polling interval to reduce server and database load
    const POLLING_INTERVAL_MS = 60000;
    let intervalId = null;

    const startPolling = () => {
      if (intervalId) return;
      intervalId = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        safeFetchNotifications();
      }, POLLING_INTERVAL_MS);
    };

    const stopPolling = () => {
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    // Initial fetch on mount or auth change
    safeFetchNotifications();
    startPolling();

    // Listen to tab visibility changes
    const handleVisibilityChange = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden) {
        // Pause timer while tab is in background
        stopPolling();
      } else {
        // Tab became visible: fetch immediately and resume 60s timer
        safeFetchNotifications();
        startPolling();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    return () => {
      isMounted = false;
      stopPolling();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [isAuthenticated]);

  const handleMarkAsRead = async (id, e) => {
    e.stopPropagation();
    try {
      await notificationService.markAsRead(id);
      fetchNotifications();
    } catch (err) {
      console.error(err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      fetchNotifications();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-sm transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Left: Brand Logo & Mobile Sidebar Trigger */}
          <div className="flex items-center gap-3">
            {isStaffOrAdmin && (
              <button
                onClick={onToggleSidebar}
                aria-label="Toggle navigation"
                className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 focus:outline-none lg:hidden"
              >
                {isSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            )}

            <Link to="/" className="flex items-center gap-3 group">
              <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md shadow-blue-600/20 group-hover:bg-blue-700 transition">
                <Wrench className="w-5 h-5" />
              </div>
              <div className="text-left">
                <span className="text-lg font-black tracking-tight text-slate-900 flex items-center gap-1.5 leading-none">
                  GearShift <span className="text-blue-600 text-xs font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200">AUTO</span>
                </span>
                <span className="text-[11px] font-medium text-slate-500 hidden sm:block mt-0.5">
                  Professional Vehicle Workshop
                </span>
              </div>
            </Link>
          </div>

          {/* Middle: Customer Navigation Links */}
          <nav className="hidden md:flex items-center gap-1">
            <Link
              to="/"
              className={`px-3 py-2 rounded-lg text-sm font-medium transition ${
                location.pathname === '/' 
                  ? 'text-blue-600 bg-blue-50/80 font-semibold' 
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Services
            </Link>

            {isAuthenticated && role === 'customer' && (
              <>
                <Link
                  to="/dashboard"
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition ${
                    location.pathname === '/dashboard' 
                      ? 'text-blue-600 bg-blue-50/80 font-semibold' 
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  My Garage
                </Link>
                <Link
                  to="/vehicles"
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition ${
                    location.pathname === '/vehicles' 
                      ? 'text-blue-600 bg-blue-50/80 font-semibold' 
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  Vehicles
                </Link>
                <Link
                  to="/bookings"
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition ${
                    location.pathname === '/bookings' 
                      ? 'text-blue-600 bg-blue-50/80 font-semibold' 
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  Bookings
                </Link>
                <Link
                  to="/invoices"
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition ${
                    location.pathname === '/invoices' 
                      ? 'text-blue-600 bg-blue-50/80 font-semibold' 
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  Invoices
                </Link>
              </>
            )}

            {isStaffOrAdmin && (
              <>
                <Link
                  to="/staff/dashboard"
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition ${
                    location.pathname.startsWith('/staff') 
                      ? 'text-blue-600 bg-blue-50/80 font-semibold' 
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  Workshop Floor
                </Link>
                <Link
                  to="/queue"
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition ${
                    location.pathname === '/queue' 
                      ? 'text-blue-600 bg-blue-50/80 font-semibold' 
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  Queue
                </Link>
                <Link
                  to="/job-cards"
                  className={`px-3 py-2 rounded-lg text-sm font-medium transition ${
                    location.pathname.startsWith('/job-cards') 
                      ? 'text-blue-600 bg-blue-50/80 font-semibold' 
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  Job Cards
                </Link>
              </>
            )}
          </nav>

          {/* Right: Actions & User Profile */}
          <div className="flex items-center gap-3">
            {/* Primary Action Button */}
            {(!isAuthenticated || role === 'customer') && (
              <Link
                to="/book"
                className="hidden sm:inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold uppercase tracking-wider shadow-sm transition"
              >
                <CalendarClock className="w-4 h-4" />
                <span>Book Service</span>
              </Link>
            )}

            {/* In-App Notifications Bell */}
            {isAuthenticated && (
              <div className="relative">
                <button
                  onClick={() => {
                    setNotificationsOpen(!notificationsOpen);
                    setProfileDropdownOpen(false);
                  }}
                  className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 relative transition"
                  title="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center animate-pulse">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {/* Notifications Dropdown Drawer */}
                {notificationsOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 animate-in fade-in max-h-[80vh] flex flex-col">
                    <div className="px-4 py-2 border-b border-slate-100 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-slate-900">Notifications</span>
                        {unreadCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-rose-50 text-rose-700 text-[10px] font-bold border border-rose-200">
                            {unreadCount} new
                          </span>
                        )}
                      </div>
                      {unreadCount > 0 && (
                        <button
                          onClick={handleMarkAllRead}
                          className="text-[11px] font-semibold text-blue-600 hover:text-blue-700"
                        >
                          Mark all as read
                        </button>
                      )}
                    </div>

                    <div className="overflow-y-auto max-h-80 divide-y divide-slate-100">
                      {notifications.length === 0 ? (
                        <div className="py-8 text-center text-xs text-slate-400">
                          <Bell className="w-6 h-6 mx-auto mb-1.5 text-slate-300" />
                          <span>No notifications yet</span>
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`p-3 text-xs transition flex items-start gap-2.5 ${
                              !n.is_read ? 'bg-blue-50/40 hover:bg-blue-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex-1 space-y-1">
                              <div className="flex items-center justify-between">
                                <span className={`font-bold ${!n.is_read ? 'text-blue-950' : 'text-slate-800'}`}>
                                  {n.title}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  {new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-600 leading-relaxed">
                                {n.message}
                              </p>
                              {n.link_url && (
                                <Link
                                  to={n.link_url}
                                  onClick={() => setNotificationsOpen(false)}
                                  className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:text-blue-700 pt-0.5"
                                >
                                  <span>View Details</span>
                                  <ExternalLink className="w-3 h-3" />
                                </Link>
                              )}
                            </div>
                            {!n.is_read && (
                              <button
                                onClick={(e) => handleMarkAsRead(n.id, e)}
                                title="Mark read"
                                className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-white transition shrink-0 mt-0.5"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {isAuthenticated ? (
              <div className="relative">
                <button
                  onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                  className="flex items-center gap-2.5 p-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 transition"
                >
                  <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs">
                    {user?.full_name ? user.full_name[0].toUpperCase() : 'U'}
                  </div>
                  <div className="text-left hidden sm:block pr-1">
                    <div className="text-xs font-bold text-slate-800 leading-tight">
                      {user?.full_name}
                    </div>
                    <div className="text-[10px] uppercase font-semibold text-slate-500">
                      {role}
                    </div>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                {/* Dropdown Menu */}
                {profileDropdownOpen && (
                  <div 
                    onClick={() => setProfileDropdownOpen(false)}
                    className="absolute right-0 mt-2 w-52 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50 text-xs animate-in fade-in"
                  >
                    <div className="px-4 py-2 border-b border-slate-100">
                      <div className="font-semibold text-slate-900">{user?.full_name}</div>
                      <div className="text-[11px] text-slate-500 truncate">{user?.email}</div>
                    </div>

                    {role === 'customer' ? (
                      <>
                        <Link to="/dashboard" className="flex items-center gap-2 px-4 py-2 text-slate-700 hover:bg-slate-50">
                          <Car className="w-4 h-4 text-slate-400" />
                          <span>Customer Dashboard</span>
                        </Link>
                        <Link to="/vehicles" className="flex items-center gap-2 px-4 py-2 text-slate-700 hover:bg-slate-50">
                          <Car className="w-4 h-4 text-slate-400" />
                          <span>My Vehicles</span>
                        </Link>
                        <Link to="/bookings" className="flex items-center gap-2 px-4 py-2 text-slate-700 hover:bg-slate-50">
                          <ListOrdered className="w-4 h-4 text-slate-400" />
                          <span>My Bookings</span>
                        </Link>
                      </>
                    ) : (
                      <>
                        <Link to="/staff/dashboard" className="flex items-center gap-2 px-4 py-2 text-slate-700 hover:bg-slate-50">
                          <Sliders className="w-4 h-4 text-slate-400" />
                          <span>Staff Floor Dashboard</span>
                        </Link>
                        <Link to="/queue" className="flex items-center gap-2 px-4 py-2 text-slate-700 hover:bg-slate-50">
                          <CalendarClock className="w-4 h-4 text-slate-400" />
                          <span>Intake Queue</span>
                        </Link>
                        <Link to="/job-cards" className="flex items-center gap-2 px-4 py-2 text-slate-700 hover:bg-slate-50">
                          <Wrench className="w-4 h-4 text-slate-400" />
                          <span>Job Cards</span>
                        </Link>
                      </>
                    )}

                    <div className="border-t border-slate-100 my-1" />

                    <Link to="/profile" className="flex items-center gap-2 px-4 py-2 text-slate-700 hover:bg-slate-50 font-medium">
                      <User className="w-4 h-4 text-slate-400" />
                      <span>Profile & Security</span>
                    </Link>

                    <button
                      onClick={logout}
                      className="w-full flex items-center gap-2 px-4 py-2 text-rose-600 hover:bg-rose-50 font-medium"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="px-3 py-2 text-xs font-semibold text-slate-700 hover:text-blue-600 transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm transition"
                >
                  Create Account
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
