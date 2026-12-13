import { useState } from "react";
import { Link } from "react-router-dom";
import AuthLayout from "./AuthLayout.jsx";
import Input from "../components/Input.jsx";
import Spinner from "../components/Spinner.jsx";
import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { getErrorMessage, validateEmail } from "../util/helper";

const ForgotPassword = () => {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!validateEmail(email)) return setError("Enter a valid email address");
    setLoading(true);
    try {
      await axiosInstance.post(API_PATHS.AUTH.FORGOT_PASSWORD, { email });
      setSent(true);
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't send the email. Try again."));
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <AuthLayout title="Check your inbox" footer={<Link to="/login" className="link font-semibold">Back to log in</Link>}>
        <p className="text-ink-soft">
          If <strong className="text-ink">{email}</strong> has an account, we've sent it a link to choose a new password.
          The link works once and expires in 30 minutes.
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter the email you signed up with and we'll send you a reset link."
      footer={<Link to="/login" className="link font-semibold">Back to log in</Link>}
    >
      <form onSubmit={handleSubmit} noValidate>
        <Input value={email} onChange={setEmail} label="Email" type="email" autoComplete="email" error={error} />
        <button type="submit" className="btn btn-primary w-full !py-3" disabled={loading}>
          {loading && <Spinner size={16} label="Sending" />}
          Send reset link
        </button>
      </form>
    </AuthLayout>
  );
};

export default ForgotPassword;
