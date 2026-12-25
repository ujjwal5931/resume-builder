import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { Copy, Download, Plus, Sparkles, Trash2, TriangleAlert } from "lucide-react";
import Navbar from "../components/Navbar.jsx";
import Modal from "../components/Modal.jsx";
import Input from "../components/Input.jsx";
import Spinner from "../components/Spinner.jsx";
import AiJobForm from "../components/AiJobForm.jsx";
import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { generatePdfBlob, getErrorMessage } from "../util/helper";
import { timeAgo } from "../util/time";
import { useAi } from "../util/useAi";
import { useAutosave, waitForPendingSaves } from "../util/useAutosave";

const MAX_CHARS = 6000;

const STATE_TEXT = { saved: "Saved", saving: "Saving…", unsaved: "Unsaved changes" };

const Editor = ({ initial, warnings, onChange, onDelete }) => {
  const { resume: saved, saveState, load, change, saveNow } = useAutosave(initial.id, API_PATHS.LETTERS.ONE);
  const [makingPdf, setMakingPdf] = useState(false);
  const pageRef = useRef(null);
  const { title, body } = saved || initial;

  // Only once: from here on the letter on screen is the newest one
  const first = useRef(initial);
  useEffect(() => load(first.current), [load]);

  const set = (key, value) => {
    change((letter) => ({ ...letter, [key]: value }));
    onChange({ ...(saved || initial), [key]: value });
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(body);
      toast.success("Copied");
    } catch {
      toast.error("Your browser blocked copying. Select the text and copy it yourself.");
    }
  };

  const download = async () => {
    setMakingPdf(true);
    try {
      const url = URL.createObjectURL(await generatePdfBlob(pageRef.current));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${title.trim() || "Cover letter"}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error("Couldn't make the PDF. Try again.");
    } finally {
      setMakingPdf(false);
    }
  };

  return (
    <section className="panel !rounded-2xl p-5 md:p-7" aria-label="Edit letter">
      {warnings.length > 0 && (
        <div role="status" className="mb-5 rounded-lg bg-highlight-soft p-4 text-[15px]">
          <p className="font-semibold">Check these before you send it</p>
          {warnings.map((w) => (
            <p key={w} className="mt-1 flex gap-2"><TriangleAlert size={16} className="shrink-0 mt-1" aria-hidden="true" /> {w}</p>
          ))}
        </div>
      )}
      <Input value={title} onChange={(v) => set("title", v)} label="Name" maxLength={120} hint="Only you see this name." />
      <Input value={body} onChange={(v) => set("body", v)} label="Letter" textarea rows={18} maxLength={MAX_CHARS} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-secondary" onClick={copy} disabled={!body.trim()}><Copy size={16} aria-hidden="true" /> Copy</button>
        <button type="button" className="btn btn-primary" onClick={download} disabled={makingPdf || !body.trim()}>
          {makingPdf ? <Spinner size={16} label="Making the PDF" /> : <Download size={16} aria-hidden="true" />} PDF
        </button>
        <button type="button" className="btn btn-ghost !text-danger" onClick={() => onDelete(saveNow)}><Trash2 size={16} aria-hidden="true" /> Delete</button>
        <span className={`text-[14px] ${saveState.status === "error" ? "text-danger" : "text-pencil"}`} role="status">
          {saveState.status === "error" ? saveState.error : STATE_TEXT[saveState.status]}
          {saveState.status === "error" && <button type="button" className="link ml-2 cursor-pointer" onClick={saveNow}>Try again</button>}
        </span>
      </div>

      {/* The page the PDF is made from, kept off screen */}
      <div className="fixed left-[-10000px] top-0" aria-hidden="true">
        <div ref={pageRef} style={{ width: 794, padding: "80px 76px", background: "#ffffff", color: "#14213d", fontSize: 15, lineHeight: 1.6 }}>
          {body.split("\n").map((line, i) => (
            <p key={i} style={{ minHeight: 24, overflowWrap: "anywhere" }}>{line}</p>
          ))}
        </div>
      </div>
    </section>
  );
};

const CoverLetters = () => {
  const ai = useAi();
  const [letters, setLetters] = useState(null);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState(null);
  const [warnings, setWarnings] = useState({}); // letter id -> what to check, only for new drafts
  const [openAi, setOpenAi] = useState(false);
  const [deleting, setDeleting] = useState(null); // saves the open letter, so nothing is saved after the delete

  useEffect(() => {
    waitForPendingSaves()
      .then(() => axiosInstance.get(API_PATHS.LETTERS.ALL))
      .then((res) => {
        setLetters(res.data);
        setOpenId((id) => id || res.data[0]?.id || null);
      })
      .catch((err) => setError(getErrorMessage(err, "Couldn't load your letters")));
  }, []);

  const add = (letter) => {
    setLetters((list) => [letter, ...list]);
    setOpenId(letter.id);
  };

  const blank = async () => {
    try {
      const res = await axiosInstance.post(API_PATHS.LETTERS.ALL, { title: "Cover letter", body: "" });
      add(res.data);
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't make the letter"));
    }
  };

  const remove = async () => {
    setDeleting(null);
    try {
      await deleting();
      await axiosInstance.delete(API_PATHS.LETTERS.ONE(openId));
      const rest = letters.filter((l) => l.id !== openId);
      setLetters(rest);
      setOpenId(rest[0]?.id || null);
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't delete the letter"));
    }
  };

  const letter = letters?.find((l) => l.id === openId);

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-[1320px] mx-auto px-4 md:px-6 py-8 md:py-12">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <h1 className="text-[34px] md:text-[42px] font-extrabold leading-tight">Cover letters</h1>
            <p className="text-ink-soft mt-1">One for each job. Changes save by themselves; copy it or download a PDF when it is ready.</p>
          </div>
          {letters && (
            <div className="flex flex-wrap gap-2">
              {ai.enabled && (
                <button type="button" className="btn btn-primary !rounded-full" onClick={() => setOpenAi(true)}>
                  <Sparkles size={17} aria-hidden="true" /> Write with AI
                </button>
              )}
              <button type="button" className="btn btn-secondary !rounded-full" onClick={blank}>
                <Plus size={18} aria-hidden="true" /> Blank letter
              </button>
            </div>
          )}
        </div>

        {error && <p role="alert" className="text-danger">{error}</p>}
        {!letters && !error && <div className="py-24 flex justify-center"><Spinner label="Loading letters" /></div>}
        {letters?.length === 0 && (
          <div className="panel !rounded-3xl p-8 max-w-xl">
            <h2 className="text-[24px] font-extrabold">No letters yet</h2>
            <p className="mt-2 text-ink-soft">
              {ai.enabled ? "Paste a job and the AI writes a first draft from your resume, or start with a blank page." : "Start with a blank page."}
            </p>
          </div>
        )}
        {letters?.length > 0 && (
          <div className="grid gap-6 lg:grid-cols-[280px_1fr] items-start">
            <nav aria-label="Your letters">
              <ul className="flex flex-col gap-2">
                {letters.map((l) => (
                  <li key={l.id}>
                    <button
                      type="button"
                      onClick={() => setOpenId(l.id)}
                      aria-current={l.id === openId ? "true" : undefined}
                      className={`w-full text-left rounded-xl border px-4 py-3 cursor-pointer ${l.id === openId ? "bg-paper border-ink" : "bg-paper/50 border-rule hover:border-pencil"}`}
                    >
                      <span className="block font-semibold truncate">{l.title || "Cover letter"}</span>
                      <span className="block text-[13px] text-pencil">{timeAgo(l.updatedAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
            {letter && (
              <Editor
                key={letter.id}
                initial={letter}
                warnings={warnings[letter.id] || []}
                onChange={(next) => setLetters((list) => list.map((l) => (l.id === next.id ? next : l)))}
                onDelete={(saveNow) => setDeleting(() => saveNow)}
              />
            )}
          </div>
        )}
      </main>

      <Modal isOpen={openAi} onClose={() => setOpenAi(false)} title="Write with AI">
        <div className="p-5">
          <AiJobForm
            ai={ai}
            path={API_PATHS.AI.COVER_LETTER}
            button="Write a draft"
            working="Writing"
            onDone={({ draft }) => {
              setWarnings((w) => ({ ...w, [draft.letter.id]: draft.warnings }));
              add(draft.letter);
              setOpenAi(false);
            }}
          />
        </div>
      </Modal>

      <Modal isOpen={Boolean(deleting)} onClose={() => setDeleting(null)} title="Delete this letter?">
        <div className="p-5">
          <p className="text-ink-soft">"{letter?.title}" will be deleted for good.</p>
          <div className="flex justify-end gap-2 mt-6">
            <button type="button" className="btn btn-secondary" onClick={() => setDeleting(null)}>Keep it</button>
            <button type="button" className="btn btn-danger" onClick={remove}>Delete letter</button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default CoverLetters;
