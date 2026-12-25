import { useEffect, useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";

/** A "…" button with a list of actions: [{ label, icon, onClick, disabled }] */
const MoreMenu = ({ label, items, className = "" }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button type="button" className="btn btn-secondary btn-sm !rounded-full" onClick={() => setOpen(!open)} aria-label={label} aria-haspopup="menu" aria-expanded={open}>
        <MoreHorizontal size={16} aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-52 panel shadow-lg py-1 z-40">
          {items.map(({ label: text, icon: Icon, onClick, disabled }) => (
            <button
              key={text}
              type="button"
              role="menuitem"
              disabled={disabled}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 hover:bg-desk cursor-pointer disabled:opacity-50"
              onClick={() => { setOpen(false); onClick(); }}
            >
              <Icon size={17} aria-hidden="true" /> {text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default MoreMenu;
