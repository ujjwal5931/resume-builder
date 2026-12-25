import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { CalendarClock, ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import Navbar from "../components/Navbar.jsx";
import Modal from "../components/Modal.jsx";
import Input from "../components/Input.jsx";
import Spinner from "../components/Spinner.jsx";
import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { getErrorMessage } from "../util/helper";

const STATUSES = [
  { id: "saved", label: "Saved" },
  { id: "applied", label: "Applied" },
  { id: "interview", label: "Interview" },
  { id: "offer", label: "Offer" },
  { id: "closed", label: "Closed" },
];

const EMPTY = {
  company: "", title: "", url: "", location: "", salary: "", status: "saved",
  resumeId: "", appliedOn: "", followUpOn: "", notes: "",
};

// Only the fields the user can change
const toForm = (application) => Object.fromEntries(Object.keys(EMPTY).map((key) => [key, application[key] || EMPTY[key]]));

/** Today in the user's own time zone, as "2026-12-25". */
export const today = (now = new Date()) =>
  [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");

const showDate = (date) =>
  new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

const isDue = (application) =>
  Boolean(application.followUpOn) && application.followUpOn <= today() && !["offer", "closed"].includes(application.status);

const Card = ({ application, resumeTitle, onStatus, onEdit, onDelete }) => (
  <li className="panel !rounded-2xl p-4">
    <h3 className="font-semibold break-words">{application.title}</h3>
    <p className="text-[15px] text-ink-soft break-words">{application.company}</p>
    {(application.location || application.salary) && (
      <p className="text-[14px] text-pencil break-words">{[application.location, application.salary].filter(Boolean).join(" · ")}</p>
    )}
    {application.appliedOn && <p className="text-[14px] text-pencil mt-1">Applied {showDate(application.appliedOn)}</p>}
    {resumeTitle && <p className="text-[14px] text-pencil break-words">Resume: {resumeTitle}</p>}
    {application.followUpOn && (
      <p className={`mt-2 tag ${isDue(application) ? "!bg-highlight-soft" : ""}`}>
        <CalendarClock size={14} aria-hidden="true" /> Follow up {isDue(application) ? "now" : showDate(application.followUpOn)}
      </p>
    )}
    {application.notes && <p className="mt-2 text-[14px] text-ink-soft whitespace-pre-line break-words line-clamp-3">{application.notes}</p>}

    <div className="mt-3 flex items-center gap-1">
      <select
        className="field !py-1.5 !text-[14px] min-w-0 flex-1"
        aria-label={`Status of ${application.title} at ${application.company}`}
        value={application.status}
        onChange={(e) => onStatus(application, e.target.value)}
      >
        {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
      {application.url && (
        <a className="btn btn-ghost btn-sm !px-2" href={application.url} target="_blank" rel="noopener noreferrer" aria-label={`Open the job advert of ${application.company}`}>
          <ExternalLink size={16} />
        </a>
      )}
      <button type="button" className="btn btn-ghost btn-sm !px-2" onClick={() => onEdit(application)} aria-label={`Edit ${application.title} at ${application.company}`}>
        <Pencil size={16} />
      </button>
      <button type="button" className="btn btn-ghost btn-sm !px-2" onClick={() => onDelete(application)} aria-label={`Delete ${application.title} at ${application.company}`}>
        <Trash2 size={16} />
      </button>
    </div>
  </li>
);

const Applications = () => {
  const [applications, setApplications] = useState(null);
  const [resumes, setResumes] = useState([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null); // { id?, form }
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    axiosInstance
      .get(API_PATHS.APPLICATIONS.ALL)
      .then((res) => setApplications(res.data))
      .catch((err) => setError(getErrorMessage(err, "Couldn't load your applications")));
    axiosInstance
      .get(API_PATHS.RESUME.GET_ALL)
      .then((res) => setResumes(res.data))
      .catch(() => {}); // only used for the "Resume used" field
  }, []);

  const replace = (saved) => setApplications((list) => list.map((a) => (a.id === saved.id ? saved : a)));

  const open = (form, id) => {
    setFormError("");
    setEditing({ id, form });
  };

  const set = (key, value) => setEditing((e) => ({ ...e, form: { ...e.form, [key]: value } }));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      if (editing.id) {
        const res = await axiosInstance.put(API_PATHS.APPLICATIONS.ONE(editing.id), editing.form);
        replace(res.data);
      } else {
        const res = await axiosInstance.post(API_PATHS.APPLICATIONS.ALL, editing.form);
        setApplications((list) => [res.data, ...list]);
      }
      setEditing(null);
    } catch (err) {
      setFormError(getErrorMessage(err, "Couldn't save the application"));
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (application, status) => {
    replace({ ...application, status });
    try {
      const res = await axiosInstance.put(API_PATHS.APPLICATIONS.ONE(application.id), { ...toForm(application), status });
      replace(res.data);
    } catch (err) {
      replace(application);
      toast.error(getErrorMessage(err, "Couldn't change the status"));
    }
  };

  const remove = async () => {
    const target = deleteTarget;
    setDeleteTarget(null);
    try {
      await axiosInstance.delete(API_PATHS.APPLICATIONS.ONE(target.id));
      setApplications((list) => list.filter((a) => a.id !== target.id));
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't delete the application"));
    }
  };

  const resumeTitle = (id) => resumes.find((r) => r.id === id)?.title;
  const due = (applications || []).filter(isDue).length;

  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="max-w-[1320px] mx-auto px-4 md:px-6 py-8 md:py-12">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <h1 className="text-[34px] md:text-[42px] font-extrabold leading-tight">Applications</h1>
            <p className="text-ink-soft mt-1">
              {due > 0 ? `${due} follow-up${due === 1 ? " is" : "s are"} due.` : "Every job you saved or applied to, in one place."}
            </p>
          </div>
          {applications && (
            <button type="button" className="btn btn-primary !rounded-full" onClick={() => open(EMPTY)}>
              <Plus size={18} aria-hidden="true" /> Add a job
            </button>
          )}
        </div>

        {error && <p role="alert" className="text-danger">{error}</p>}
        {!applications && !error && <div className="py-24 flex justify-center"><Spinner label="Loading applications" /></div>}
        {applications?.length === 0 && (
          <div className="panel !rounded-3xl p-8 max-w-xl">
            <h2 className="text-[24px] font-extrabold">No jobs yet</h2>
            <p className="mt-2 text-ink-soft">Save a job you like, then move it along when you apply, get an interview or hear back.</p>
          </div>
        )}
        {applications?.length > 0 && (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 items-start">
            {STATUSES.map((s) => {
              const list = applications.filter((a) => a.status === s.id);
              return (
                <section key={s.id} aria-label={s.label} className={list.length === 0 ? "max-sm:hidden" : ""}>
                  <h2 className="text-[17px] font-bold mb-3">{s.label} <span className="text-pencil font-normal">{list.length}</span></h2>
                  {list.length === 0 && <p className="rounded-2xl border border-dashed border-[#c9c1b2] p-4 text-[14px] text-pencil">Nothing here</p>}
                  <ul className="flex flex-col gap-3">
                    {list.map((a) => (
                      <Card
                        key={a.id}
                        application={a}
                        resumeTitle={resumeTitle(a.resumeId)}
                        onStatus={changeStatus}
                        onEdit={(item) => open(toForm(item), item.id)}
                        onDelete={setDeleteTarget}
                      />
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </main>

      <Modal isOpen={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.id ? "Edit job" : "Add a job"}>
        {editing && (
          <form onSubmit={save} className="p-5">
            <Input value={editing.form.title} onChange={(v) => set("title", v)} label="Job title" placeholder="Java Developer" maxLength={120} />
            <Input value={editing.form.company} onChange={(v) => set("company", v)} label="Company" placeholder="Finly Labs" maxLength={120} />
            <Input value={editing.form.url} onChange={(v) => set("url", v)} label="Link to the advert" placeholder="https://" maxLength={1000} />
            <div className="grid sm:grid-cols-2 gap-x-4">
              <Input value={editing.form.location} onChange={(v) => set("location", v)} label="Location" maxLength={120} />
              <Input value={editing.form.salary} onChange={(v) => set("salary", v)} label="Salary" maxLength={120} />
              <Input value={editing.form.appliedOn} onChange={(v) => set("appliedOn", v)} label="Applied on" type="date" />
              <Input value={editing.form.followUpOn} onChange={(v) => set("followUpOn", v)} label="Follow up on" type="date" />
              <div className="mb-4">
                <label htmlFor="app-status" className="field-label">Status</label>
                <select id="app-status" className="field" value={editing.form.status} onChange={(e) => set("status", e.target.value)}>
                  {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </div>
              <div className="mb-4">
                <label htmlFor="app-resume" className="field-label">Resume used</label>
                <select id="app-resume" className="field" value={editing.form.resumeId} onChange={(e) => set("resumeId", e.target.value)}>
                  <option value="">None</option>
                  {resumes.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
                </select>
              </div>
            </div>
            <Input value={editing.form.notes} onChange={(v) => set("notes", v)} label="Notes" textarea maxLength={3000} />
            {formError && <p role="alert" className="text-danger text-[14px] mb-3">{formError}</p>}
            <button type="submit" className="btn btn-primary w-full" disabled={saving}>
              {saving && <Spinner size={16} label="Saving" />} Save
            </button>
          </form>
        )}
      </Modal>

      <Modal isOpen={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title="Delete this job?">
        <div className="p-5">
          <p className="text-ink-soft">"{deleteTarget?.title}" at {deleteTarget?.company} and its notes will be deleted for good.</p>
          <div className="flex justify-end gap-2 mt-6">
            <button type="button" className="btn btn-secondary" onClick={() => setDeleteTarget(null)}>Keep it</button>
            <button type="button" className="btn btn-danger" onClick={remove}>Delete job</button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default Applications;
