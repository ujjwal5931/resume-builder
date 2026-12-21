import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import { ChevronLeft, Download, Eye, Link2, Mail, PanelLeftClose, PanelLeftOpen, Pencil } from "lucide-react";

import Navbar from "../components/Navbar.jsx";
import Modal from "../components/Modal.jsx";
import Spinner from "../components/Spinner.jsx";
import EmailResumeModal from "../components/EmailResumeModal.jsx";
import RenderResume from "../components/ResumeTemplates/RenderResume.jsx";
import DesignPanel from "./editor/DesignPanel.jsx";
import AtsPanel from "./editor/AtsPanel.jsx";
import ShareModal from "./editor/ShareModal.jsx";
import {
  CertificationsForm, ContactForm, EducationForm, ExtrasForm, ProfileForm, ProjectsForm, SkillsForm, WorkForm,
} from "./editor/SectionForms.jsx";

import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { generatePdfBlob, getErrorMessage } from "../util/helper";
import { analyzeResume } from "../util/ats";
import { timeAgo } from "../util/time";

const STEPS = [
  { id: "profile", label: "About you" },
  { id: "contact", label: "Contact" },
  { id: "work", label: "Experience" },
  { id: "education", label: "Education" },
  { id: "skills", label: "Skills" },
  { id: "projects", label: "Projects" },
  { id: "certs", label: "Certifications" },
  { id: "extras", label: "Languages and interests" },
];

const AUTOSAVE_MS = 1200;
const PAGE_RATIO = 1131 / 800; // A4 height / width
const EDITOR_PREF = "rb-editor-open";

const readEditorPref = () => {
  try {
    return localStorage.getItem(EDITOR_PREF) !== "closed";
  } catch {
    return true;
  }
};

const EditResume = () => {
  const { resumeId } = useParams();
  const navigate = useNavigate();

  const previewRef = useRef(null);
  const fullResumeRef = useRef(null);

  const [resume, setResume] = useState(null);
  const [step, setStep] = useState(0);
  const [tab, setTab] = useState("preview");
  const [previewBox, setPreviewBox] = useState({ width: 600, height: 800 });
  const [fit, setFit] = useState("width"); // "width" fills the column, "page" shows the whole page
  const [editorOpen, setEditorOpen] = useState(readEditorPref);
  const [mobileView, setMobileView] = useState("edit"); // phones show one pane at a time
  const [allowedTemplates, setAllowedTemplates] = useState(["01", "02"]);

  const [saveState, setSaveState] = useState({ status: "saved", at: null, error: null });
  const dirty = useRef(false);
  const lastSaved = useRef(null);

  const [photoUploading, setPhotoUploading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [openEmail, setOpenEmail] = useState(false);
  const [openShare, setOpenShare] = useState(false);

  // ---------- load ----------
  useEffect(() => {
    axiosInstance
      .get(API_PATHS.RESUME.GET_BY_ID(resumeId))
      .then((res) => {
        setResume(res.data);
        lastSaved.current = JSON.stringify(res.data);
        setSaveState({ status: "saved", at: res.data.updatedAt, error: null });
      })
      .catch((err) => {
        toast.error(getErrorMessage(err, "Couldn't open that resume"));
        navigate("/dashboard");
      });
    axiosInstance
      .get(API_PATHS.TEMPLATES.GET_ALL)
      .then((res) => setAllowedTemplates(res.data.availableTemplates || ["01", "02"]))
      .catch(() => {});
  }, [resumeId, navigate]);

  // ---------- preview size follows its column ----------
  useEffect(() => {
    const el = previewRef.current;
    if (!el) return undefined;
    const update = () => setPreviewBox({ width: el.clientWidth, height: el.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [resume === null, tab]);

  // ---------- show / hide the editor (Ctrl or Cmd + \\) ----------
  const toggleEditor = useCallback(() => {
    setEditorOpen((open) => {
      try {
        localStorage.setItem(EDITOR_PREF, open ? "closed" : "open");
      } catch {
        // storage can be blocked; the toggle still works for this visit
      }
      return !open;
    });
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "\\") {
        e.preventDefault();
        toggleEditor();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleEditor]);

  // ---------- autosave ----------
  const save = useCallback(async (data) => {
    setSaveState((s) => ({ ...s, status: "saving", error: null }));
    try {
      const res = await axiosInstance.put(API_PATHS.RESUME.UPDATE(resumeId), data);
      lastSaved.current = JSON.stringify(data);
      dirty.current = false;
      setResume((current) => ({ ...current, updatedAt: res.data.updatedAt }));
      setSaveState({ status: "saved", at: res.data.updatedAt, error: null });
    } catch (err) {
      setSaveState((s) => ({ ...s, status: "error", error: getErrorMessage(err, "Couldn't save") }));
    }
  }, [resumeId]);

  useEffect(() => {
    if (!resume || !dirty.current) return undefined;
    const timer = setTimeout(() => save(resume), AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [resume, save]);

  // Warn before leaving with unsaved changes
  useEffect(() => {
    const warn = (e) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  // ---------- update helpers ----------
  const change = (updater) => {
    dirty.current = true;
    setSaveState((s) => (s.status === "saving" ? s : { ...s, status: "unsaved" }));
    setResume((prev) => updater(prev));
  };

  const updateSection = (section) => (key, value) =>
    change((prev) => ({ ...prev, [section]: { ...(prev[section] || {}), [key]: value } }));

  const listOf = (section) => ({
    update: (index, key, value) =>
      change((prev) => {
        const list = [...(prev[section] || [])];
        list[index] = key === null ? value : { ...list[index], [key]: value };
        return { ...prev, [section]: list };
      }),
    add: (item) => change((prev) => ({ ...prev, [section]: [...(prev[section] || []), item] })),
    remove: (index) =>
      change((prev) => {
        const list = [...(prev[section] || [])];
        list.splice(index, 1);
        return { ...prev, [section]: list };
      }),
    move: (index, dir) =>
      change((prev) => {
        const list = [...(prev[section] || [])];
        const [item] = list.splice(index, 1);
        list.splice(index + dir, 0, item);
        return { ...prev, [section]: list };
      }),
  });

  // Upload the photo right away; the returned URL is saved with the resume
  const handlePhoto = async (file) => {
    if (!file) {
      updateSection("profileInfo")("profilePreviewUrl", "");
      return;
    }
    setPhotoUploading(true);
    try {
      const formData = new FormData();
      formData.append("profileImage", file);
      const res = await axiosInstance.put(API_PATHS.RESUME.UPLOAD_IMAGES(resumeId), formData, { timeout: 60000 });
      updateSection("profileInfo")("profilePreviewUrl", res.data.profilePreviewUrl);
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't upload the photo"));
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const blob = await generatePdfBlob(fullResumeRef.current);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(resume.title || "resume").replace(/[^A-Za-z0-9 ._-]/g, "")}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      toast.error("Couldn't create the PDF. Try again.");
    } finally {
      setDownloading(false);
    }
  };

  // Width of the page in the preview: fill the column, or shrink so the whole page fits
  const sheetWidth = (box) => {
    const byWidth = Math.min(900, box.width - 48);
    const byHeight = (box.height - 48) / PAGE_RATIO;
    return Math.max(260, Math.round(fit === "page" ? Math.min(byWidth, byHeight) : byWidth));
  };

  const score = useMemo(() => (resume ? analyzeResume(resume).score : 0), [resume]);

  if (!resume) {
    return (
      <div className="h-screen flex items-center justify-center">
        <Spinner label="Opening resume" />
      </div>
    );
  }

  const stepId = STEPS[step].id;
  const statusText =
    saveState.status === "saving" ? "Saving…"
      : saveState.status === "unsaved" ? "Unsaved changes"
        : saveState.status === "error" ? saveState.error
          : saveState.at ? `Saved ${timeAgo(saveState.at)}` : "Saved";

  const preview = (
    <div className="sheet">
      <RenderResume templateId={resume.template?.theme} resumeData={resume} colorPalette={resume.template?.colorPalette} containerWidth={sheetWidth(previewBox)} />
    </div>
  );

  return (
    <div className="h-dvh flex flex-col overflow-hidden">
      <Navbar wide />

      {/* Toolbar */}
      <div className="bg-paper border-b border-rule shrink-0">
        <div className="px-3 md:px-5 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 justify-between">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <Link to="/dashboard" className="btn btn-ghost !px-2" aria-label="Back to resumes">
              <ChevronLeft size={20} />
            </Link>
            <label htmlFor="resume-title" className="sr-only">Resume name</label>
            <input
              id="resume-title"
              value={resume.title || ""}
              maxLength={100}
              onChange={(e) => change((prev) => ({ ...prev, title: e.target.value }))}
              className="font-display text-[19px] font-bold bg-transparent rounded px-1.5 py-0.5 min-w-0 w-full max-w-[320px] hover:bg-desk focus:bg-desk focus:outline-none"
            />
            <span role="status" className={`${saveState.status === "error" ? "inline-flex text-danger" : "hidden sm:inline-flex text-pencil"} items-center gap-1.5 text-[14px] whitespace-nowrap`}>
              <span
                aria-hidden="true"
                className={`size-2 rounded-full ${
                  saveState.status === "error" ? "bg-danger" : saveState.status === "saved" || !saveState.status ? "bg-ok" : "bg-[#b98900] animate-pulse"
                }`}
              />
              {statusText}
              {saveState.status === "error" && (
                <button className="link ml-2 !text-danger cursor-pointer" onClick={() => save(resume)}>Try again</button>
              )}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button className="btn btn-secondary btn-sm !rounded-full" onClick={() => setOpenShare(true)} aria-label={resume.shared ? "Shared" : "Share"}>
              <Link2 size={16} /> <span className="hidden sm:inline">{resume.shared ? "Shared" : "Share"}</span>
            </button>
            <button className="btn btn-secondary btn-sm !rounded-full" onClick={() => setOpenEmail(true)} aria-label="Email">
              <Mail size={16} /> <span className="hidden sm:inline">Email</span>
            </button>
            <button className="btn btn-primary btn-sm !rounded-full !px-4" onClick={handleDownload} disabled={downloading}>
              {downloading ? <Spinner size={16} label="Preparing PDF" /> : <Download size={16} />} PDF
            </button>
          </div>
        </div>

        {/* Phones: one pane at a time */}
        <div className="lg:hidden grid grid-cols-2 border-t border-rule" role="tablist" aria-label="View">
          {[
            { id: "edit", label: "Edit", Icon: Pencil },
            { id: "preview", label: "Preview", Icon: Eye },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              role="tab"
              aria-selected={mobileView === id}
              onClick={() => setMobileView(id)}
              className={`flex items-center justify-center gap-2 py-2.5 text-[15px] font-semibold border-b-2 cursor-pointer ${
                mobileView === id ? "border-ink text-ink" : "border-transparent text-pencil"
              }`}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-0 flex">
        {/* Left: the form for one section at a time (scrolls on its own) */}
        <section
          className={`${mobileView === "edit" ? "flex" : "hidden"} ${editorOpen ? "lg:flex" : "lg:hidden"} w-full lg:w-[460px] xl:w-[520px] shrink-0 flex-col min-h-0 bg-paper lg:border-r border-rule`}
          aria-label="Edit sections"
        >
          <div className="border-b border-rule flex items-start gap-1 px-2 py-2">
            <nav className="flex-1 min-w-0" aria-label="Sections">
              <ol className="flex flex-nowrap overflow-x-auto lg:flex-wrap gap-1 [scrollbar-width:none]">
                {STEPS.map((s, i) => (
                  <li key={s.id}>
                    <button
                      onClick={() => setStep(i)}
                      aria-current={i === step ? "step" : undefined}
                      className={`inline-flex items-center gap-1.5 pl-1 pr-3 py-1 rounded-full text-[14px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                        i === step ? "bg-ink text-white" : i < step ? "text-ink hover:bg-desk" : "text-pencil hover:text-ink hover:bg-desk"
                      }`}
                    >
                      <span
                        className={`inline-flex size-6 items-center justify-center rounded-full text-[12px] font-mono ${
                          i === step ? "bg-highlight text-ink" : i < step ? "bg-ok/15 text-ok" : "bg-desk"
                        }`}
                      >
                        {i + 1}
                      </span>
                      {s.label}
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
            <button
              className="hidden lg:inline-flex btn btn-ghost !p-1.5"
              onClick={toggleEditor}
              aria-label="Hide editor"
              title="Hide editor (Ctrl or Cmd + \)"
            >
              <PanelLeftClose size={20} />
            </button>
          </div>

          <div className="shrink-0 h-[3px] bg-desk" aria-hidden="true">
            <div className="h-full bg-highlight transition-[width] duration-500" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-5 md:p-7">
            {stepId === "profile" && (
              <ProfileForm data={resume.profileInfo} update={updateSection("profileInfo")} onPhoto={handlePhoto} photoUploading={photoUploading} />
            )}
            {stepId === "contact" && <ContactForm data={resume.contactInfo} update={updateSection("contactInfo")} />}
            {stepId === "work" && <WorkForm items={resume.workExperience} list={listOf("workExperience")} />}
            {stepId === "education" && <EducationForm items={resume.education} list={listOf("education")} />}
            {stepId === "skills" && <SkillsForm items={resume.skills} list={listOf("skills")} />}
            {stepId === "projects" && <ProjectsForm items={resume.projects} list={listOf("projects")} />}
            {stepId === "certs" && <CertificationsForm items={resume.certifications} list={listOf("certifications")} />}
            {stepId === "extras" && (
              <ExtrasForm languages={resume.languages} interests={resume.interests} langList={listOf("languages")} interestList={listOf("interests")} />
            )}
          </div>

          <div className="shrink-0 bg-paper border-t border-rule px-5 md:px-7 py-3 flex justify-between gap-3">
            <button className="btn btn-secondary !rounded-full" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0}>
              Back
            </button>
            {step < STEPS.length - 1 ? (
              <button className="btn btn-primary !rounded-full" onClick={() => setStep(step + 1)}>
                Next: {STEPS[step + 1].label}
              </button>
            ) : (
              <button className="btn btn-highlight !rounded-full" onClick={() => { setTab("check"); setMobileView("preview"); }}>
                Check my resume
              </button>
            )}
          </div>
        </section>

        {/* Right: preview, design and check (each scrolls on its own) */}
        <section className={`${mobileView === "preview" ? "flex" : "hidden"} lg:flex flex-1 min-w-0 min-h-0 flex-col`} aria-label="Preview and design">
          <div className="shrink-0 px-2 md:px-4 pt-2 flex items-end gap-1 border-b border-desk-deep">
            {!editorOpen && (
              <button
                className="hidden lg:inline-flex btn btn-ghost btn-sm mb-1.5 mr-2"
                onClick={toggleEditor}
                title="Show editor (Ctrl or Cmd + \)"
              >
                <PanelLeftOpen size={18} /> Edit
              </button>
            )}
            <div className="flex gap-1" role="tablist">
              {[
                { id: "preview", label: "Preview" },
                { id: "design", label: "Design" },
                { id: "check", label: "Check", badge: score },
              ].map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => setTab(t.id)}
                  className={`px-3 md:px-4 py-2.5 text-[15px] font-semibold border-b-2 -mb-px cursor-pointer ${
                    tab === t.id ? "border-ink text-ink" : "border-transparent text-pencil hover:text-ink"
                  }`}
                >
                  {t.label}
                  {t.badge !== undefined && (
                    <span
                      className="ml-2 inline-flex min-w-7 justify-center rounded-full px-1.5 text-[12px] font-bold tabular-nums text-white"
                      style={{ background: t.badge >= 85 ? "var(--color-ok)" : t.badge >= 65 ? "#b98900" : "var(--color-danger)" }}
                    >
                      {t.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
            {tab !== "check" && (
              <div className="ml-auto mb-1.5 hidden sm:flex rounded-full border border-rule bg-paper p-0.5" role="group" aria-label="Page size">
                {[
                  { id: "width", label: "Fit width" },
                  { id: "page", label: "Whole page" },
                ].map((f) => (
                  <button
                    key={f.id}
                    aria-pressed={fit === f.id}
                    onClick={() => setFit(f.id)}
                    className={`px-3 py-1 rounded-full text-[13px] font-semibold cursor-pointer ${
                      fit === f.id ? "bg-ink text-white" : "text-pencil hover:text-ink"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {tab === "preview" && (
            <div ref={previewRef} className="flex-1 min-h-0 overflow-auto p-6">
              <div className="flex justify-center">{preview}</div>
            </div>
          )}

          {tab === "design" && (
            <div className="flex-1 min-h-0 flex">
              <div className="w-full xl:w-[380px] shrink-0 overflow-y-auto p-5 xl:border-r border-desk-deep">
                <DesignPanel
                  template={resume.template}
                  sectionOrder={resume.sectionOrder}
                  allowedTemplates={allowedTemplates}
                  onChange={(template) => change((prev) => ({ ...prev, template }))}
                  onOrderChange={(sectionOrder) => change((prev) => ({ ...prev, sectionOrder }))}
                />
              </div>
              <div ref={previewRef} className="hidden xl:block flex-1 min-w-0 overflow-auto p-6">
                <div className="flex justify-center">{preview}</div>
              </div>
            </div>
          )}

          {tab === "check" && (
            <div className="flex-1 min-h-0 overflow-y-auto p-4 md:p-6">
              <div className="panel !rounded-2xl p-6 md:p-8 max-w-2xl mx-auto">
                <AtsPanel resume={resume} />
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Hidden full-size copy used to make the PDF */}
      <div style={{ position: "fixed", left: -10000, top: 0 }} aria-hidden="true">
        <RenderResume ref={fullResumeRef} templateId={resume.template?.theme} resumeData={resume} colorPalette={resume.template?.colorPalette} />
      </div>

      <ShareModal
        isOpen={openShare}
        onClose={() => setOpenShare(false)}
        resume={resume}
        onChanged={(data) => setResume((prev) => ({ ...prev, shared: data.shared, shareId: data.shareId, viewCount: data.viewCount }))}
      />

      <Modal isOpen={openEmail} onClose={() => setOpenEmail(false)} title="Email this resume">
        <EmailResumeModal
          resumeTitle={resume.title}
          senderName={resume.profileInfo?.fullName}
          makePdfBlob={() => generatePdfBlob(fullResumeRef.current)}
          onDone={() => setOpenEmail(false)}
        />
      </Modal>
    </div>
  );
};

export default EditResume;
