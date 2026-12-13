import { useState } from "react";
import { Link } from "react-router-dom";
import { MailCheck } from "lucide-react";
import AuthLayout from "./AuthLayout.jsx";
import Input from "../components/Input.jsx";
import PasswordField from "../components/PasswordField.jsx";
import ProfilePhotoSelector from "../components/ProfilePhotoSelector.jsx";
import Spinner from "../components/Spinner.jsx";
import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { getErrorMessage, validateEmail } from "../util/helper";
import { isStrongPassword } from "../util/password";

const Register = () => {
  const [profilePic, setProfilePic] = useState(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [registered, setRegistered] = useState(false);

  const handleRegister = async (e) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) return setError("Enter your full name");
    if (!validateEmail(email)) return setError("Enter a valid email address");
    if (!isStrongPassword(password)) return setError("Your password doesn't meet all the rules yet");

    setLoading(true);
    try {
      let profileImageUrl = "";
      if (profilePic) {
        const formData = new FormData();
        formData.append("image", profilePic);
        const uploadRes = await axiosInstance.post(API_PATHS.AUTH.UPLOAD_IMAGE, formData, { timeout: 60000 });
        profileImageUrl = uploadRes.data.imageUrl;
      }
      await axiosInstance.post(API_PATHS.AUTH.REGISTER, { name, email, password, profileImageUrl });
      setRegistered(true);
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't create your account. Try again."));
    } finally {
      setLoading(false);
    }
  };

  if (registered) {
    return (
      <AuthLayout title="Check your inbox" footer={<Link to="/login" className="link font-semibold">Go to log in</Link>}>
        <MailCheck size={40} className="text-ink" aria-hidden="true" />
        <p className="mt-4 text-ink-soft">
          We sent a link to <strong className="text-ink">{email}</strong>. Open it to verify your email, then log in.
        </p>
        <p className="mt-3 text-[14px] text-pencil">Not there after a minute? Check spam, or log in to send it again.</p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="It takes a minute. You'll verify your email next."
      footer={<>Already have an account? <Link to="/login" className="link font-semibold">Log in</Link></>}
    >
      <form onSubmit={handleRegister} noValidate>
        <ProfilePhotoSelector image={profilePic} setImage={setProfilePic} label="Photo (optional)" />
        <Input value={name} onChange={setName} label="Full name" autoComplete="name" placeholder="Ujjwal Prakash" maxLength={50} />
        <Input value={email} onChange={setEmail} label="Email" type="email" autoComplete="email" placeholder="you@example.com" />
        <PasswordField value={password} onChange={setPassword} />

        {error && (
          <p role="alert" className="mb-4 text-[14px] text-danger bg-danger/5 border border-danger/20 rounded-lg px-3 py-2.5">
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary w-full !py-3" disabled={loading}>
          {loading && <Spinner size={16} label="Creating account" />}
          Create account
        </button>
      </form>
    </AuthLayout>
  );
};

export default Register;
