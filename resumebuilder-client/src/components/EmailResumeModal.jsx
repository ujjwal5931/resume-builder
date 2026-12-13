import { useState } from "react";
import toast from "react-hot-toast";
import { Send } from "lucide-react";
import Input from "./Input.jsx";
import Spinner from "./Spinner.jsx";
import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { getErrorMessage, validateEmail } from "../util/helper";

// Email the resume as a PDF attachment
const EmailResumeModal = ({ makePdfBlob, resumeTitle, senderName, onDone }) => {
  const [recipientEmail, setRecipientEmail] = useState("");
  const [subject, setSubject] = useState(`Resume${senderName ? ` - ${senderName}` : ""}`);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);

  const handleSend = async (e) => {
    e.preventDefault();
    setError(null);
    if (!validateEmail(recipientEmail)) return setError("Enter a valid email address");
    if (!subject.trim()) return setError("Add a subject");
    setSending(true);
    try {
      const blob = await makePdfBlob();
      const formData = new FormData();
      formData.append("recipientEmail", recipientEmail);
      formData.append("subject", subject);
      formData.append("message", message);
      formData.append("pdfFile", blob, `${(resumeTitle || "resume").replace(/[^A-Za-z0-9 ._-]/g, "")}.pdf`);
      await axiosInstance.post(API_PATHS.EMAIL.SEND_RESUME, formData, { timeout: 60000 });
      toast.success(`Sent to ${recipientEmail}`);
      onDone();
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't send the email"));
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={handleSend} className="p-5" noValidate>
      <Input value={recipientEmail} onChange={setRecipientEmail} label="To" type="email" placeholder="hr@company.com" />
      <Input value={subject} onChange={setSubject} label="Subject" maxLength={150} />
      <Input value={message} onChange={setMessage} label="Message" textarea rows={4} maxLength={3000} placeholder="Hello, please find my resume attached." hint="Leave empty to send a short default message." />
      {error && <p role="alert" className="mb-4 text-[14px] text-danger">{error}</p>}
      <button type="submit" className="btn btn-primary w-full" disabled={sending}>
        {sending ? <Spinner size={16} label="Sending" /> : <Send size={16} />}
        Send PDF
      </button>
    </form>
  );
};

export default EmailResumeModal;
