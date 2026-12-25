import { lazy, Suspense } from "react";
import { Routes, Route } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import LandingPage from "./pages/LandingPage.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import Spinner from "./components/Spinner.jsx";

// Loaded when someone opens them, so the first page opens faster
const VerifyEmail = lazy(() => import("./pages/VerifyEmail.jsx"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword.jsx"));
const ResetPassword = lazy(() => import("./pages/ResetPassword.jsx"));
const Dashboard = lazy(() => import("./pages/Dashboard.jsx"));
const EditResume = lazy(() => import("./pages/EditResume.jsx"));
const Applications = lazy(() => import("./pages/Applications.jsx"));
const CoverLetters = lazy(() => import("./pages/CoverLetters.jsx"));
const InterviewPrep = lazy(() => import("./pages/InterviewPrep.jsx"));
const Pricing = lazy(() => import("./pages/Pricing.jsx"));
const Profile = lazy(() => import("./pages/Profile.jsx"));
const Portfolio = lazy(() => import("./pages/Portfolio.jsx"));
const PublicPortfolio = lazy(() => import("./pages/PublicPortfolio.jsx"));
const PublicResume = lazy(() => import("./pages/PublicResume.jsx"));
const NotFound = lazy(() => import("./pages/NotFound.jsx"));

const App = () => {
  return (
    <>
      <Suspense fallback={<div className="h-screen flex items-center justify-center"><Spinner label="Opening the page" /></div>}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/verify-email" element={<VerifyEmail />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/r/:shareId" element={<PublicResume />} />
          <Route path="/p/:address" element={<PublicPortfolio />} />

          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="/resume/:resumeId" element={<ProtectedRoute><EditResume /></ProtectedRoute>} />
          <Route path="/applications" element={<ProtectedRoute><Applications /></ProtectedRoute>} />
          <Route path="/cover-letters" element={<ProtectedRoute><CoverLetters /></ProtectedRoute>} />
          <Route path="/interview" element={<ProtectedRoute><InterviewPrep /></ProtectedRoute>} />
          <Route path="/portfolio" element={<ProtectedRoute><Portfolio /></ProtectedRoute>} />
          <Route path="/pricing" element={<ProtectedRoute><Pricing /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>

      <Toaster
        position="bottom-center"
        containerStyle={{ bottom: "var(--toast-gap, 16px)" }}
        toastOptions={{
          style: { fontFamily: "var(--font-sans)", fontSize: "15px", color: "#14213d", borderRadius: "8px", border: "1px solid #d3d8df" },
        }}
      />
    </>
  );
};

export default App;
