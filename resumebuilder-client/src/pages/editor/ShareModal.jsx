import { useState } from "react";
import toast from "react-hot-toast";
import { Copy, ExternalLink } from "lucide-react";
import Modal from "../../components/Modal.jsx";
import Spinner from "../../components/Spinner.jsx";
import axiosInstance from "../../util/axiosConfig";
import { API_PATHS } from "../../util/apiPaths";
import { getErrorMessage } from "../../util/helper";

const ShareModal = ({ isOpen, onClose, resume, onChanged }) => {
  const [busy, setBusy] = useState(false);
  const shared = Boolean(resume?.shared);
  const url = resume?.shareId ? `${window.location.origin}/r/${resume.shareId}` : "";

  const toggle = async () => {
    setBusy(true);
    try {
      const res = await axiosInstance.put(API_PATHS.RESUME.SHARE(resume.id), { enabled: !shared });
      onChanged(res.data);
      toast.success(res.data.shared ? "Public link is on" : "Public link is off");
    } catch (err) {
      toast.error(getErrorMessage(err, "Couldn't change sharing"));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      toast.error("Couldn't copy. Select the link and copy it yourself.");
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Share a link">
      <div className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-semibold">Anyone with the link can view</p>
            <p className="text-[15px] text-ink-soft">They see the resume and can download it. They can't edit it or see your other resumes.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={shared}
            aria-label="Public link"
            onClick={toggle}
            disabled={busy}
            className={`relative shrink-0 w-12 h-7 rounded-full transition-colors cursor-pointer ${shared ? "bg-ink" : "bg-rule"}`}
          >
            <span className={`absolute top-1 w-5 h-5 rounded-full bg-white transition-all ${shared ? "left-6" : "left-1"}`} />
          </button>
        </div>

        {busy && <div className="mt-4"><Spinner size={18} label="Updating" /></div>}

        {shared && url && (
          <div className="mt-6">
            <label htmlFor="share-url" className="field-label">Link</label>
            <div className="flex gap-2">
              <input id="share-url" className="field font-mono text-[14px]" readOnly value={url} onFocus={(e) => e.target.select()} />
              <button type="button" className="btn btn-primary" onClick={copy}>
                <Copy size={16} /> Copy
              </button>
            </div>
            <div className="mt-3 flex items-center justify-between">
              <p className="text-[15px] text-ink-soft">
                Opened <strong className="text-ink">{resume.viewCount || 0}</strong> time{resume.viewCount === 1 ? "" : "s"}
              </p>
              <a href={url} target="_blank" rel="noopener noreferrer" className="link text-[15px] inline-flex items-center gap-1">
                Open public page <ExternalLink size={14} />
              </a>
            </div>
            <p className="mt-4 text-[14px] text-pencil">Turning the link off stops it working straight away. Turning it on again brings back the same link.</p>
          </div>
        )}
      </div>
    </Modal>
  );
};

export default ShareModal;
