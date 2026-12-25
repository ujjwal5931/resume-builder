import { Code, Globe, Link2, Mail, MapPin, Phone } from "lucide-react";

// ---------------------------------------------------------------
// Page settings shared by every template
// ---------------------------------------------------------------

export const PAGE_WIDTH = 800;
export const PAGE_MIN_HEIGHT = 1131; // A4 ratio (1 : 1.414)

export const FONT_STACKS = {
  serif: "'Source Serif 4', Georgia, 'Times New Roman', serif",
  sans: "'Source Sans 3', Arial, Helvetica, sans-serif",
  mono: "'IBM Plex Mono', 'Courier New', monospace",
};

export const DENSITY = {
  compact: { gap: 12, itemGap: 6, lh: 1.35, fs: 11.5 },
  normal: { gap: 18, itemGap: 9, lh: 1.5, fs: 12 },
  relaxed: { gap: 24, itemGap: 12, lh: 1.62, fs: 12.5 },
};

export const SECTION_LABELS = {
  summary: "Summary",
  workExperience: "Experience",
  projects: "Projects",
  education: "Education",
  skills: "Skills",
  certifications: "Certifications",
  languages: "Languages",
  interests: "Interests",
};

export const DEFAULT_ORDER = Object.keys(SECTION_LABELS);

/** Everything a template needs, worked out once. */
export const usePage = (resumeData, colors) => {
  const t = resumeData.template || {};
  const density = DENSITY[t.density] || DENSITY.normal;
  const font = FONT_STACKS[t.fontFamily] || FONT_STACKS.serif;
  const order = (resumeData.sectionOrder?.length ? resumeData.sectionOrder : DEFAULT_ORDER).filter((k) => SECTION_LABELS[k]);
  const [bg, light, mid, primary, text] = colors;
  return {
    p: resumeData.profileInfo || {},
    c: resumeData.contactInfo || {},
    order,
    density,
    font,
    colors: { bg, light, mid, primary, text },
    pageStyle: {
      width: PAGE_WIDTH,
      minHeight: PAGE_MIN_HEIGHT,
      fontFamily: font,
      fontSize: density.fs,
      lineHeight: density.lh,
      color: text,
      background: "#fff",
    },
  };
};

// ---------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------

// "2024-05" -> "May 2024"
export const formatYearMonth = (value) => {
  if (!value) return "";
  const parts = value.split("-");
  if (parts.length < 2) return value;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[parseInt(parts[1], 10) - 1] || ""} ${parts[0]}`;
};

export const dateRange = (start, end) => {
  const s = formatYearMonth(start);
  const e = end ? formatYearMonth(end) : s ? "Present" : "";
  if (!s && !e) return "";
  return `${s} – ${e}`;
};

export const filled = (list) =>
  (list || []).filter((item) =>
    typeof item === "string" ? item.trim() : Object.entries(item || {}).some(([k, v]) => k !== "progress" && v)
  );

/** Is there anything to show for this section? */
export const hasSection = (key, resumeData) => {
  if (key === "summary") return Boolean(resumeData.profileInfo?.summary?.trim());
  return filled(resumeData[key]).length > 0;
};

// Make sure a link has http(s):// in front so the browser and PDF open it correctly
export const toUrl = (value) => {
  if (!value) return "";
  const v = value.trim();
  if (/^(https?:\/\/|mailto:|tel:)/i.test(v)) return v;
  return "https://" + v;
};

// For each contact field: what text to show and where the link goes.
// Long URLs are hidden behind a short label like "GitHub" or "LinkedIn".
export const contactLink = (key, value) => {
  if (!value) return null;
  if (key === "email") return { label: value, href: "mailto:" + value.trim() };
  if (key === "phone") return { label: value, href: "tel:" + value.replace(/\s/g, "") };
  if (key === "linkedIn") return { label: "LinkedIn", href: toUrl(value) };
  if (key === "github") return { label: "GitHub", href: toUrl(value) };
  if (key === "website") return { label: "Website", href: toUrl(value) };
  return { label: value, href: null }; // location: plain text
};

export const contactIcons = { location: MapPin, email: Mail, phone: Phone, linkedIn: Link2, github: Code, website: Globe };
export const CONTACT_KEYS = Object.keys(contactIcons);

export const ResumeLink = ({ href, children, color }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" style={{ color, textDecoration: "underline", textUnderlineOffset: 2 }}>
    {children}
  </a>
);

/** Contact details as one wrapping line, or as a list with icons. */
export const ContactList = ({ c, color, iconColor, vertical = false, icons = true }) => (
  <div style={{ display: "flex", flexDirection: vertical ? "column" : "row", flexWrap: "wrap", gap: vertical ? 6 : "4px 16px" }}>
    {CONTACT_KEYS.map((key) => {
      const link = contactLink(key, c[key]);
      if (!link) return null;
      const Icon = contactIcons[key];
      return (
        <span key={key} style={{ display: "inline-flex", alignItems: "center", gap: 6, wordBreak: "break-all" }}>
          {icons && <Icon size={11} color={iconColor || color} style={{ flexShrink: 0 }} />}
          {link.href ? <ResumeLink href={link.href} color={color}>{link.label}</ResumeLink> : link.label}
        </span>
      );
    })}
  </div>
);

/** A description: lines starting with "-" or "•" become bullet points. */
export const Description = ({ text }) => {
  if (!text) return null;
  const rows = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const bullets = rows.length > 1 || /^[-•*]/.test(rows[0] || "");
  if (!bullets) return <p style={{ margin: "3px 0 0", whiteSpace: "pre-line" }}>{text}</p>;
  return (
    <ul style={{ margin: "3px 0 0", paddingLeft: 16, listStyle: "disc" }}>
      {rows.map((r, i) => (
        <li key={i} style={{ marginTop: 2 }}>{r.replace(/^[-•*]\s*/, "")}</li>
      ))}
    </ul>
  );
};

const ProjectLinks = ({ project, color }) => {
  if (!project.github && !project.liveDemo) return null;
  return (
    <span style={{ display: "inline-flex", gap: 12, fontSize: "0.9em", fontWeight: 600 }}>
      {project.github && <ResumeLink href={toUrl(project.github)} color={color}>GitHub</ResumeLink>}
      {project.liveDemo && <ResumeLink href={toUrl(project.liveDemo)} color={color}>Live Demo</ResumeLink>}
    </span>
  );
};

const Row = ({ left, right, style }) => (
  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", ...style }}>
    <div>{left}</div>
    {right && <div style={{ whiteSpace: "nowrap", fontSize: "0.92em", opacity: 0.8 }}>{right}</div>}
  </div>
);

// No level chosen (for example after an import): no bar, because an empty one looks like "knows nothing"
const Bar = ({ value, color, track }) =>
  value ? (
    <div style={{ height: 4, background: track, borderRadius: 2, marginTop: 3 }}>
      <div style={{ height: 4, width: `${value}%`, background: color, borderRadius: 2 }} />
    </div>
  ) : null;

// ---------------------------------------------------------------
// Section bodies (without the heading). Templates choose the look via "variant".
// ---------------------------------------------------------------

export const SectionBody = ({ k, data, page, variant = {}, hideDates = false }) => {
  const { colors, density } = page;
  const gap = density.itemGap;

  switch (k) {
    case "summary":
      return <p style={{ margin: 0, whiteSpace: "pre-line" }}>{data.profileInfo?.summary}</p>;

    case "workExperience":
      return (
        <div style={{ display: "flex", flexDirection: "column", gap }}>
          {filled(data.workExperience).map((w, i) => (
            <div key={i}>
              <Row
                left={<span><strong>{w.role}</strong>{w.company && <>{w.role ? ", " : ""}{w.company}</>}</span>}
                right={hideDates ? null : dateRange(w.startDate, w.endDate)}
              />
              <Description text={w.description} />
            </div>
          ))}
        </div>
      );

    case "projects":
      return (
        <div style={{ display: "flex", flexDirection: "column", gap }}>
          {filled(data.projects).map((p, i) => (
            <div key={i}>
              <Row left={<strong>{p.title}</strong>} right={<ProjectLinks project={p} color={colors.primary} />} />
              <Description text={p.description} />
            </div>
          ))}
        </div>
      );

    case "education":
      return (
        <div style={{ display: "flex", flexDirection: "column", gap }}>
          {filled(data.education).map((e, i) => (
            <Row
              key={i}
              left={<span><strong>{e.degree}</strong>{e.institution && <><br />{e.institution}</>}</span>}
              right={hideDates ? null : dateRange(e.startDate, e.endDate)}
            />
          ))}
        </div>
      );

    case "skills": {
      const skills = filled(data.skills);
      if (variant.skills === "bars") {
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {skills.map((s, i) => (
              <div key={i}>
                <span>{s.name}</span>
                <Bar value={s.progress} color={colors.primary} track={colors.light} />
              </div>
            ))}
          </div>
        );
      }
      if (variant.skills === "tags") {
        return (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
            {skills.map((s, i) => (
              <span key={i} style={{ padding: "2px 8px", borderRadius: 3, background: colors.bg, border: `1px solid ${colors.light}` }}>
                {s.name}
              </span>
            ))}
          </div>
        );
      }
      return <p style={{ margin: 0 }}>{skills.map((s) => s.name).join(", ")}</p>;
    }

    case "certifications":
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {filled(data.certifications).map((c, i) => (
            <Row key={i} left={<span><strong>{c.title}</strong>{c.issuer && `, ${c.issuer}`}</span>} right={c.year} />
          ))}
        </div>
      );

    case "languages": {
      const langs = filled(data.languages);
      if (variant.languages === "bars") {
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {langs.map((l, i) => (
              <div key={i}>
                <span>{l.name}</span>
                <Bar value={l.progress} color={colors.mid} track={colors.light} />
              </div>
            ))}
          </div>
        );
      }
      return <p style={{ margin: 0 }}>{langs.map((l) => l.name).join(", ")}</p>;
    }

    case "interests":
      return <p style={{ margin: 0 }}>{filled(data.interests).join(", ")}</p>;

    default:
      return null;
  }
};

/** Profile photo, if there is one. */
export const Photo = ({ url, size = 96, ring, radius = "50%" }) =>
  url ? (
    <img
      src={url}
      alt=""
      crossOrigin="anonymous"
      style={{ width: size, height: size, borderRadius: radius, objectFit: "cover", border: ring ? `3px solid ${ring}` : "none", flexShrink: 0 }}
    />
  ) : null;
