import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { Camera, Trash2 } from "lucide-react";

const ALLOWED = ["image/png", "image/jpeg", "image/webp"];
const MAX_BYTES = 5 * 1024 * 1024;

// Pick a photo (PNG / JPG / WEBP, max 5 MB). Shows a round preview.
const ProfilePhotoSelector = ({ image, setImage, preview, setPreview, label = "Photo" }) => {
  const inputRef = useRef(null);
  const [localPreview, setLocalPreview] = useState(null);
  const shownPreview = preview || localPreview;

  const handleChange = (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (!ALLOWED.includes(file.type)) {
      toast.error("Choose a PNG, JPG or WEBP image");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("Choose an image of 5 MB or less");
      return;
    }
    setImage(file);
    const url = URL.createObjectURL(file);
    if (setPreview) setPreview(url);
    setLocalPreview(url);
  };

  const handleRemove = () => {
    setImage(null);
    setLocalPreview(null);
    if (setPreview) setPreview(null);
  };

  return (
    <div className="flex items-center gap-4 mb-5">
      <input type="file" accept="image/png,image/jpeg,image/webp" ref={inputRef} onChange={handleChange} className="hidden" />
      {shownPreview ? (
        <img src={shownPreview} alt="" className="w-16 h-16 rounded-full object-cover border border-rule" />
      ) : (
        <div className="w-16 h-16 rounded-full bg-desk flex items-center justify-center text-pencil" aria-hidden="true">
          <Camera size={22} />
        </div>
      )}
      <div>
        <p className="field-label !mb-1">{label}</p>
        <div className="flex gap-2">
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => inputRef.current.click()}>
            {shownPreview ? "Change" : "Upload"}
          </button>
          {shownPreview && (
            <button type="button" className="btn btn-ghost btn-sm text-danger" onClick={handleRemove}>
              <Trash2 size={15} /> Remove
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProfilePhotoSelector;
