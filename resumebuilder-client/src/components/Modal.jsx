import { useEffect, useRef } from "react";
import { X } from "lucide-react";

const Modal = ({ isOpen, onClose, title, children, actions, wide = false }) => {
  const dialogRef = useRef(null);

  // Keep the latest onClose without re-running the effect below.
  // (Parents pass a new arrow function on every render; if the effect depended on it,
  // it would run again on every key press and pull focus out of the text field.)
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  // Runs once each time the dialog opens
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onCloseRef.current();
      if (e.key !== "Tab" || !dialogRef.current) return;
      // Tab goes round inside the dialog, not to the page behind it
      const items = [...dialogRef.current.querySelectorAll("a[href], button, input, textarea, select")].filter((el) => !el.disabled);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const inside = dialogRef.current.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current || !inside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !inside)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const previous = document.activeElement;
    // Put the cursor in the first field if there is one, otherwise on the dialog itself
    const firstField = dialogRef.current?.querySelector("input:not([type=hidden]), textarea, select");
    (firstField || dialogRef.current)?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-center items-center bg-ink/40 p-3" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`bg-paper rounded-xl shadow-2xl flex flex-col max-h-[92vh] w-full ${wide ? "max-w-6xl" : "max-w-lg"} outline-none`}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-rule">
          <h2 className="text-xl font-bold">{title}</h2>
          <div className="flex items-center gap-2">
            {actions}
            <button type="button" className="btn btn-ghost !p-2" onClick={onClose} aria-label="Close">
              <X size={20} />
            </button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

export default Modal;
