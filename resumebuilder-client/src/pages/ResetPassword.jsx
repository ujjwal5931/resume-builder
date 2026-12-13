import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import AuthLayout from "./AuthLayout.jsx";
import PasswordField from "../components/PasswordField.jsx";
import Input from "../components/Input.jsx";
import Spinner from "../components/Spinner.jsx";
import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { getErrorMessage } from "../util/helper";
import { isStrongPassword } from "../util/password";

const ResetPassword = () => {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!isStrongPassword(password)) return setError("Your new password doesn't meet all the rules yet");
    if (password !== confirm) return setError("The two passwords don't match");
    setLoading(true);
    try {
      await axiosInstance.post(API_PATHS.AUTH.RESET_PASSWORD, { token, newPassword: password });
      toast.success("Password updated. Log in with your new password.");
      navigate("/login", { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, "This reset link didn't work."));
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <AuthLayout title="Link didn't work" footer={<Link to="/forgot-password" className="link font-semibold">Request a new link</Link>}>
        <p className="text-ink-soft">This reset link is missing its code. Open the link from your email again.</p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Choose a new password" subtitle="You'll be logged out on your other devices.">
      <form onSubmit={handleSubmit} noValidate>
        <PasswordField value={password} onChange={setPassword} label="New password" />
        <Input value={confirm} onChange={setConfirm} label="Type it again" type="password" autoComplete="new-password" />
        {error && (
          <p role="alert" className="mb-4 text-[14px] text-danger bg-danger/5 border border-danger/20 rounded-lg px-3 py-2.5">
            {error}{" "}
            {error.includes("expired") || error.includes("invalid") ? <Link to="/forgot-password" className="link !text-danger font-semibold">Request a new link</Link> : null}
          </p>
        )}
        <button type="submit" className="btn btn-primary w-full !py-3" disabled={loading}>
          {loading && <Spinner size={16} label="Saving" />}
          Save new password
        </button>
      </form>
    </AuthLayout>
  );
};

export default ResetPassword;
