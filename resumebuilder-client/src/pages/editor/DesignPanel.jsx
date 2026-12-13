import { Link } from "react-router-dom";
import { ArrowDown, ArrowUp, Check, Lock } from "lucide-react";
import RenderResume from "../../components/ResumeTemplates/RenderResume.jsx";
import { TEMPLATES } from "../../components/ResumeTemplates/Templates.jsx";
import { DEFAULT_ORDER, SECTION_LABELS } from "../../components/ResumeTemplates/TemplateParts.jsx";
import { SAMPLE_RESUME } from "../../util/sampleResume";

export const PALETTES = [
  { name: "Navy", colors: ["#EEF2F6", "#D9E1EA", "#B7C4D3", "#1F3A5F", "#1A2233"] },
  { name: "Forest", colors: ["#EEF4F0", "#D5E5DA", "#A9C9B4", "#2F5D46", "#1B2420"] },
  { name: "Plum", colors: ["#F4EFF4", "#E4D6E4", "#C9AFC9", "#5B2E5B", "#231A23"] },
  { name: "Rust", colors: ["#F7F0EB", "#EBD9CC", "#D5B39B", "#8A3B12", "#2A1E18"] },
  { name: "Teal", colors: ["#ECF5F5", "#D2E8E8", "#A3CFCF", "#0F5E63", "#16292A"] },
  { name: "Graphite", colors: ["#F2F2F2", "#E0E0E0", "#BDBDBD", "#333333", "#141414"] },
];

const FONTS = [
  { id: "serif", label: "Serif", sample: "Source Serif", family: "'Source Serif 4', serif" },
  { id: "sans", label: "Sans", sample: "Source Sans", family: "'Source Sans 3', sans-serif" },
  { id: "mono", label: "Mono", sample: "Plex Mono", family: "'IBM Plex Mono', monospace" },
];

const DENSITIES = [
  { id: "compact", label: "Compact", note: "Fits more on one page" },
  { id: "normal", label: "Normal", note: "Balanced" },
  { id: "relaxed", label: "Relaxed", note: "More white space" },
];

const Group = ({ title, children, hint }) => (
  <fieldset className="mb-7">
    <legend className="text-[17px] font-bold mb-1">{title}</legend>
    {hint && <p className="text-[14px] text-pencil mb-3">{hint}</p>}
    {children}
  </fieldset>
);

const Choice = ({ selected, onClick, children, disabled, label }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-pressed={selected}
    aria-label={label}
    className={`relative text-left rounded-lg border-2 px-3 py-2.5 cursor-pointer disabled:cursor-not-allowed ${
      selected ? "border-ink bg-[#f4f6f9]" : "border-rule hover:border-pencil"
    }`}
  >
    {children}
    {selected && <Check size={16} className="absolute top-2 right-2" aria-hidden="true" />}
  </button>
);

// Everything about how the resume looks: layout, colours, font, spacing, section order.
const DesignPanel = ({ template, sectionOrder, allowedTemplates, onChange, onOrderChange }) => {
  const order = sectionOrder?.length ? sectionOrder : DEFAULT_ORDER;
  const set = (key, value) => onChange({ ...template, [key]: value });

  const move = (index, dir) => {
    const next = [...order];
    const [item] = next.splice(index, 1);
    next.splice(index + dir, 0, item);
    onOrderChange(next);
  };

  return (
    <div>
      <Group title="Layout">
        <div className="grid grid-cols-2 gap-3">
          {TEMPLATES.map((t) => {
            const locked = !allowedTemplates.includes(t.id);
            const selected = template?.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => !locked && set("theme", t.id)}
                aria-pressed={selected}
                aria-label={`${t.name} layout${locked ? ", needs Premium" : ""}`}
                className={`text-left rounded-lg border-2 p-2 cursor-pointer ${selected ? "border-ink" : "border-rule hover:border-pencil"} ${locked ? "opacity-70" : ""}`}
              >
                <div className="bg-desk rounded overflow-hidden h-[150px] flex justify-center pt-2 pointer-events-none" aria-hidden="true">
                  <div className="sheet">
                    <RenderResume templateId={t.id} resumeData={{ ...SAMPLE_RESUME, template: { ...template, theme: t.id } }} colorPalette={template?.colorPalette} containerWidth={150} />
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="font-semibold">{t.name}</span>
                  {locked ? <Lock size={15} className="text-pencil" /> : selected ? <Check size={16} /> : null}
                </div>
                <p className="text-[13px] text-pencil leading-snug">{t.note}</p>
              </button>
            );
          })}
        </div>
        {allowedTemplates.length < TEMPLATES.length && (
          <p className="mt-3 text-[14px] text-ink-soft">
            Locked layouts come with <Link to="/pricing" className="link font-semibold">Premium</Link>.
          </p>
        )}
      </Group>

      <Group title="Colour">
        <div className="grid grid-cols-3 gap-2">
          {PALETTES.map((p) => {
            const selected = template?.colorPalette?.join() === p.colors.join();
            return (
              <Choice key={p.name} selected={selected} onClick={() => set("colorPalette", p.colors)} label={`${p.name} colour`}>
                <span className="flex gap-1 mb-1.5" aria-hidden="true">
                  <span className="w-5 h-5 rounded-full" style={{ background: p.colors[3] }} />
                  <span className="w-5 h-5 rounded-full border border-rule" style={{ background: p.colors[0] }} />
                </span>
                <span className="text-[14px] font-semibold">{p.name}</span>
              </Choice>
            );
          })}
        </div>
      </Group>

      <Group title="Font">
        <div className="grid grid-cols-3 gap-2">
          {FONTS.map((f) => (
            <Choice key={f.id} selected={(template?.fontFamily || "serif") === f.id} onClick={() => set("fontFamily", f.id)} label={`${f.label} font`}>
              <span className="block text-[20px] leading-tight" style={{ fontFamily: f.family }}>Aa</span>
              <span className="text-[14px] font-semibold">{f.label}</span>
            </Choice>
          ))}
        </div>
      </Group>

      <Group title="Spacing">
        <div className="grid grid-cols-3 gap-2">
          {DENSITIES.map((d) => (
            <Choice key={d.id} selected={(template?.density || "normal") === d.id} onClick={() => set("density", d.id)} label={`${d.label} spacing`}>
              <span className="block text-[14px] font-semibold">{d.label}</span>
              <span className="block text-[12px] text-pencil leading-snug">{d.note}</span>
            </Choice>
          ))}
        </div>
      </Group>

      <Group title="Section order" hint="Move the sections that matter most for this job to the top. Side-column layouts keep short lists in the side.">
        <ol className="border border-rule rounded-lg divide-y divide-rule">
          {order.map((key, i) => (
            <li key={key} className="flex items-center justify-between pl-3 pr-1 py-1">
              <span><span className="text-pencil tabular-nums mr-2">{i + 1}.</span>{SECTION_LABELS[key]}</span>
              <span className="flex">
                <button type="button" className="btn btn-ghost !p-1.5" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Move ${SECTION_LABELS[key]} up`}>
                  <ArrowUp size={16} />
                </button>
                <button type="button" className="btn btn-ghost !p-1.5" disabled={i === order.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${SECTION_LABELS[key]} down`}>
                  <ArrowDown size={16} />
                </button>
              </span>
            </li>
          ))}
        </ol>
      </Group>
    </div>
  );
};

export default DesignPanel;
