import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import AuthLayout from "./AuthLayout.jsx";
import Input from "../components/Input.jsx";
import Spinner from "../components/Spinner.jsx";
import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { getErrorMessage, validateEmail } from "../util/helper";
import { useAppContext } from "../context/AppContext";

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resending, setResending] = useState(false);

  const { setUserAfterLogin } = useAppContext();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogin = async (e) => {
    e.preventDefault();
    setError(null);
    setNeedsVerification(false);

    if (!validateEmail(email)) return setError("Enter a valid email address");
    if (!password) return setError("Enter your password");

    setLoading(true);
    try {
      const response = await axiosInstance.post(API_PATHS.AUTH.LOGIN, { email, password, remember });
      setUserAfterLogin(response.data);
      navigate(location.state?.from || "/dashboard", { replace: true });
    } catch (err) {
      const message = getErrorMessage(err, "Couldn't log in. Try again.");
      setError(message);
      if (message.toLowerCase().includes("verify")) setNeedsVerification(true);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    try {
      await axiosInstance.post(API_PATHS.AUTH.RESEND_VERIFICATION, { email });
      toast.success("Verification email sent. Check your inbox.");
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't send the email"));
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout
      title="Log in"
      subtitle="Pick up where you left off."
      footer={<>New here? <Link to="/register" className="link font-semibold">Create an account</Link></>}
    >
      <form onSubmit={handleLogin} noValidate>
        <Input value={email} onChange={setEmail} label="Email" type="email" autoComplete="email" placeholder="you@example.com" />
        <Input value={password} onChange={setPassword} label="Password" type="password" autoComplete="current-password" />

        <div className="-mt-2 mb-5 text-right">
          <Link to="/forgot-password" className="link text-[14px]">Forgot password?</Link>
        </div>

        <label className="flex items-start gap-2.5 mb-5 text-[14px] cursor-pointer">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="mt-0.5 size-4 accent-ink cursor-pointer" />
          <span>
            <span className="font-semibold">Keep me logged in</span>
            <span className="block text-pencil">Leave this off on a shared computer.</span>
          </span>
        </label>

        {error && (
          <div role="alert" className="mb-4 text-[14px] text-danger bg-danger/5 border border-danger/20 rounded-lg px-3 py-2.5">
            {error}
            {needsVerification && (
              <button type="button" onClick={handleResend} disabled={resending} className="block mt-1 link !text-danger font-semibold cursor-pointer">
                {resending ? "Sending…" : "Send the verification email again"}
              </button>
            )}
          </div>
        )}

        <button type="submit" className="btn btn-primary w-full !py-3" disabled={loading}>
          {loading && <Spinner size={16} label="Logging in" />}
          Log in
        </button>
      </form>
    </AuthLayout>
  );
};

export default Login;
