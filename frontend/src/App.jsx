import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import Navbar from './components/layout/Navbar';
import Sidebar from './components/layout/Sidebar';
import Footer from './components/layout/Footer';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import Unauthorized from './pages/auth/Unauthorized';
import ProtectedRoute from './components/auth/ProtectedRoute';
import LandingPage from './pages/customer/LandingPage';
import CustomerDashboard from './pages/customer/CustomerDashboard';
import MyVehicles from './pages/customer/MyVehicles';
import BookAppointment from './pages/customer/BookAppointment';
import MyBookings from './pages/customer/MyBookings';
import ServiceTracking from './pages/customer/ServiceTracking';
import MyInvoices from './pages/customer/MyInvoices';
import Profile from './pages/customer/Profile';
import StaffDashboard from './pages/staff/StaffDashboard';
import WorkshopQueue from './pages/staff/WorkshopQueue';
import JobCardList from './pages/staff/JobCardList';
import JobCardDetail from './pages/staff/JobCardDetail';
import AdminDashboard from './pages/admin/AdminDashboard';
import CustomerManagement from './pages/admin/CustomerManagement';
import StaffManagement from './pages/admin/StaffManagement';
import CatalogManagement from './pages/admin/CatalogManagement';
import BookingManagement from './pages/admin/BookingManagement';
import InvoiceManagement from './pages/admin/InvoiceManagement';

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
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
