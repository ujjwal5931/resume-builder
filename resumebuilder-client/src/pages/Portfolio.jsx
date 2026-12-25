import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { Copy, ExternalLink, Globe, TriangleAlert } from "lucide-react";
import Navbar from "../components/Navbar.jsx";
import PageHeader from "../components/PageHeader.jsx";
import PortfolioPage from "../components/PortfolioPage.jsx";
import Spinner from "../components/Spinner.jsx";
import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { getErrorMessage } from "../util/helper";
import { DESIGNS, isAddress, suggestAddress, toPublicView, typedInText } from "../util/portfolio";
import { waitForPendingSaves } from "../util/useAutosave";

const SWATCH = {
  paper: "bg-paper text-ink font-serif",
  night: "bg-[#0e1626] text-highlight font-mono",
  bold: "bg-highlight text-ink font-display",
};

/** A first choice for someone who has no page yet: the newest resume that has a name on it. */
const withDefaults = (saved, resumes) => {
  const resume = resumes.find((r) => r.id === saved.resumeId) || resumes.find((r) => r.profileInfo?.fullName?.trim()) || resumes[0];
  return { ...saved, resumeId: resume?.id || "", address: saved.address || suggestAddress(resume?.profileInfo?.fullName) };
};

const Portfolio = () => {
  const [resumes, setResumes] = useState(null);
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    waitForPendingSaves()
      .then(() => Promise.all([axiosInstance.get(API_PATHS.RESUME.GET_ALL), axiosInstance.get(API_PATHS.PORTFOLIO)]))
      .then(([all, mine]) => {
        setResumes(all.data);
        setSaved(mine.data);
        setForm(withDefaults(mine.data, all.data));
      })
      .catch(() => setFailed(true));
  }, []);

  const resume = useMemo(() => resumes?.find((r) => r.id === form?.resumeId), [resumes, form?.resumeId]);
  const set = (field) => (value) => setForm((f) => ({ ...f, [field]: value }));

  const save = async (next, message) => {
    setBusy(true);
    try {
      const res = await axiosInstance.put(API_PATHS.PORTFOLIO, next);
      setSaved(res.data);
      setForm((f) => ({ ...f, published: res.data.published, address: res.data.address || f.address }));
      toast.success(message);
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't save your page"));
    } finally {
      setBusy(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    if (!isAddress(form.address)) return toast.error("The address needs 3 to 30 letters, numbers or single dashes");
    save({ ...form, published: true }, live ? "Changes are live" : "Your page is live");
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      toast.error("Couldn't copy. Select the link and copy it yourself.");
    }
  };

  const live = Boolean(saved?.published);
  const url = live ? `${window.location.origin}/p/${saved.address}` : "";
  const changed = live && Object.keys(saved).some((k) => saved[k] !== form[k]);
  const hasName = Boolean(resume?.profileInfo?.fullName?.trim());
  const leaks = resume ? typedInText(resume, form) : [];
  const privateParts = [
    ["showEmail", "Email", resume?.contactInfo?.email],
    ["showPhone", "Phone number", resume?.contactInfo?.phone],
    ["showPhoto", "Photo", resume?.profileInfo?.profilePreviewUrl && "The photo on this resume"],
  ];

  let content;
  if (failed) {
    content = <p className="panel p-6 max-w-xl">Your page couldn't be loaded. Reload to try again.</p>;
  } else if (!form) {
    content = <div className="py-24 flex justify-center"><Spinner label="Loading your page" /></div>;
  } else if (!resumes.length) {
    content = (
      <div className="panel !rounded-3xl p-8 max-w-xl">
        <h2 className="text-[24px] font-bold">Start with a resume</h2>
        <p className="mt-2 text-ink-soft">Your page is filled in from one of your resumes, and you don't have one yet.</p>
        <Link to="/dashboard" className="btn btn-primary !rounded-full mt-5">Go to resumes</Link>
      </div>
    );
  } else {
    content = (
      <div className="grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)] items-start">
        <form onSubmit={submit} className="panel p-5 min-w-0">
          {live && (
            <div className="mb-6 rounded-xl bg-highlight-soft border border-[#e8d98a] p-4">
              <label htmlFor="page-url" className="font-semibold flex items-center gap-2"><Globe size={17} aria-hidden="true" /> Your page is live</label>
              <input id="page-url" className="field font-mono !text-[14px] mt-2" readOnly value={url} onFocus={(e) => e.target.select()} />
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary btn-sm" onClick={copy}><Copy size={15} aria-hidden="true" /> Copy link</button>
                <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">Open <ExternalLink size={15} aria-hidden="true" /></a>
              </div>
            </div>
          )}

          <label htmlFor="page-resume" className="field-label">Resume</label>
          <select id="page-resume" className="field" value={form.resumeId} onChange={(e) => set("resumeId")(e.target.value)}>
            {resumes.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
          </select>
          <p className="field-hint">Later edits to this resume show on the page by themselves. If you delete it, the page is turned off.</p>

          <label htmlFor="page-address" className="field-label mt-6">Address</label>
          <div className="flex items-stretch">
            <span className="inline-flex items-center rounded-l-lg border border-r-0 border-rule bg-desk px-3 font-mono text-[14px] text-pencil">/p/</span>
            <input
              id="page-address"
              className="field font-mono !rounded-l-none"
              value={form.address}
              maxLength={30}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="your-name"
              aria-describedby="page-address-hint"
              onChange={(e) => set("address")(e.target.value.toLowerCase().replace(/[\s_]+/g, "-"))}
            />
          </div>
          <p id="page-address-hint" className="field-hint">
            {live && form.address !== saved.address ? "The old link stops working when you save." : "Letters, numbers and dashes."}
          </p>

          <fieldset className="mt-6">
            <legend className="field-label">Design</legend>
            <div className="grid gap-2">
              {DESIGNS.map((d) => (
                <label key={d.id} className="flex items-center gap-3 rounded-xl border border-rule p-2.5 cursor-pointer hover:border-ink has-checked:border-ink has-checked:bg-desk has-focus-visible:outline-2">
                  <input type="radio" name="design" className="sr-only" checked={form.design === d.id} onChange={() => set("design")(d.id)} aria-label={d.name} />
                  <span aria-hidden="true" className={`inline-flex h-12 w-14 shrink-0 items-center justify-center rounded-lg border border-rule text-[20px] font-bold ${SWATCH[d.id]}`}>Aa</span>
                  <span><span className="block font-semibold leading-tight">{d.name}</span><span className="block text-[14px] text-pencil leading-snug">{d.text}</span></span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="mt-6">
            <legend className="field-label">Also show</legend>
            {privateParts.map(([key, label, value]) => (
              <label key={key} className={`flex items-start gap-2.5 py-1.5 ${value ? "cursor-pointer" : "text-pencil"}`}>
                <input type="checkbox" className="mt-1 size-4 shrink-0 accent-ink" checked={form[key]} disabled={!value && !form[key]} onChange={(e) => set(key)(e.target.checked)} aria-label={label} />
                <span className="min-w-0">{label} <span className="block text-[14px] text-pencil break-all">{value || "Not on this resume"}</span></span>
              </label>
            ))}
            <p className="field-hint">Everyone can see your name, headline, summary, skills, projects and profile links. Jobs, education and location stay private.</p>
          </fieldset>

          {leaks.length > 0 && (
            <p role="alert" className="mt-5 flex gap-2.5 rounded-xl border border-[#e8d98a] bg-highlight-soft p-3 text-[15px]">
              <TriangleAlert size={18} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>Your {leaks.join(" and ")} {leaks.length > 1 ? "are" : "is"} also typed in your summary or a project, so visitors will see {leaks.length > 1 ? "them" : "it"}. <Link to={`/resume/${form.resumeId}`} className="link">Edit the resume</Link></span>
            </p>
          )}
          {!hasName && (
            <p className="mt-5 text-[15px]">This resume has no name yet. <Link to={`/resume/${form.resumeId}`} className="link">Add your name</Link> to publish a page.</p>
          )}

          <button type="submit" className="btn btn-primary w-full mt-6" disabled={busy || !hasName || (live && !changed)}>
            {busy && <Spinner size={16} label="Saving" />} {live ? (changed ? "Save changes" : "Everything is saved") : "Publish page"}
          </button>
          {live && (
            <button type="button" className="btn btn-ghost w-full mt-2 !text-danger" disabled={busy} onClick={() => save({ ...saved, published: false }, "Your page is off")}>Turn the page off</button>
          )}
          <p className="field-hint">{live ? "Turning it off stops the link straight away." : "Nobody can see the page until you publish it."}</p>
        </form>

        <section aria-label="Preview" className="min-w-0 lg:sticky lg:top-22">
          <p className="eyebrow mb-2">Preview</p>
          <div className="overflow-y-auto rounded-2xl border border-rule shadow-lg h-[640px] lg:h-[calc(100vh-150px)]" tabIndex={0} role="group" aria-label="Preview of your page">
            <div inert className="grid min-h-full"><PortfolioPage data={toPublicView(resume, form)} /></div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-[1320px] mx-auto px-4 md:px-6 py-8 md:py-12">
        <PageHeader eyebrow="Your page" title={<>Your <span className="accent font-normal text-[1.1em]">portfolio</span></>}>
          One public page with your projects, made from your resume.
        </PageHeader>
        {content}
      </main>
    </div>
  );
};

export default Portfolio;
