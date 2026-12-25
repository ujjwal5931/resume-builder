import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Check, Plus, Sparkles, Trash2, Wrench } from "lucide-react";
import Navbar from "../components/Navbar.jsx";
import Modal from "../components/Modal.jsx";
import Input from "../components/Input.jsx";
import Spinner from "../components/Spinner.jsx";
import AiJobForm from "../components/AiJobForm.jsx";
import AiConsent from "../components/AiConsent.jsx";
import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { getErrorMessage } from "../util/helper";
import { timeAgo } from "../util/time";
import { AI_TIMEOUT_MS, useAi } from "../util/useAi";

const KINDS = { technical: "Technical", behaviour: "Behaviour", resume: "About your resume" };
const MIN_ANSWER = 20;
const MAX_ANSWER = 3000;

const Points = ({ title, items, icon: Icon, color }) =>
  items?.length > 0 && (
    <div className="mt-3">
      <h4 className="font-semibold text-[15px]">{title}</h4>
      <ul className="mt-1 flex flex-col gap-1">
        {items.map((text) => (
          <li key={text} className="flex gap-2 text-[15px]"><Icon size={16} className={`shrink-0 mt-1 ${color}`} aria-hidden="true" /> {text}</li>
        ))}
      </ul>
    </div>
  );

const Question = ({ ai, sessionId, index, question, busy, setBusy, onAnswered }) => {
  const [answer, setAnswer] = useState(question.answer || "");
  const [showTip, setShowTip] = useState(false);
  const [error, setError] = useState("");
  const mine = busy === index;

  const ask = async () => {
    setBusy(index);
    setError("");
    try {
      const res = await axiosInstance.post(
        API_PATHS.AI.ANSWER(sessionId, index),
        { answer: answer.trim(), consent: ai.agreed },
        { timeout: AI_TIMEOUT_MS }
      );
      ai.setAllowance(res.data.allowance);
      onAnswered(res.data.session);
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't get feedback. Try again."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <li className="panel !rounded-2xl p-5">
      <span className="tag">{KINDS[question.kind] || "Question"}</span>
      <h3 className="mt-2 text-[18px] font-bold break-words">{index + 1}. {question.question}</h3>
      {question.tip && (
        <div className="mt-1">
          <button type="button" className="link text-[14px] cursor-pointer" onClick={() => setShowTip(!showTip)} aria-expanded={showTip}>
            {showTip ? "Hide the tip" : "Show a tip"}
          </button>
          {showTip && <p className="text-[15px] text-ink-soft mt-1">{question.tip}</p>}
        </div>
      )}
      <div className="mt-3">
        <Input value={answer} onChange={setAnswer} label={`Your answer to question ${index + 1}`} textarea rows={5} maxLength={MAX_ANSWER} placeholder="Write it the way you would say it" />
      </div>
      {ai.enabled && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={ask} disabled={busy !== null || !ai.agreed || answer.trim().length < MIN_ANSWER}>
          {mine ? <Spinner size={15} label="Reading your answer" /> : <Sparkles size={15} aria-hidden="true" />} Get feedback
        </button>
      )}
      {error && <p role="alert" className="text-[14px] text-danger mt-2">{error}</p>}
      {question.feedback && (
        <div role="status" className="mt-2">
          <Points title="Good" items={question.feedback.good} icon={Check} color="text-ok" />
          <Points title="Make it stronger" items={question.feedback.improve} icon={Wrench} color="text-pencil" />
          {answer.trim() !== question.answer && <p className="mt-2 text-[14px] text-pencil">This feedback is for your earlier answer.</p>}
        </div>
      )}
    </li>
  );
};

const InterviewPrep = () => {
  const ai = useAi();
  const [sessions, setSessions] = useState(null);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState(null);
  const [openNew, setOpenNew] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(null); // the question waiting for feedback

  useEffect(() => {
    axiosInstance
      .get(API_PATHS.AI.INTERVIEWS)
      .then((res) => {
        setSessions(res.data);
        setOpenId((id) => id || res.data[0]?.id || null);
      })
      .catch((err) => setError(getErrorMessage(err, "Couldn't load your practice")));
  }, []);

  const remove = async () => {
    setDeleting(false);
    try {
      await axiosInstance.delete(API_PATHS.AI.INTERVIEW(openId));
      const rest = sessions.filter((s) => s.id !== openId);
      setSessions(rest);
      setOpenId(rest[0]?.id || null);
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't delete this practice"));
    }
  };

  const session = sessions?.find((s) => s.id === openId);

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-[900px] mx-auto px-4 md:px-6 py-8 md:py-12">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <h1 className="text-[34px] md:text-[42px] font-extrabold leading-tight">Interview practice</h1>
            <p className="text-ink-soft mt-1">Questions made from a job advert and your resume.</p>
          </div>
          {sessions && ai.enabled && (
            <button type="button" className="btn btn-primary !rounded-full" onClick={() => setOpenNew(true)}>
              <Plus size={18} aria-hidden="true" /> New practice
            </button>
          )}
        </div>

        {error && <p role="alert" className="text-danger">{error}</p>}
        {!sessions && !error && <div className="py-24 flex justify-center"><Spinner label="Loading practice" /></div>}
        {sessions?.length === 0 && (
          <div className="panel !rounded-3xl p-8 max-w-xl">
            <h2 className="text-[24px] font-extrabold">No practice yet</h2>
            <p className="mt-2 text-ink-soft">
              {ai.enabled ? "Paste a job advert to get eight questions you could be asked. Write your answers and ask for feedback."
                : ai.loaded ? "This needs the AI, which is off on this server right now." : "Paste a job advert to get questions you could be asked."}
            </p>
          </div>
        )}

        {session && (
          <>
            <div className="flex flex-wrap items-end gap-3 mb-5">
              <div className="flex-1 min-w-[220px]">
                <label htmlFor="session" className="field-label">Practice for</label>
                <select id="session" className="field" value={openId} onChange={(e) => setOpenId(e.target.value)} disabled={busy !== null}>
                  {sessions.map((s) => <option key={s.id} value={s.id}>{s.jobTitle || "A job"} ({timeAgo(s.createdAt)})</option>)}
                </select>
              </div>
              <button type="button" className="btn btn-ghost !text-danger" onClick={() => setDeleting(true)} disabled={busy !== null}>
                <Trash2 size={16} aria-hidden="true" /> Delete
              </button>
            </div>
            {ai.enabled && (
              <div className="mb-5">
                <AiConsent ai={ai}>
                  Send the answers I ask feedback for to Groq, our AI provider. Emails, phone numbers, links and your name are taken out.
                </AiConsent>
                <p className="text-[14px] text-pencil mt-2">
                  {ai.left} of {ai.limit} AI requests left today. An answer is saved when you ask for feedback.
                </p>
              </div>
            )}
            <ol className="flex flex-col gap-4">
              {session.questions.map((q, i) => (
                <Question
                  key={`${session.id}-${i}`}
                  ai={ai}
                  sessionId={session.id}
                  index={i}
                  question={q}
                  busy={busy}
                  setBusy={setBusy}
                  onAnswered={(saved) => setSessions((list) => list.map((s) => (s.id === saved.id ? saved : s)))}
                />
              ))}
            </ol>
          </>
        )}
      </main>

      <Modal isOpen={openNew} onClose={() => setOpenNew(false)} title="New practice">
        <div className="p-5">
          <AiJobForm
            ai={ai}
            path={API_PATHS.AI.INTERVIEWS}
            button="Make questions"
            working="Thinking of questions"
            onDone={({ session: made }) => {
              setSessions((list) => [made, ...list]);
              setOpenId(made.id);
              setOpenNew(false);
            }}
          />
        </div>
      </Modal>

      <Modal isOpen={deleting} onClose={() => setDeleting(false)} title="Delete this practice?">
        <div className="p-5">
          <p className="text-ink-soft">The questions, your answers and the feedback will be deleted for good.</p>
          <div className="flex justify-end gap-2 mt-6">
            <button type="button" className="btn btn-secondary" onClick={() => setDeleting(false)}>Keep it</button>
            <button type="button" className="btn btn-danger" onClick={remove}>Delete practice</button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default InterviewPrep;
