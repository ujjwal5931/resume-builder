import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, FileUp, Sparkles } from "lucide-react";
import AiConsent from "./AiConsent.jsx";
import Spinner from "./Spinner.jsx";
import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { getErrorMessage } from "../util/helper";
import { AI_TIMEOUT_MS } from "../util/useAi";

const MAX_MB = 5;

const fileProblem = (file) =>
  !/\.(pdf|docx)$/i.test(file.name) ? "Choose a PDF or a Word file (.docx)."
    : file.size > MAX_MB * 1024 * 1024 ? `The file can be up to ${MAX_MB} MB.`
      : "";

/** Makes a new resume from a PDF or Word file, then says what to check. */
const ImportResume = ({ ai, onImported }) => {
  const [file, setFile] = useState(null);
  const [over, setOver] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const choose = (chosen) => {
    if (!chosen) return;
    const problem = fileProblem(chosen);
    setError(problem);
    setFile(problem ? null : chosen);
  };

  const submit = async (e) => {
    e.preventDefault();
    setRunning(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("consent", "true");
      const { data } = await axiosInstance.post(API_PATHS.AI.IMPORT, form, { timeout: AI_TIMEOUT_MS });
      ai.setAllowance(data.allowance);
      setResult(data);
      onImported();
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't import that file"));
    } finally {
      setRunning(false);
    }
  };

  if (result) {
    return (
      <div className="p-5" role="status">
        <p className="font-display text-[20px] font-bold">Your resume is in. Now check it.</p>
        <ul className="mt-3 list-disc pl-5 space-y-1.5 text-ink-soft">
          {result.notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
        <Link to={`/resume/${result.resumeId}`} className="btn btn-primary w-full mt-6">
          Open and check it <ArrowRight size={17} aria-hidden="true" />
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="p-5">
      <label
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!running) choose(e.dataTransfer.files[0]); }}
        className={`flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-5 py-8 text-center cursor-pointer transition-colors focus-within:border-ink ${over ? "border-ink bg-highlight-soft" : "border-[#c9c1b2] bg-desk/50 hover:border-ink"}`}
      >
        <span className="inline-flex size-11 items-center justify-center rounded-full bg-highlight"><FileUp size={20} aria-hidden="true" /></span>
        <span className="font-semibold break-all">{file ? file.name : "Choose your resume, or drop it here"}</span>
        <span className="text-[14px] text-pencil">PDF or Word (.docx), up to {MAX_MB} MB. Not a scan or a photo.</span>
        <input type="file" className="sr-only" aria-label="Resume file" accept=".pdf,.docx" disabled={running} onChange={(e) => { choose(e.target.files[0]); e.target.value = ""; }} />
      </label>
      <div className="mt-4">
        <AiConsent ai={ai}>
          Send the text of this file to Groq, our AI provider, to sort it into sections. Emails, phone numbers and links are taken out
          first, and your name where we recognise it. Company and college names are sent, because they go into your new resume. The
          file itself is not kept.
        </AiConsent>
      </div>
      {error && <p role="alert" className="mt-3 text-danger text-[15px]">{error}</p>}
      <button type="submit" className="btn btn-primary w-full mt-5" disabled={running || !file || !ai.agreed || ai.left === 0}>
        {running ? <Spinner size={16} label="Reading your resume" /> : <Sparkles size={16} aria-hidden="true" />} {running ? "Reading your resume…" : "Import resume"}
      </button>
      <p className="mt-2 text-center text-[14px] text-pencil">Uses 1 AI request. {ai.left} of {ai.limit} left today.</p>
    </form>
  );
};

export default ImportResume;
