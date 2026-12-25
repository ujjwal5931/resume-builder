import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { ArrowRight, Briefcase, CalendarClock, Copy, Eye, FileText, FileUp, Gauge, Globe, Link2, Mail, MessagesSquare, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import Navbar from "../components/Navbar.jsx";
import ImportResume from "../components/ImportResume.jsx";
import PageHeader from "../components/PageHeader.jsx";
import Modal from "../components/Modal.jsx";
import Input from "../components/Input.jsx";
import Spinner from "../components/Spinner.jsx";
import RenderResume from "../components/ResumeTemplates/RenderResume.jsx";
import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { getErrorMessage } from "../util/helper";
import { waitForPendingSaves } from "../util/useAutosave";
import { analyzeResume } from "../util/ats";
import { isDue } from "../util/applications";
import { timeAgo } from "../util/time";
import { useAi } from "../util/useAi";
import { useViewportWidth } from "../util/useViewportWidth";
import { useAppContext } from "../context/AppContext";
import { Reveal, ScoreRing } from "../components/fx.jsx";

const CARD_WIDTH = 236;

// What comes after the resume
const TOOLS = [
  { to: "/applications", icon: Briefcase, title: "Track your jobs", text: "Save adverts, note where you applied, and get a date to follow up." },
  { to: "/cover-letters", icon: Mail, title: "Write a letter", text: "One for each job, from your resume or from a blank page." },
  { to: "/interview", icon: MessagesSquare, title: "Practise questions", text: "See what you could be asked, and get feedback on your answers." },
  { to: "/portfolio", icon: Globe, title: "Publish a portfolio", text: "One public page with your projects and links, made from your resume." },
];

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

const ResumeCard = ({ resume, width, onDuplicate, onDelete }) => {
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
        style={{ width, height: width * 1.414 }}
        aria-hidden="true"
      >
        <div className="pointer-events-none" aria-hidden="true">
          <RenderResume
            templateId={resume.template?.theme}
            resumeData={resume}
            colorPalette={resume.template?.colorPalette}
            containerWidth={width}
          />
        </div>
        <div className="absolute bottom-2.5 right-2.5 rounded-full bg-paper/95 p-1 shadow-[0_6px_16px_-8px_rgba(20,33,61,0.5)]" title={`ATS score ${score} out of 100`}>
          <ScoreRing score={score} size={42} stroke={4} />
        </div>
        <div className="absolute inset-0 bg-ink/0 group-hover:bg-ink/5 transition-colors" />
      </div>
      <div className="mt-3 flex items-start justify-between gap-2" style={{ width }}>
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
  const ai = useAi();
  const vw = useViewportWidth();
  const [resumes, setResumes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [followUps, setFollowUps] = useState(0);
  const [openImport, setOpenImport] = useState(false);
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
    axiosInstance
      .get(API_PATHS.APPLICATIONS.ALL)
      .then((res) => setFollowUps(res.data.filter(isDue).length))
      .catch(() => {}); // only a reminder; the page works without it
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
  // phones show two cards next to each other
  const cardWidth = vw < 640 ? Math.floor((vw - 32 - 16) / 2) : CARD_WIDTH;
  const views = resumes.reduce((n, r) => n + (r.shared ? r.viewCount || 0 : 0), 0);

  const importButton = ai.enabled && (
    <button className="btn btn-secondary !rounded-full" onClick={() => setOpenImport(true)}>
      <FileUp size={17} aria-hidden="true" /> Import a file
    </button>
  );

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-[1320px] mx-auto px-4 md:px-6 py-8 md:py-12">
        <PageHeader
          eyebrow="Your desk"
          title={firstName ? <>Hi {firstName}, <span className="accent font-normal text-[1.1em]">your resumes.</span></> : "Your resumes"}
          actions={
            <div className="flex flex-wrap gap-2">
              {importButton}
              <button className="btn btn-primary !rounded-full !px-6" onClick={() => setOpenCreate(true)}>
                <Plus size={18} /> New resume
              </button>
            </div>
          }
        >
          Keep one version for each kind of job you apply to.
        </PageHeader>

        {followUps > 0 && (
          <Link to="/applications" className="group mb-6 flex items-center gap-3 rounded-2xl bg-highlight-soft border border-[#e8d98a] px-4 py-3 font-semibold">
            <CalendarClock size={19} aria-hidden="true" className="shrink-0" />
            <span>{followUps === 1 ? "1 job is" : `${followUps} jobs are`} waiting for your follow-up</span>
            <ArrowRight size={17} aria-hidden="true" className="ml-auto shrink-0 transition-transform group-hover:translate-x-1" />
          </Link>
        )}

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
            <p className="mt-2 text-ink-soft">Give it a name, like "Backend developer" or "Internships 2026". You can add more versions later.{ai.enabled ? " Already have one? Import the PDF or Word file." : ""}</p>
            <div className="mt-6 flex flex-wrap gap-2">
              <button className="btn btn-primary !rounded-full" onClick={() => setOpenCreate(true)}>
                <Plus size={18} /> New resume
              </button>
              {importButton}
            </div>
          </div>
        ) : (
          <ul className="flex flex-wrap gap-x-4 sm:gap-x-8 gap-y-8 sm:gap-y-10">
            <li className="max-sm:hidden">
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
              <ResumeCard key={resume.id} resume={resume} width={cardWidth} onDuplicate={handleDuplicate} onDelete={setDeleteTarget} />
            ))}
          </ul>
        )}

        {!loading && (
          <section className="mt-16" aria-labelledby="next">
            <h2 id="next" className="text-[24px] md:text-[28px] font-extrabold">After the <span className="accent font-normal text-[1.1em]">resume</span></h2>
            <ul className="mt-5 grid gap-3 sm:gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {TOOLS.map(({ to, icon: Icon, title: name, text }) => (
                <li key={to}>
                  <Link to={to} aria-label={name} className="group panel !rounded-2xl h-full p-5 flex gap-4 hover:border-ink transition-colors">
                    <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-highlight/70"><Icon size={18} aria-hidden="true" /></span>
                    <span>
                      <span className="font-display text-[18px] font-bold flex items-center gap-1.5">
                        {name} <ArrowRight size={16} aria-hidden="true" className="transition-transform group-hover:translate-x-1" />
                      </span>
                      <span className="block mt-0.5 text-[15px] text-ink-soft leading-snug">{text}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      <Modal isOpen={openImport} onClose={() => setOpenImport(false)} title="Import a resume">
        <ImportResume ai={ai} onImported={fetchResumes} />
      </Modal>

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
