import { Navigate, useLocation } from "react-router-dom";
import { useAppContext } from "../context/AppContext";
import Spinner from "./Spinner.jsx";

const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAppContext();
  const location = useLocation();

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center">
        <Spinner label="Loading your account" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return children;
};

export default ProtectedRoute;
