import React, { useState, Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import Navbar from './components/layout/Navbar';
import Sidebar from './components/layout/Sidebar';
import Footer from './components/layout/Footer';
import ProtectedRoute from './components/auth/ProtectedRoute';

// Lazy-loaded page components for route-level code-splitting
const Login = lazy(() => import('./pages/auth/Login'));
const Register = lazy(() => import('./pages/auth/Register'));
const Unauthorized = lazy(() => import('./pages/auth/Unauthorized'));

const LandingPage = lazy(() => import('./pages/customer/LandingPage'));
const CustomerDashboard = lazy(() => import('./pages/customer/CustomerDashboard'));
const MyVehicles = lazy(() => import('./pages/customer/MyVehicles'));
const BookAppointment = lazy(() => import('./pages/customer/BookAppointment'));
const MyBookings = lazy(() => import('./pages/customer/MyBookings'));
const ServiceTracking = lazy(() => import('./pages/customer/ServiceTracking'));
const MyInvoices = lazy(() => import('./pages/customer/MyInvoices'));
const Profile = lazy(() => import('./pages/customer/Profile'));

const StaffDashboard = lazy(() => import('./pages/staff/StaffDashboard'));
const WorkshopQueue = lazy(() => import('./pages/staff/WorkshopQueue'));
const JobCardList = lazy(() => import('./pages/staff/JobCardList'));
const JobCardDetail = lazy(() => import('./pages/staff/JobCardDetail'));

const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const CustomerManagement = lazy(() => import('./pages/admin/CustomerManagement'));
const StaffManagement = lazy(() => import('./pages/admin/StaffManagement'));
const CatalogManagement = lazy(() => import('./pages/admin/CatalogManagement'));
const BookingManagement = lazy(() => import('./pages/admin/BookingManagement'));
const InvoiceManagement = lazy(() => import('./pages/admin/InvoiceManagement'));

// Clean, professional loading spinner fallback
function PageLoadingFallback() {
  return (
    <div className="min-h-[50vh] flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="relative flex items-center justify-center mb-4">
        <div className="w-10 h-10 rounded-full border-2 border-slate-200 border-t-blue-600 animate-spin" />
      </div>
      <p className="text-xs font-medium text-slate-500 tracking-wide uppercase">
        Loading GearShift Auto...
      </p>
    </div>
  );
}

// Customer layout: Clean, consumer-focused top navigation + container + commercial footer
function CustomerLayout({ children }) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar />
      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
        {children}
      </main>
      <Footer />
    </div>
  );
}

// Staff layout: High-efficiency workstation with dedicated operations sidebar
function StaffLayout({ children }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar 
        onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)} 
        isSidebarOpen={isSidebarOpen} 
      />

      <div className="flex-1 flex overflow-hidden">
        <Sidebar 
          isOpen={isSidebarOpen} 
          onClose={() => setIsSidebarOpen(false)} 
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full overflow-y-auto">
          {children}
        </main>
      </div>

      <Footer />
    </div>
  );
}

// Landing / Home router: shows LandingPage when unauthenticated, CustomerDashboard when customer, StaffDashboard when staff
function HomeRoute() {
  const { isAuthenticated, role } = useAuth();
  if (isAuthenticated) {
    if (role === 'admin') {
      return <Navigate to="/admin/dashboard" replace />;
    }
    if (role === 'staff') {
      return <Navigate to="/staff/dashboard" replace />;
    }
    return <CustomerDashboard />;
  }
  return <LandingPage />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Suspense fallback={<PageLoadingFallback />}>
            <Routes>
              {/* Public Auth Routes */}
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/unauthorized" element={<Unauthorized />} />

              {/* Root Route */}
              <Route
                path="/"
                element={
                  <CustomerLayout>
                    <HomeRoute />
                  </CustomerLayout>
                }
              />

              {/* Dedicated Customer Dashboard */}
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['customer', 'admin']}>
                    <CustomerLayout>
                      <CustomerDashboard />
                    </CustomerLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/vehicles"
                element={
                  <ProtectedRoute allowedRoles={['customer', 'admin']}>
                    <CustomerLayout>
                      <MyVehicles />
                    </CustomerLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/book"
                element={
                  <ProtectedRoute allowedRoles={['customer', 'admin']}>
                    <CustomerLayout>
                      <BookAppointment />
                    </CustomerLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/bookings"
                element={
                  <ProtectedRoute allowedRoles={['customer', 'staff', 'admin']}>
                    <CustomerLayout>
                      <MyBookings />
                    </CustomerLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/track/:id"
                element={
                  <ProtectedRoute allowedRoles={['customer', 'staff', 'admin']}>
                    <CustomerLayout>
                      <ServiceTracking />
                    </CustomerLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/invoices"
                element={
                  <ProtectedRoute allowedRoles={['customer', 'staff', 'admin']}>
                    <CustomerLayout>
                      <MyInvoices />
                    </CustomerLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/profile"
                element={
                  <ProtectedRoute allowedRoles={['customer', 'staff', 'admin']}>
                    <CustomerLayout>
                      <Profile />
                    </CustomerLayout>
                  </ProtectedRoute>
                }
              />

              {/* Workshop Staff Operations Routes (StaffLayout with Sidebar) */}
              <Route
                path="/staff/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['staff', 'admin']}>
                    <StaffLayout>
                      <StaffDashboard />
                    </StaffLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/queue"
                element={
                  <ProtectedRoute allowedRoles={['staff', 'admin']}>
                    <StaffLayout>
                      <WorkshopQueue />
                    </StaffLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/job-cards"
                element={
                  <ProtectedRoute allowedRoles={['staff', 'admin']}>
                    <StaffLayout>
                      <JobCardList />
                    </StaffLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/job-cards/:id"
                element={
                  <ProtectedRoute allowedRoles={['staff', 'admin']}>
                    <StaffLayout>
                      <JobCardDetail />
                    </StaffLayout>
                  </ProtectedRoute>
                }
              />

              {/* Administrator Module Routes (StaffLayout with Admin controls) */}
              <Route
                path="/admin/dashboard"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <StaffLayout>
                      <AdminDashboard />
                    </StaffLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/admin/customers"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <StaffLayout>
                      <CustomerManagement />
                    </StaffLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/admin/staff"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <StaffLayout>
                      <StaffManagement />
                    </StaffLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/admin/services"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <StaffLayout>
                      <CatalogManagement />
                    </StaffLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/admin/bookings"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <StaffLayout>
                      <BookingManagement />
                    </StaffLayout>
                  </ProtectedRoute>
                }
              />

              <Route
                path="/admin/invoices"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <StaffLayout>
                      <InvoiceManagement />
                    </StaffLayout>
                  </ProtectedRoute>
                }
              />

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
