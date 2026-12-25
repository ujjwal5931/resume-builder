import { useEffect, useState } from "react";
import { Check, CircleDashed, Sparkles, X } from "lucide-react";
import axiosInstance from "../../util/axiosConfig";
import { API_PATHS } from "../../util/apiPaths";
import { getErrorMessage } from "../../util/helper";
import Spinner from "../../components/Spinner.jsx";

export const MIN_JOB_CHARS = 50;
export const MAX_JOB_CHARS = 6000;
const AI_TIMEOUT_MS = 60000; // the server gives the AI 45 seconds

const SECTION_NAMES = {
  summary: "Summary",
  workExperience: "Experience",
  projects: "Projects",
  education: "Education",
  skills: "Skills",
  certifications: "Certifications",
};

const GROUPS = [
  { status: "match", title: "Found in your resume", Icon: Check, color: "text-ok" },
  { status: "partial", title: "Partly there", Icon: CircleDashed, color: "text-[#8a6500]" },
  { status: "not_found", title: "Not found in your resume", Icon: X, color: "text-danger" },
];

const Result = ({ match }) => (
  <div className="mt-6">
    <h4 className="text-[17px] font-bold">
      {match.jobTitle ? `Match for ${match.jobTitle}` : "Your match"}: <span className="mark">{match.score}/100</span>
    </h4>
    <p className="text-[14px] text-pencil mt-1">
      An estimate from our own checks. It doesn't predict what an employer or their software will decide.
    </p>
    {match.resumeShortened && (
      <p className="text-[14px] text-ink-soft mt-2">Your resume is very long, so the last part was not compared.</p>
    )}

    <ul className="mt-4 flex flex-col gap-3">
      {match.parts.map((part) => (
        <li key={part.id}>
          <div className="flex justify-between gap-3 text-[15px]">
            <span className="font-semibold">{part.label}</span>
            <span className="tabular-nums">{part.score}%</span>
          </div>
          <div className="mt-1 h-1.5 bg-desk rounded-full overflow-hidden" aria-hidden="true">
            <div className="h-full bg-ink rounded-full" style={{ width: `${part.score}%` }} />
          </div>
          <p className="text-[14px] text-pencil mt-1">{part.reason}</p>
        </li>
      ))}
    </ul>

    {GROUPS.map(({ status, title, Icon, color }) => {
      const items = match.items.filter((i) => i.status === status);
      if (items.length === 0) return null;
      return (
        <section key={status} className="mt-6">
          <h5 className="font-bold">{title} ({items.length})</h5>
          {status === "not_found" && (
            <p className="text-[14px] text-ink-soft">Add these only if they are true for you.</p>
          )}
          <ul className="mt-2 flex flex-col gap-2">
            {items.map((item) => (
              <li key={item.name} className="flex gap-2.5">
                <Icon size={18} className={`${color} shrink-0 mt-0.5`} aria-hidden="true" />
                <div className="min-w-0 break-words">
                  <span className="font-semibold">{item.name}</span>
                  {!item.required && <span className="text-[14px] text-pencil"> (nice to have)</span>}
                  {item.evidence && <p className="text-[14px] text-ink-soft">“{item.evidence}”</p>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      );
    })}

    {match.advice.length > 0 && (
      <section className="mt-6">
        <h5 className="font-bold">Suggestions from the AI</h5>
        <p className="text-[14px] text-ink-soft">Check each one before you use it. Nothing in your resume was changed.</p>
        <ul className="mt-2 flex flex-col gap-2">
          {match.advice.map((a) => (
            <li key={a.text} className="break-words">
              <span className="font-semibold">{SECTION_NAMES[a.section] || "Resume"}:</span> {a.text}
            </li>
          ))}
        </ul>
      </section>
    )}
  </div>
);

/** The AI comparison. Shows nothing when the server has no AI key. */
const JobMatchPanel = ({ resumeId, jobDescription, saveNow }) => {
  const [allowance, setAllowance] = useState(null);
  const [agreed, setAgreed] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  useEffect(() => {
    let open = true;
    axiosInstance
      .get(API_PATHS.AI.ALLOWANCE)
      .then((res) => open && setAllowance(res.data))
      .catch(() => {}); // the rest of the page works without the AI
    return () => {
      open = false;
    };
  }, []);

  if (!allowance?.enabled) return null;

  const job = jobDescription.trim();
  const left = Math.max(0, allowance.limit - allowance.used);
  const problem =
    job.length < MIN_JOB_CHARS ? "Paste the full job description above first."
      : job.length > MAX_JOB_CHARS ? `The job description is too long for the AI. Shorten it to ${MAX_JOB_CHARS.toLocaleString("en")} characters (now ${job.length.toLocaleString("en")}).`
        : "";

  const run = async () => {
    setRunning(true);
    setError("");
    setResult(null);
    try {
      // The server compares the saved resume, so save the newest edits first
      if (!(await saveNow())) {
        setError("Your latest changes couldn't be saved, so nothing was compared. Try again.");
        return;
      }
      const res = await axiosInstance.post(
        API_PATHS.AI.JOB_MATCH,
        { resumeId, jobDescription: job, consent: agreed },
        { timeout: AI_TIMEOUT_MS }
      );
      setResult(res.data.match);
      setAllowance(res.data.allowance);
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't compare with the job. Try again."));
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="mt-6 rounded-xl border border-rule p-4 md:p-5">
      <h4 className="font-bold flex items-center gap-2">
        <Sparkles size={18} aria-hidden="true" /> Detailed match with AI
      </h4>
      <p className="text-[14px] text-ink-soft mt-1">
        Reads the job description, looks for each requirement in your resume and shows where it was found.
      </p>
      <label className="mt-3 flex items-start gap-2.5 text-[14px] cursor-pointer">
        <input type="checkbox" className="mt-1 size-4 shrink-0 accent-ink" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>
          Send my resume text and the pasted job to Groq, our AI provider. Your name, contact details, links and
          the names of companies and colleges are left out. The result is kept for 30 days.
        </span>
      </label>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" className="btn btn-primary btn-sm !rounded-full !px-4" onClick={run} disabled={running || !agreed || Boolean(problem)}>
          {running ? <Spinner size={16} label="Comparing" /> : <Sparkles size={16} aria-hidden="true" />} Compare with AI
        </button>
        <span className="text-[14px] text-pencil">{left} of {allowance.limit} left today</span>
      </div>
      {problem && <p className="text-[14px] text-pencil mt-2">{problem}</p>}
      {running && <p role="status" className="text-[14px] text-pencil mt-2">Comparing… this can take up to a minute.</p>}
      {error && <p role="alert" className="text-[14px] text-danger mt-2">{error}</p>}
      {result && <Result match={result} />}
    </div>
  );
};

export default JobMatchPanel;
