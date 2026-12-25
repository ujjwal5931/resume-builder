/** The tick box that must be on before anything goes to the AI. */
const AiConsent = ({ ai, children }) => (
  <label className="flex items-start gap-2.5 text-[14px] cursor-pointer">
    <input type="checkbox" className="mt-1 size-4 shrink-0 accent-ink" checked={ai.agreed} onChange={(e) => ai.setAgreed(e.target.checked)} />
    <span>{children}</span>
  </label>
);

export default AiConsent;
