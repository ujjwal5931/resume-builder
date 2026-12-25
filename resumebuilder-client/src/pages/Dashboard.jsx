import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { Copy, Eye, FileText, Gauge, Link2, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import Navbar from "../components/Navbar.jsx";
import Modal from "../components/Modal.jsx";
import Input from "../components/Input.jsx";
import Spinner from "../components/Spinner.jsx";
import RenderResume from "../components/ResumeTemplates/RenderResume.jsx";
import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { getErrorMessage } from "../util/helper";
import { waitForPendingSaves } from "../util/useAutosave";
import { analyzeResume } from "../util/ats";
import { timeAgo } from "../util/time";
import { useAppContext } from "../context/AppContext";
import { Reveal, ScoreRing } from "../components/fx.jsx";

const CARD_WIDTH = 236;

const Stat = ({ icon: Icon, label, value }) => (
  <div className="panel !rounded-2xl px-3.5 py-3 sm:px-5 sm:py-4 flex items-center gap-4">
    <span className="hidden sm:inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-highlight/70 text-ink">
      <Icon size={18} />
    </span>
    <div>
      <p className="font-display text-[22px] sm:text-[26px] font-extrabold leading-none">{value}</p>
      <p className="mt-1 text-[12px] sm:text-[13px] text-pencil leading-tight">{label}</p>
    </div>
  </div>
);

const ResumeCard = ({ resume, onDuplicate, onDelete }) => {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const score = useMemo(() => analyzeResume(resume).score, [resume]);

  useEffect(() => {
    const close = (e) => menuRef.current && !menuRef.current.contains(e.target) && setMenuOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <Reveal as="li" className="group">
      <div
        onClick={() => navigate(`/resume/${resume.id}`)}
        className="relative block sheet lift overflow-hidden cursor-pointer"
        style={{ width: CARD_WIDTH, height: CARD_WIDTH * 1.414 }}
        aria-hidden="true"
      >
        <div className="pointer-events-none" aria-hidden="true">
          <RenderResume
            templateId={resume.template?.theme}
            resumeData={resume}
            colorPalette={resume.template?.colorPalette}
            containerWidth={CARD_WIDTH}
          />
        </div>
        <div className="absolute bottom-2.5 right-2.5 rounded-full bg-paper/95 p-1 shadow-[0_6px_16px_-8px_rgba(20,33,61,0.5)]" title={`ATS score ${score} out of 100`}>
          <ScoreRing score={score} size={42} stroke={4} />
        </div>
        <div className="absolute inset-0 bg-ink/0 group-hover:bg-ink/5 transition-colors" />
      </div>
      <div className="mt-3 flex items-start justify-between gap-2" style={{ width: CARD_WIDTH }}>
        <div className="min-w-0">
          <Link to={`/resume/${resume.id}`} className="font-semibold text-[16px] block truncate hover:underline" aria-label={`Open ${resume.title}`}>
            {resume.title}
          </Link>
          <p className="text-[14px] text-pencil">Edited {timeAgo(resume.updatedAt)}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {resume.shared && (
              <span className="tag" title="Public link is on">
                <Link2 size={12} /> {resume.viewCount || 0} view{resume.viewCount === 1 ? "" : "s"}
              </span>
            )}
          </div>
        </div>
        <div className="relative" ref={menuRef}>
          <button className="btn btn-ghost !p-1.5" onClick={() => setMenuOpen(!menuOpen)} aria-label={`More actions for ${resume.title}`} aria-haspopup="menu" aria-expanded={menuOpen}>
            <MoreHorizontal size={18} />
          </button>
          {menuOpen && (
            <div role="menu" className="absolute right-0 bottom-9 w-44 panel shadow-lg py-1 z-20">
              <button role="menuitem" className="w-full flex items-center gap-2 px-3 py-2 hover:bg-desk cursor-pointer" onClick={() => { setMenuOpen(false); onDuplicate(resume); }}>
                <Copy size={16} /> Duplicate
              </button>
              {resume.shared && (
                <a role="menuitem" href={`/r/${resume.shareId}`} target="_blank" rel="noopener noreferrer" className="w-full flex items-center gap-2 px-3 py-2 hover:bg-desk">
                  <Eye size={16} /> View public page
                </a>
              )}
              <button role="menuitem" className="w-full flex items-center gap-2 px-3 py-2 text-danger hover:bg-desk cursor-pointer" onClick={() => { setMenuOpen(false); onDelete(resume); }}>
                <Trash2 size={16} /> Delete
              </button>
            </div>
          )}
        </div>
      </div>
    </Reveal>
  );
};

const Dashboard = () => {
  const navigate = useNavigate();
  const { user } = useAppContext();
  const [resumes, setResumes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openCreate, setOpenCreate] = useState(false);
  const [title, setTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fetchResumes = async () => {
    try {
      await waitForPendingSaves(); // an editor that was just closed may still be saving
      const response = await axiosInstance.get(API_PATHS.RESUME.GET_ALL);
      setResumes(response.data);
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't load your resumes"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResumes();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!title.trim()) return toast.error("Give your resume a name");
    setCreating(true);
    try {
      const response = await axiosInstance.post(API_PATHS.RESUME.CREATE, { title });
      navigate(`/resume/${response.data.id}`);
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't create the resume"));
    } finally {
      setCreating(false);
    }
  };

  const handleDuplicate = async (resume) => {
    try {
      await axiosInstance.post(API_PATHS.RESUME.DUPLICATE(resume.id));
      toast.success(`Duplicated "${resume.title}"`);
      fetchResumes();
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't duplicate the resume"));
    }
  };

  const handleDelete = async () => {
    try {
      await axiosInstance.delete(API_PATHS.RESUME.DELETE(deleteTarget.id));
      toast.success(`Deleted "${deleteTarget.title}"`);
      setDeleteTarget(null);
      fetchResumes();
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't delete the resume"));
    }
  };

  const firstName = user?.name?.split(" ")[0];
  const best = useMemo(() => resumes.reduce((m, r) => Math.max(m, analyzeResume(r).score), 0), [resumes]);
  const views = resumes.reduce((n, r) => n + (r.shared ? r.viewCount || 0 : 0), 0);

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-[1320px] mx-auto px-4 md:px-6 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <p className="eyebrow">Your desk</p>
            <h1 className="mt-2 text-[38px] md:text-[46px] font-extrabold leading-[1.02] tracking-[-0.02em]">
              {firstName ? <>Hi {firstName}, <span className="accent font-normal text-[1.1em]">your resumes.</span></> : "Your resumes"}
            </h1>
            <p className="text-ink-soft mt-2">Keep one version for each kind of job you apply to.</p>
          </div>
          <button className="btn btn-primary !rounded-full !px-6" onClick={() => setOpenCreate(true)}>
            <Plus size={18} /> New resume
          </button>
        </div>

        {!loading && resumes.length > 0 && (
          <div className="mb-12 grid grid-cols-3 gap-3 sm:gap-4">
            <Stat icon={FileText} label={resumes.length === 1 ? "resume" : "resumes"} value={resumes.length} />
            <Stat icon={Gauge} label="best ATS score" value={best} />
            <Stat icon={Link2} label="views on shared links" value={views} />
          </div>
        )}

        {loading ? (
          <div className="py-24 flex justify-center"><Spinner label="Loading resumes" /></div>
        ) : resumes.length === 0 ? (
          <div className="panel !rounded-3xl p-10 max-w-xl relative overflow-hidden">
            <div aria-hidden="true" className="absolute -right-16 -top-16 size-48 rounded-full bg-highlight/40 blur-2xl" />
            <p className="eyebrow relative">Empty desk</p>
            <h2 className="relative mt-2 text-[28px] font-extrabold">Start your <span className="accent font-normal text-[1.1em]">first</span> resume</h2>
            <p className="mt-2 text-ink-soft">Give it a name, like "Backend developer" or "Internships 2026". You can add more versions later.</p>
            <button className="btn btn-primary !rounded-full mt-6" onClick={() => setOpenCreate(true)}>
              <Plus size={18} /> New resume
            </button>
          </div>
        ) : (
          <ul className="flex flex-wrap gap-x-8 gap-y-10">
            <li>
              <button
                onClick={() => setOpenCreate(true)}
                className="group/new flex flex-col items-center justify-center gap-3 rounded-[4px] border-2 border-dashed border-[#c9c1b2] bg-paper/40 text-pencil hover:text-ink hover:border-ink hover:bg-paper transition-colors cursor-pointer"
                style={{ width: CARD_WIDTH, height: CARD_WIDTH * 1.414 }}
              >
                <span className="inline-flex size-12 items-center justify-center rounded-full bg-highlight text-ink transition-transform group-hover/new:rotate-90">
                  <Plus size={24} />
                </span>
                <span className="font-semibold">New resume</span>
              </button>
            </li>
            {resumes.map((resume) => (
              <ResumeCard key={resume.id} resume={resume} onDuplicate={handleDuplicate} onDelete={setDeleteTarget} />
            ))}
          </ul>
        )}
      </main>

      <Modal isOpen={openCreate} onClose={() => setOpenCreate(false)} title="New resume">
        <form onSubmit={handleCreate} className="p-5">
          <Input value={title} onChange={setTitle} label="Name" placeholder="Backend developer" maxLength={100} hint="Only you see this name." />
          <button type="submit" className="btn btn-primary w-full" disabled={creating}>
            {creating && <Spinner size={16} label="Creating" />}
            Create resume
          </button>
        </form>
      </Modal>

      <Modal isOpen={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Delete this resume?">
        <div className="p-5">
          <p className="text-ink-soft">
            "{deleteTarget?.title}" will be deleted for good{deleteTarget?.shared ? ", and its public link will stop working" : ""}.
          </p>
          <div className="flex justify-end gap-2 mt-6">
            <button className="btn btn-secondary" onClick={() => setDeleteTarget(null)}>Keep it</button>
            <button className="btn btn-danger" onClick={handleDelete}>Delete resume</button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default Dashboard;
