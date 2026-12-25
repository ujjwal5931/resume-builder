import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Sparkles } from "lucide-react";
import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { getErrorMessage } from "../util/helper";
import { AI_TIMEOUT_MS, jobProblem } from "../util/useAi";
import AiConsent from "./AiConsent.jsx";
import Input from "./Input.jsx";
import Spinner from "./Spinner.jsx";

/** Resume + job description + consent, then one AI request. Used for cover letters and interview practice. */
const AiJobForm = ({ ai, path, button, working, onDone }) => {
  const [resumes, setResumes] = useState(null);
  const [resumeId, setResumeId] = useState("");
  const [job, setJob] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    axiosInstance
      .get(API_PATHS.RESUME.GET_ALL)
      .then((res) => {
        setResumes(res.data);
        setResumeId(res.data[0]?.id || "");
      })
      .catch((err) => setError(getErrorMessage(err, "Couldn't load your resumes")));
  }, []);

  if (resumes?.length === 0) {
    return (
      <p>
        You need a resume first. <Link className="link" to="/dashboard">Create one</Link>, then come back.
      </p>
    );
  }

  const text = job.trim();
  const problem = jobProblem(text);

  const run = async (e) => {
    e.preventDefault();
    setRunning(true);
    setError("");
    try {
      const res = await axiosInstance.post(path, { resumeId, jobDescription: text, consent: ai.agreed }, { timeout: AI_TIMEOUT_MS });
      ai.setAllowance(res.data.allowance);
      onDone(res.data);
    } catch (err) {
      setError(getErrorMessage(err, "That didn't work. Try again."));
      setRunning(false);
    }
  };

  return (
    <form onSubmit={run}>
      <label htmlFor="ai-resume" className="field-label">Resume</label>
      <select id="ai-resume" className="field mb-4" value={resumeId} onChange={(e) => setResumeId(e.target.value)}>
        {(resumes || []).map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
      </select>
      <Input value={job} onChange={setJob} label="Job description" textarea rows={8} placeholder="Paste the full job advert here" />
      <AiConsent ai={ai}>
        Send my resume text and the pasted job to Groq, our AI provider. Your name, contact details, links and the
        names of companies and colleges are left out.
      </AiConsent>
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="submit" className="btn btn-primary" disabled={running || !ai.agreed || !resumeId || Boolean(problem)}>
          {running ? <Spinner size={16} label={working} /> : <Sparkles size={16} aria-hidden="true" />} {button}
        </button>
        <span className="text-[14px] text-pencil">{ai.left} of {ai.limit} AI requests left today</span>
      </div>
      {job && problem && <p className="text-[14px] text-pencil mt-2">{problem}</p>}
      {running && <p role="status" className="text-[14px] text-pencil mt-2">{working}… this can take up to a minute.</p>}
      {error && <p role="alert" className="text-[14px] text-danger mt-2">{error}</p>}
    </form>
  );
};

export default AiJobForm;
