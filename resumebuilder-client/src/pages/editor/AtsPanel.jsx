import { useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import { analyzeResume, extraTips, scoreLabel } from "../../util/ats";
import JobMatchPanel from "./JobMatchPanel.jsx";

// Shows the ATS score, what to fix, and (optionally) keyword match against a job description
const AtsPanel = ({ resume, saveNow }) => {
  const [jobDescription, setJobDescription] = useState("");
  const { score, checks, match } = useMemo(() => analyzeResume(resume, jobDescription), [resume, jobDescription]);
  const tips = useMemo(() => extraTips(resume), [resume]);
  const failing = checks.filter((c) => !c.passed);
  const passing = checks.filter((c) => c.passed);

  return (
    <div>
      <div className="flex items-end gap-4">
        <p className="font-display text-[64px] font-extrabold leading-none tabular-nums" aria-label={`Score ${score} out of 100`}>
          <span className="mark">{score}</span>
          <span className="text-[24px] text-pencil font-bold">/100</span>
        </p>
        <p className="pb-2 text-[18px] font-semibold">{scoreLabel(score)}</p>
      </div>
      <div className="mt-3 h-2 bg-desk rounded-full overflow-hidden" aria-hidden="true">
        <div className="h-full bg-ink rounded-full transition-[width] duration-500" style={{ width: `${score}%` }} />
      </div>

      {failing.length > 0 && (
        <section className="mt-7">
          <h3 className="text-[17px] font-bold mb-2">Fix these ({failing.length})</h3>
          <ul className="flex flex-col gap-3">
            {failing.map((c) => (
              <li key={c.id} className="flex gap-3">
                <X size={18} className="text-danger shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-semibold">{c.label} <span className="text-pencil font-normal text-[14px]">+{c.weight}</span></p>
                  <p className="text-[15px] text-ink-soft">{c.tip}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {tips.length > 0 && (
        <section className="mt-7">
          <h3 className="text-[17px] font-bold">Also worth a look</h3>
          <p className="text-[14px] text-pencil mb-2">These don't change the score.</p>
          <ul className="flex flex-col gap-1.5 list-disc pl-5 text-[15px] text-ink-soft">
            {tips.map((t) => <li key={t}>{t}</li>)}
          </ul>
        </section>
      )}

      {passing.length > 0 && (
        <section className="mt-7">
          <h3 className="text-[17px] font-bold mb-2">Done ({passing.length})</h3>
          <ul className="flex flex-col gap-1.5">
            {passing.map((c) => (
              <li key={c.id} className="flex gap-3 text-ink-soft">
                <Check size={18} className="text-ok shrink-0 mt-0.5" aria-hidden="true" />
                {c.label}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8 pt-6 border-t border-rule">
        <h3 className="text-[17px] font-bold">Compare with a job</h3>
        <p className="text-[14px] text-pencil mb-3">Paste the job description. The keyword match runs in your browser and sends nothing.</p>
        <label htmlFor="jd" className="sr-only">Job description</label>
        <textarea
          id="jd"
          className="field min-h-[130px]"
          value={jobDescription}
          onChange={(e) => setJobDescription(e.target.value)}
          placeholder="We're hiring a Java backend developer with Spring Boot, REST APIs, MySQL…"
        />
        {match && (
          <div className="mt-4">
            <p className="font-semibold">
              Keyword match: <span className="mark">{match.percent}%</span>
            </p>
            {match.missing.length > 0 && (
              <>
                <p className="text-[14px] text-ink-soft mt-2">Missing from your resume. Add the ones that are true for you:</p>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {match.missing.map((k) => (
                    <li key={k} className="tag !bg-[#F1E3E2]">{k}</li>
                  ))}
                </ul>
              </>
            )}
            {match.matched.length > 0 && (
              <>
                <p className="text-[14px] text-ink-soft mt-3">Already on your resume:</p>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {match.matched.map((k) => (
                    <li key={k} className="tag !bg-[#E3F1E8]">{k}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
        {resume.id && saveNow && <JobMatchPanel resumeId={resume.id} jobDescription={jobDescription} saveNow={saveNow} />}
      </section>
    </div>
  );
};

export default AtsPanel;
