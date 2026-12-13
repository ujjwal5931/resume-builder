import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { Copy, Eye, Link2, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import Navbar from "../components/Navbar.jsx";
import Modal from "../components/Modal.jsx";
import Input from "../components/Input.jsx";
import Spinner from "../components/Spinner.jsx";
import RenderResume from "../components/ResumeTemplates/RenderResume.jsx";
import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { getErrorMessage } from "../util/helper";
import { analyzeResume } from "../util/ats";
import { timeAgo } from "../util/time";
import { useAppContext } from "../context/AppContext";

const CARD_WIDTH = 236;

const ScoreTag = ({ score }) => (
  <span className="tag" title="ATS score out of 100" style={{ background: score >= 85 ? "#E3F1E8" : score >= 65 ? "#FFF3B0" : "#F1E3E2" }}>
    {score}/100
  </span>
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
    <li className="group">
      <div
        onClick={() => navigate(`/resume/${resume.id}`)}
        className="block sheet overflow-hidden transition-transform group-hover:-translate-y-1 cursor-pointer"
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
      </div>
      <div className="mt-3 flex items-start justify-between gap-2" style={{ width: CARD_WIDTH }}>
        <div className="min-w-0">
          <Link to={`/resume/${resume.id}`} className="font-semibold text-[16px] block truncate hover:underline" aria-label={`Open ${resume.title}`}>
            {resume.title}
          </Link>
          <p className="text-[14px] text-pencil">Edited {timeAgo(resume.updatedAt)}</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <ScoreTag score={score} />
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
    </li>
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

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-[1320px] mx-auto px-4 md:px-6 py-10">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <h1 className="text-[34px] font-bold leading-tight">{firstName ? `${firstName}'s resumes` : "Your resumes"}</h1>
            <p className="text-ink-soft mt-1">Keep one version for each kind of job you apply to.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpenCreate(true)}>
            <Plus size={18} /> New resume
          </button>
        </div>

        {loading ? (
          <div className="py-24 flex justify-center"><Spinner label="Loading resumes" /></div>
        ) : resumes.length === 0 ? (
          <div className="panel p-10 max-w-xl">
            <h2 className="text-[24px] font-bold">Start your first resume</h2>
            <p className="mt-2 text-ink-soft">Give it a name, like "Backend developer" or "Internships 2026". You can add more versions later.</p>
            <button className="btn btn-primary mt-6" onClick={() => setOpenCreate(true)}>
              <Plus size={18} /> New resume
            </button>
          </div>
        ) : (
          <ul className="flex flex-wrap gap-x-8 gap-y-10">
            <li>
              <button
                onClick={() => setOpenCreate(true)}
                className="flex flex-col items-center justify-center gap-3 rounded-[2px] border-2 border-dashed border-[#b9c0ca] text-pencil hover:text-ink hover:border-ink cursor-pointer"
                style={{ width: CARD_WIDTH, height: CARD_WIDTH * 1.414 }}
              >
                <Plus size={28} />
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
