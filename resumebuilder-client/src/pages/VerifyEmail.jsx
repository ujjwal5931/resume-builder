import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CircleCheck, CircleX } from "lucide-react";
import AuthLayout from "./AuthLayout.jsx";
import Spinner from "../components/Spinner.jsx";
import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { getErrorMessage } from "../util/helper";

const VerifyEmail = () => {
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("");
  const calledOnce = useRef(false); // StrictMode runs effects twice in development

  useEffect(() => {
    const token = searchParams.get("token");
    if (!token) {
      setStatus("error");
      setMessage("This link is missing its code. Open the link from your email again.");
      return;
    }
    if (calledOnce.current) return;
    calledOnce.current = true;

    axiosInstance
      .get(API_PATHS.AUTH.VERIFY_EMAIL, { params: { token } })
      .then(() => {
        setStatus("success");
        setMessage("Your email is verified. You can log in now.");
      })
      .catch((err) => {
        setStatus("error");
        setMessage(getErrorMessage(err, "This link didn't work."));
      });
  }, [searchParams]);

  const title = status === "loading" ? "Verifying your email" : status === "success" ? "Email verified" : "Link didn't work";

  return (
    <AuthLayout title={title}>
      {status === "loading" && <Spinner label="Verifying" />}
      {status === "success" && <CircleCheck size={40} className="text-ok" aria-hidden="true" />}
      {status === "error" && <CircleX size={40} className="text-danger" aria-hidden="true" />}
      {message && <p className="mt-4 text-ink-soft">{message}</p>}
      {status !== "loading" && (
        <Link to="/login" className="btn btn-primary w-full mt-6 !py-3">
          Go to log in
        </Link>
      )}
      {status === "error" && (
        <p className="mt-4 text-[14px] text-pencil">Links expire after 24 hours. Log in with your email to get a new one.</p>
      )}
    </AuthLayout>
  );
};

export default VerifyEmail;
