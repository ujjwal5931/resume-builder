import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { CircleCheck, Crown } from "lucide-react";
import Navbar from "../components/Navbar.jsx";
import Input from "../components/Input.jsx";
import PasswordField from "../components/PasswordField.jsx";
import ProfilePhotoSelector from "../components/ProfilePhotoSelector.jsx";
import Modal from "../components/Modal.jsx";
import Spinner from "../components/Spinner.jsx";
import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { getErrorMessage } from "../util/helper";
import { isStrongPassword } from "../util/password";
import { setAccessToken } from "../util/tokenStore";
import { useAppContext } from "../context/AppContext";

const Card = ({ title, help, children, danger }) => (
  <section className={`panel !rounded-2xl p-6 md:p-7 ${danger ? "!border-danger/40" : ""}`}>
    <h2 className={`text-[20px] font-bold ${danger ? "text-danger" : ""}`}>{title}</h2>
    {help && <p className="text-ink-soft mt-1 mb-5">{help}</p>}
    {children}
  </section>
);

const Profile = () => {
  const { user, refreshUser, clearUser } = useAppContext();
  const navigate = useNavigate();

  // profile
  const [name, setName] = useState(user?.name || "");
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(user?.profileImageUrl || null);
  const [savingProfile, setSavingProfile] = useState(false);

  // password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordError, setPasswordError] = useState(null);
  const [savingPassword, setSavingPassword] = useState(false);

  // sessions + delete
  const [signingOut, setSigningOut] = useState(false);
  const [openDelete, setOpenDelete] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setName(user?.name || "");
    setPhotoPreview(user?.profileImageUrl || null);
  }, [user]);

  const saveProfile = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) return toast.error("Enter your full name");
    setSavingProfile(true);
    try {
      let profileImageUrl = photoPreview ? user.profileImageUrl || "" : "";
      if (photoFile) {
        const formData = new FormData();
        formData.append("image", photoFile);
        const res = await axiosInstance.post(API_PATHS.AUTH.UPLOAD_IMAGE, formData, { timeout: 60000 });
        profileImageUrl = res.data.imageUrl;
      }
      await axiosInstance.put(API_PATHS.AUTH.PROFILE, { name, profileImageUrl });
      await refreshUser();
      setPhotoFile(null);
      toast.success("Profile saved");
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't save your profile"));
    } finally {
      setSavingProfile(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setPasswordError(null);
    if (!currentPassword) return setPasswordError("Enter your current password");
    if (!isStrongPassword(newPassword)) return setPasswordError("Your new password doesn't meet all the rules yet");
    setSavingPassword(true);
    try {
      const res = await axiosInstance.put(API_PATHS.AUTH.CHANGE_PASSWORD, { currentPassword, newPassword });
      setAccessToken(res.data.token); // this device stays logged in
      setCurrentPassword("");
      setNewPassword("");
      toast.success("Password changed. Other devices were logged out.");
    } catch (err) {
      setPasswordError(getErrorMessage(err, "Couldn't change your password"));
    } finally {
      setSavingPassword(false);
    }
  };

  const logoutEverywhere = async () => {
    setSigningOut(true);
    try {
      await axiosInstance.post(API_PATHS.AUTH.LOGOUT_ALL);
      clearUser();
      toast.success("Logged out on all devices");
      navigate("/login");
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't log out everywhere"));
    } finally {
      setSigningOut(false);
    }
  };

  const deleteAccount = async (e) => {
    e.preventDefault();
    setDeleteError(null);
    setDeleting(true);
    try {
      await axiosInstance.delete(API_PATHS.AUTH.ACCOUNT, { data: { password: deletePassword } });
      clearUser();
      toast.success("Your account was deleted");
      navigate("/");
    } catch (err) {
      setDeleteError(getErrorMessage(err, "Couldn't delete your account"));
    } finally {
      setDeleting(false);
    }
  };

  if (!user) return null;
  const isPremium = user.subscriptionPlan === "premium";

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-[760px] mx-auto px-4 md:px-6 py-10">
        <p className="eyebrow">Account</p>
        <h1 className="mt-2 text-[38px] md:text-[46px] font-extrabold leading-[1.02] tracking-[-0.02em]">
          Your <span className="accent font-normal text-[1.1em]">settings</span>
        </h1>
        <p className="text-ink-soft mt-1">
          {user.email}
          {user.emailVerified && (
            <span className="inline-flex items-center gap-1 ml-2 text-ok text-[14px] font-semibold">
              <CircleCheck size={15} /> Verified
            </span>
          )}
        </p>

        <div className="mt-8 flex flex-col gap-6">
          <Card title="Profile" help="Shown in the app. Your resumes have their own name and photo.">
            <form onSubmit={saveProfile}>
              <ProfilePhotoSelector image={photoFile} setImage={setPhotoFile} preview={photoPreview} setPreview={setPhotoPreview} />
              <Input value={name} onChange={setName} label="Full name" autoComplete="name" maxLength={50} />
              <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                {savingProfile && <Spinner size={16} label="Saving" />}
                Save profile
              </button>
            </form>
          </Card>

          <Card title="Plan" help={isPremium ? "You have Premium. All five layouts are unlocked." : "You're on the free plan with two layouts."}>
            <Link to="/pricing" className="btn btn-secondary">
              <Crown size={16} /> {isPremium ? "See billing history" : "See Premium"}
            </Link>
          </Card>

          <Card title="Password" help="Changing it logs you out on every other device.">
            <form onSubmit={changePassword} noValidate>
              <Input value={currentPassword} onChange={setCurrentPassword} label="Current password" type="password" autoComplete="current-password" />
              <PasswordField value={newPassword} onChange={setNewPassword} label="New password" />
              {passwordError && <p role="alert" className="mb-4 text-[14px] text-danger">{passwordError}</p>}
              <button type="submit" className="btn btn-primary" disabled={savingPassword}>
                {savingPassword && <Spinner size={16} label="Saving" />}
                Change password
              </button>
            </form>
          </Card>

          <Card title="Devices" help="Logged in on a shared or lost computer? Log out everywhere, including this browser.">
            <button className="btn btn-secondary" onClick={logoutEverywhere} disabled={signingOut}>
              {signingOut && <Spinner size={16} label="Logging out" />}
              Log out on all devices
            </button>
          </Card>

          <Card title="Delete account" help="Deletes your account, every resume and every public link. This can't be undone." danger>
            <button className="btn btn-danger" onClick={() => setOpenDelete(true)}>Delete my account</button>
          </Card>
        </div>
      </main>

      <Modal isOpen={openDelete} onClose={() => setOpenDelete(false)} title="Delete your account?">
        <form onSubmit={deleteAccount} className="p-5">
          <p className="text-ink-soft mb-5">Enter your password to confirm. Your resumes and public links will be deleted for good.</p>
          <Input value={deletePassword} onChange={setDeletePassword} label="Password" type="password" autoComplete="current-password" error={deleteError} />
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-secondary" onClick={() => setOpenDelete(false)}>Keep my account</button>
            <button type="submit" className="btn btn-danger" disabled={deleting || !deletePassword}>
              {deleting && <Spinner size={16} label="Deleting" />}
              Delete account
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default Profile;
