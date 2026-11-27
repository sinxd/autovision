import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { NotificationProvider } from "./context/NotificationContext";
import { Toaster } from "./components/ui/sonner";
import { TooltipProvider } from "./components/ui/tooltip";
import { PrivateRoute } from "./components/shared/PrivateRoute";
import ScrollToTop from "./components/shared/ScrollToTop";
import { ConfirmDialogHost } from "./components/shared/ConfirmDialog";
import { SandboxProvider } from "./context/SandboxContext";
import { SandboxBadge } from "./components/shared/SandboxBadge";
import { AjakanNotifikasi } from "./components/shared/AjakanNotifikasi";

// Pages
import LandingPage from "./pages/public/LandingPage";
import LoginPage from "./pages/public/LoginPage";
import RegisterPage from "./pages/public/RegisterPage";
import VerifyEmail from "./pages/public/VerifyEmail";
import VerifyEmailSent from "./pages/public/VerifyEmailSent";
import ForgotPasswordPage from "./pages/public/ForgotPasswordPage";
import ResetPasswordPage from "./pages/public/ResetPasswordPage";
import FaqPage from "./pages/public/FaqPage";
import TermsPage from "./pages/public/TermsPage";
import PrivacyPage from "./pages/public/PrivacyPage";
import MitraPage from "./pages/public/MitraPage";
import PaketPage from "./pages/public/PaketPage";
import KontakPage from "./pages/public/KontakPage";
import CaraKerjaPage from "./pages/public/CaraKerjaPage";

// Role-based Dashboards (will create these next)
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminUsers from "./pages/admin/AdminUsers";
import AdminCars from "./pages/admin/AdminCars";
import AdminCarModels from "./pages/admin/AdminCarModels";
import AdminMasterHarga from "./pages/admin/AdminMasterHarga";
import AdminCities from "./pages/admin/AdminCities";
import AdminWorkshops from "./pages/admin/AdminWorkshops";
import AdminDiagram from "./pages/admin/AdminDiagram";
import AdminBookings from "./pages/admin/AdminBookings";
import AdminClaims from "./pages/admin/AdminClaims";
import AdminRefunds from "./pages/admin/AdminRefunds";
import AdminReport from "./pages/admin/AdminReport";
import AdminChat from "./pages/admin/AdminChat";
import AdminProfile from "./pages/admin/AdminProfile";
import AdminContacts from "./pages/admin/AdminContacts";
import AdminActivityLog from "./pages/admin/AdminActivityLog";

import CustomerDashboard from "./pages/customer/CustomerDashboard";
import CustomerBooking from "./pages/customer/CustomerBooking";
import CustomerBookingDetail from "./pages/customer/CustomerBookingDetail";
import CustomerInspectionReport from "./pages/customer/CustomerInspectionReport";
import CustomerCompare from "./pages/customer/CustomerCompare";
import CustomerTerms from "./pages/customer/CustomerTerms";
import CustomerNewBooking from "./pages/customer/CustomerNewBooking";
import CustomerChat from "./pages/customer/CustomerChat";
import CustomerProfile from "./pages/customer/CustomerProfile";

import InspectorDashboard from "./pages/inspector/InspectorDashboard";
import InspectorBookings from "./pages/inspector/InspectorBookings";
import InspectorWallet from "./pages/inspector/InspectorWallet";
import InspectorInspection from "./pages/inspector/InspectorInspection";
import InspectorChat from "./pages/inspector/InspectorChat";
import InspectorProfile from "./pages/inspector/InspectorProfile";

export default function App() {
  return (
    <AuthProvider>
      <SandboxProvider>
      <NotificationProvider>
        <TooltipProvider>
          <ScrollToTop />
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/cara-kerja" element={<CaraKerjaPage />} />
            <Route path="/paket" element={<PaketPage />} />
            <Route path="/kontak" element={<KontakPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/verify-email" element={<VerifyEmail />} />
            <Route path="/verify-email-sent" element={<VerifyEmailSent />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/faq" element={<FaqPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/mitra" element={<MitraPage />} />
            <Route path="/booking/new" element={<CustomerNewBooking />} />

            {/* Admin Routes */}
            <Route path="/admin/*" element={
              <PrivateRoute allowedRoles={['admin']}>
                <Routes>
                  <Route path="dashboard" element={<AdminDashboard />} />
                  <Route path="users" element={<AdminUsers />} />
                  <Route path="cars" element={<AdminCars />} />
                  <Route path="cars/harga" element={<AdminMasterHarga />} />
                  <Route path="car-models" element={<AdminCarModels />} />
                  <Route path="car-models/:brandId" element={<AdminCarModels />} />
                  <Route path="cities" element={<AdminCities />} />
                  <Route path="workshops" element={<AdminWorkshops />} />
                  <Route path="diagram" element={<AdminDiagram />} />
                  <Route path="bookings" element={<AdminBookings />} />
                  <Route path="bookings/:id" element={<AdminBookings />} />
                  <Route path="bookings/:bookingId/report" element={<CustomerInspectionReport peran="admin" />} />
                  <Route path="report" element={<AdminReport />} />
                  <Route path="claims" element={<AdminClaims />} />
                  <Route path="refunds" element={<AdminRefunds />} />
                  <Route path="chat" element={<AdminChat />} />
                  <Route path="profile" element={<AdminProfile />} />
                  <Route path="contacts" element={<AdminContacts />} />
                  <Route path="activity-log" element={<AdminActivityLog />} />
                  <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
                </Routes>
              </PrivateRoute>
            } />

            {/* Customer Routes */}
            <Route path="/customer/*" element={
              <PrivateRoute allowedRoles={['customer']}>
                <Routes>
                  <Route path="dashboard" element={<CustomerDashboard />} />
                  <Route path="booking" element={<CustomerBooking />} />
                  <Route path="booking/:id" element={<CustomerBookingDetail />} />
                  <Route path="booking/:bookingId/report" element={<CustomerInspectionReport />} />
                  <Route path="booking/new" element={<CustomerNewBooking />} />
                  <Route path="chat" element={<CustomerChat />} />
                  <Route path="compare" element={<CustomerCompare />} />
                  <Route path="terms" element={<CustomerTerms />} />
                  <Route path="profile" element={<CustomerProfile />} />
                  <Route path="*" element={<Navigate to="/customer/dashboard" replace />} />
                </Routes>
              </PrivateRoute>
            } />

            {/* Inspector Routes */}
            <Route path="/inspector/*" element={
              <PrivateRoute allowedRoles={['inspector']}>
                <Routes>
                  <Route path="dashboard" element={<InspectorDashboard />} />
                  <Route path="bookings" element={<InspectorBookings />} />
                  <Route path="wallet" element={<InspectorWallet />} />
                  <Route path="inspection/:bookingId" element={<InspectorInspection />} />
                  <Route path="chat" element={<InspectorChat />} />
                  <Route path="profile" element={<InspectorProfile />} />
                  <Route path="*" element={<Navigate to="/inspector/dashboard" replace />} />
                </Routes>
              </PrivateRoute>
            } />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <Toaster position="top-right" richColors />
          <ConfirmDialogHost />
          <SandboxBadge />
          <AjakanNotifikasi />
        </TooltipProvider>
      </NotificationProvider>
      </SandboxProvider>
    </AuthProvider>
  );
}
