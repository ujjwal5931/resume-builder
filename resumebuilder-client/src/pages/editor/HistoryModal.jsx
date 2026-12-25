import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import Modal from "../../components/Modal.jsx";
import Spinner from "../../components/Spinner.jsx";
import axiosInstance from "../../util/axiosConfig";
import { API_PATHS } from "../../util/apiPaths";
import { getErrorMessage } from "../../util/helper";
import { timeAgo } from "../../util/time";

/** Older copies of the resume. Restoring one keeps a copy of the present version first. */
const HistoryModal = ({ isOpen, onClose, resumeId, saveNow, onRestored }) => {
  const [versions, setVersions] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError("");
    axiosInstance
      .get(API_PATHS.RESUME.VERSIONS(resumeId))
      .then((res) => setVersions(res.data))
      .catch((err) => setError(getErrorMessage(err, "Couldn't load the older copies")));
  }, [resumeId]);

  useEffect(() => {
    if (isOpen) load();
  }, [isOpen, load]);

  const run = async (action) => {
    setBusy(true);
    setError("");
    try {
      if (!(await saveNow())) {
        setError("Your latest changes couldn't be saved, so nothing was done. Try again.");
        return;
      }
      await action();
    } catch (err) {
      setError(getErrorMessage(err, "That didn't work. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const keepCopy = () =>
    run(async () => {
      const res = await axiosInstance.post(API_PATHS.RESUME.VERSIONS(resumeId), {});
      setVersions(res.data);
    });

  const restore = (version) =>
    run(async () => {
      const res = await axiosInstance.post(API_PATHS.RESUME.RESTORE(resumeId, version.id), {});
      onRestored(res.data);
      toast.success("Copy restored");
      onClose();
    });

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Older copies">
      <div className="p-5">
        <p className="text-ink-soft">
          A copy is kept when you come back to edit after a break, and before an AI suggestion is used. The newest 20 are kept.
        </p>
        <button type="button" className="btn btn-secondary mt-4" onClick={keepCopy} disabled={busy}>Keep a copy now</button>
        {error && <p role="alert" className="text-danger text-[14px] mt-3">{error}</p>}
        {!versions && !error && <div className="mt-5"><Spinner label="Loading copies" /></div>}
        {versions?.length === 0 && <p className="mt-5 text-pencil">No copies yet.</p>}
        <ul className="mt-4 divide-y divide-rule">
          {(versions || []).map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-3 py-3">
              <div>
                <p className="font-semibold" title={new Date(v.createdAt).toLocaleString()}>{timeAgo(v.createdAt)}</p>
                <p className="text-[14px] text-pencil">{v.reason}</p>
              </div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => restore(v)} disabled={busy} aria-label={`Restore the copy from ${timeAgo(v.createdAt)}`}>
                Restore
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
};

export default HistoryModal;
