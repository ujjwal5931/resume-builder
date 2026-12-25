import { useEffect, useRef, useState } from "react";
import { Sparkles, TriangleAlert, Undo2 } from "lucide-react";
import axiosInstance from "../../util/axiosConfig";
import { API_PATHS } from "../../util/apiPaths";
import { getErrorMessage } from "../../util/helper";
import { AI_TIMEOUT_MS } from "../../util/useAi";
import AiConsent from "../../components/AiConsent.jsx";
import Spinner from "../../components/Spinner.jsx";

const MIN_CHARS = 20;

/**
 * Suggests better wording for one text of the resume. Nothing changes until the user picks a suggestion;
 * a copy of the resume is kept first, and the change can be undone.
 */
const ImproveText = ({ ai, resumeId, section, text = "", saveNow, onUse }) => {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [asked, setAsked] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [used, setUsed] = useState(null); // { before, after }

  // The text on screen right now, also while a request is running
  const current = useRef(text);
  useEffect(() => {
    current.current = text;
  });

  const ask = async () => {
    setBusy("ask");
    setError("");
    setSuggestions([]);
    setUsed(null);
    try {
      const res = await axiosInstance.post(
        API_PATHS.AI.IMPROVE,
        { resumeId, section, text: text.trim(), consent: ai.agreed },
        { timeout: AI_TIMEOUT_MS }
      );
      setAsked(text);
      setSuggestions(res.data.suggestions);
      ai.setAllowance(res.data.allowance);
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't get suggestions. Try again."));
    } finally {
      setBusy("");
    }
  };

  const use = async (suggestion) => {
    setBusy("use");
    setError("");
    try {
      if (!(await saveNow())) throw new Error("not saved");
      await axiosInstance.post(API_PATHS.RESUME.VERSIONS(resumeId), { beforeAi: true });
      if (current.current !== asked) {
        setError("You changed the text after asking, so nothing was replaced. Ask again.");
        return;
      }
      onUse(suggestion.text);
      setUsed({ before: asked, after: suggestion.text });
      setSuggestions([]);
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't keep a copy of your resume first, so nothing was replaced. Try again."));
    } finally {
      setBusy("");
    }
  };

  const undo = () => {
    onUse(used.before);
    setUsed(null);
  };

  if (!open) {
    return (
      <button type="button" className="btn btn-secondary btn-sm !rounded-full mb-4" onClick={() => setOpen(true)}>
        <Sparkles size={15} aria-hidden="true" /> Improve with AI
      </button>
    );
  }

  const tooShort = text.trim().length < MIN_CHARS;
  return (
    <section className="mb-4 rounded-lg border border-rule p-4" aria-label="Improve with AI">
      <AiConsent ai={ai}>
        Send this text and the role you want to Groq, our AI provider. Emails, phone numbers, links and your name are taken out.
      </AiConsent>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <button type="button" className="btn btn-primary btn-sm !rounded-full !px-4" onClick={ask} disabled={Boolean(busy) || !ai.agreed || tooShort}>
          {busy === "ask" ? <Spinner size={15} label="Writing" /> : <Sparkles size={15} aria-hidden="true" />} Suggest wording
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Close</button>
        <span className="text-[14px] text-pencil">{ai.left} of {ai.limit} left today</span>
      </div>
      {tooShort && <p className="text-[14px] text-pencil mt-2">Write at least {MIN_CHARS} characters first.</p>}
      {error && <p role="alert" className="text-[14px] text-danger mt-2">{error}</p>}

      {suggestions.length > 0 && (
        <ul className="mt-4 flex flex-col gap-3">
          {suggestions.map((s, i) => (
            <li key={i} className="rounded-lg bg-desk p-3">
              <p className="whitespace-pre-line break-words text-[15px]">{s.text}</p>
              {s.warnings.map((w) => (
                <p key={w} className="mt-2 flex gap-2 text-[14px] text-[#8a6500]">
                  <TriangleAlert size={16} className="shrink-0 mt-0.5" aria-hidden="true" /> {w}
                </p>
              ))}
              <button type="button" className="btn btn-secondary btn-sm mt-3" onClick={() => use(s)} disabled={Boolean(busy)}>
                Use this
              </button>
            </li>
          ))}
        </ul>
      )}
      {used && text === used.after && (
        <p role="status" className="mt-3 flex flex-wrap items-center gap-2 text-[14px]">
          Text replaced. Read it once and fix anything that isn't true.
          <button type="button" className="btn btn-secondary btn-sm" onClick={undo}>
            <Undo2 size={15} aria-hidden="true" /> Undo
          </button>
        </p>
      )}
    </section>
  );
};

export default ImproveText;
