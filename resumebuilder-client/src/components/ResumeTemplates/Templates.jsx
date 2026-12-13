import { ContactList, hasSection, Photo, SECTION_LABELS, SectionBody, usePage, dateRange, filled, Description } from "./TemplateParts.jsx";

// Each template: one page, 800px wide, reading font / spacing / section order from the resume.
// colors = [background tint, light, mid, primary (accent), text]

// ---------------------------------------------------------------
// 01 Classic: one column, no photo. The most ATS-friendly layout.
// ---------------------------------------------------------------
export const Classic = ({ resumeData, colors }) => {
  const page = usePage(resumeData, colors);
  const { p, c, order, density, colors: col } = page;
  return (
    <div style={{ ...page.pageStyle, padding: "44px 52px" }}>
      <header style={{ textAlign: "center", paddingBottom: density.gap }}>
        <h1 style={{ margin: 0, fontSize: "2.6em", fontWeight: 700, letterSpacing: "-0.01em", color: col.text }}>{p.fullName}</h1>
        {p.designation && <p style={{ margin: "4px 0 10px", fontSize: "1.15em", color: col.primary }}>{p.designation}</p>}
        <div style={{ display: "flex", justifyContent: "center" }}>
          <ContactList c={c} color={col.text} icons={false} />
        </div>
      </header>
      {order.filter((k) => hasSection(k, resumeData)).map((k) => (
        <section key={k} style={{ marginTop: density.gap }}>
          <h2 style={{ margin: "0 0 6px", fontSize: "0.95em", fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: col.primary, borderBottom: `1px solid ${col.mid}`, paddingBottom: 3 }}>
            {SECTION_LABELS[k]}
          </h2>
          <SectionBody k={k} data={resumeData} page={page} />
        </section>
      ))}
    </div>
  );
};

// ---------------------------------------------------------------
// 02 Sidebar: tinted side column with photo, contact and short lists.
// ---------------------------------------------------------------
const SIDE = ["skills", "languages", "certifications", "interests"];

export const Sidebar = ({ resumeData, colors }) => {
  const page = usePage(resumeData, colors);
  const { p, c, order, density, colors: col } = page;
  const Title = ({ children, onDark }) => (
    <h2 style={{ margin: "0 0 7px", fontSize: "0.82em", fontWeight: 700, letterSpacing: "0.14em", textTransform: "uppercase", color: onDark ? col.primary : col.primary }}>
      {children}
    </h2>
  );
  return (
    <div style={{ ...page.pageStyle, display: "flex" }}>
      <aside style={{ width: 252, background: col.bg, padding: "40px 26px", display: "flex", flexDirection: "column", gap: density.gap + 4 }}>
        <div>
          <Photo url={p.profilePreviewUrl} size={108} ring={col.mid} />
          <h1 style={{ margin: p.profilePreviewUrl ? "16px 0 0" : 0, fontSize: "1.9em", lineHeight: 1.15, fontWeight: 700 }}>{p.fullName}</h1>
          {p.designation && <p style={{ margin: "6px 0 0", color: col.primary, fontWeight: 600 }}>{p.designation}</p>}
        </div>
        <ContactList c={c} color={col.text} iconColor={col.primary} vertical />
        {order.filter((k) => SIDE.includes(k) && hasSection(k, resumeData)).map((k) => (
          <section key={k}>
            <Title>{SECTION_LABELS[k]}</Title>
            <SectionBody k={k} data={resumeData} page={page} variant={{ skills: "bars", languages: "bars" }} />
          </section>
        ))}
      </aside>
      <main style={{ flex: 1, padding: "40px 36px", display: "flex", flexDirection: "column", gap: density.gap }}>
        {order.filter((k) => !SIDE.includes(k) && hasSection(k, resumeData)).map((k) => (
          <section key={k}>
            <h2 style={{ margin: "0 0 8px", fontSize: "1.05em", fontWeight: 700, color: col.text, display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ width: 18, height: 3, background: col.primary, display: "inline-block" }} />
              {SECTION_LABELS[k]}
            </h2>
            <SectionBody k={k} data={resumeData} page={page} />
          </section>
        ))}
      </main>
    </div>
  );
};

// ---------------------------------------------------------------
// 03 Modern: solid header band, two columns underneath.
// ---------------------------------------------------------------
const MODERN_SIDE = ["skills", "education", "certifications", "languages", "interests"];

export const Modern = ({ resumeData, colors }) => {
  const page = usePage(resumeData, colors);
  const { p, c, order, density, colors: col } = page;
  const Title = ({ children }) => (
    <h2 style={{ margin: "0 0 8px", fontSize: "1.05em", fontWeight: 700, color: col.primary }}>{children}</h2>
  );
  return (
    <div style={page.pageStyle}>
      <header style={{ background: col.primary, color: "#fff", padding: "34px 44px", display: "flex", alignItems: "center", gap: 24 }}>
        <Photo url={p.profilePreviewUrl} size={92} ring="rgba(255,255,255,0.6)" />
        <div style={{ flex: 1 }}>
          <h1 style={{ margin: 0, fontSize: "2.4em", lineHeight: 1.1, fontWeight: 700 }}>{p.fullName}</h1>
          {p.designation && <p style={{ margin: "6px 0 12px", fontSize: "1.1em", opacity: 0.9 }}>{p.designation}</p>}
          <ContactList c={c} color="#fff" />
        </div>
      </header>
      <div style={{ display: "flex", gap: 30, padding: "30px 44px" }}>
        <main style={{ flex: 1, display: "flex", flexDirection: "column", gap: density.gap }}>
          {order.filter((k) => !MODERN_SIDE.includes(k) && hasSection(k, resumeData)).map((k) => (
            <section key={k}>
              <Title>{SECTION_LABELS[k]}</Title>
              <SectionBody k={k} data={resumeData} page={page} />
            </section>
          ))}
        </main>
        <aside style={{ width: 220, display: "flex", flexDirection: "column", gap: density.gap }}>
          {order.filter((k) => MODERN_SIDE.includes(k) && hasSection(k, resumeData)).map((k) => (
            <section key={k}>
              <Title>{SECTION_LABELS[k]}</Title>
              <SectionBody k={k} data={resumeData} page={page} variant={{ skills: "tags", languages: "bars" }} hideDates={k === "education" ? false : undefined} />
            </section>
          ))}
        </aside>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------
// 04 Minimal: section names and dates in a left margin column.
// ---------------------------------------------------------------
export const Minimal = ({ resumeData, colors }) => {
  const page = usePage(resumeData, colors);
  const { p, c, order, density, colors: col } = page;
  const MARGIN = 150;

  const timeline = (k) => {
    const items = filled(resumeData[k]);
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: density.itemGap + 2 }}>
        {items.map((it, i) => (
          <div key={i} style={{ display: "grid", gridTemplateColumns: `${MARGIN}px 1fr` }}>
            <div style={{ fontSize: "0.9em", opacity: 0.7, paddingRight: 12 }}>{dateRange(it.startDate, it.endDate)}</div>
            <div>
              {k === "workExperience" ? (
                <><strong>{it.role}</strong>{it.company && <span style={{ color: col.primary }}>{it.role ? ", " : ""}{it.company}</span>}</>
              ) : (
                <><strong>{it.degree}</strong>{it.institution && <div>{it.institution}</div>}</>
              )}
              <Description text={it.description} />
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div style={{ ...page.pageStyle, padding: "56px 60px" }}>
      <header style={{ display: "grid", gridTemplateColumns: `${MARGIN}px 1fr`, marginBottom: density.gap * 1.6 }}>
        <div />
        <div>
          <h1 style={{ margin: 0, fontSize: "2.5em", fontWeight: 400, letterSpacing: "-0.02em" }}>{p.fullName}</h1>
          {p.designation && <p style={{ margin: "2px 0 12px", fontSize: "1.1em", color: col.primary }}>{p.designation}</p>}
          <ContactList c={c} color={col.text} icons={false} />
        </div>
      </header>
      <div style={{ display: "flex", flexDirection: "column", gap: density.gap + 4 }}>
        {order.filter((k) => hasSection(k, resumeData)).map((k) => (
          <section key={k}>
            <h2 style={{ margin: "0 0 8px", fontSize: "0.95em", fontWeight: 700, color: col.primary, borderTop: `1px solid ${col.light}`, paddingTop: 10 }}>
              {SECTION_LABELS[k]}
            </h2>
            {k === "workExperience" || k === "education" ? (
              timeline(k)
            ) : (
              <div style={{ paddingLeft: MARGIN }}>
                <SectionBody k={k} data={resumeData} page={page} />
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------
// 05 Executive: strong name block with photo, accent rule on each section.
// ---------------------------------------------------------------
const EXEC_BOTTOM = ["skills", "languages", "interests", "certifications"];

export const Executive = ({ resumeData, colors }) => {
  const page = usePage(resumeData, colors);
  const { p, c, order, density, colors: col } = page;
  const Section = ({ k, variant }) => (
    <section style={{ borderLeft: `3px solid ${col.primary}`, paddingLeft: 14 }}>
      <h2 style={{ margin: "0 0 6px", fontSize: "1.1em", fontWeight: 700, color: col.text }}>{SECTION_LABELS[k]}</h2>
      <SectionBody k={k} data={resumeData} page={page} variant={variant} />
    </section>
  );
  const bottom = order.filter((k) => EXEC_BOTTOM.includes(k) && hasSection(k, resumeData));
  return (
    <div style={{ ...page.pageStyle, padding: "44px 50px" }}>
      <header style={{ display: "flex", alignItems: "flex-end", gap: 24, paddingBottom: 18, borderBottom: `2px solid ${col.text}`, marginBottom: density.gap + 4 }}>
        <div style={{ flex: 1 }}>
          <h1 style={{ margin: 0, fontSize: "2.8em", lineHeight: 1.05, fontWeight: 700, letterSpacing: "-0.02em" }}>{p.fullName}</h1>
          {p.designation && <p style={{ margin: "8px 0 10px", fontSize: "1.2em", color: col.primary, fontWeight: 600 }}>{p.designation}</p>}
          <ContactList c={c} color={col.text} iconColor={col.primary} />
        </div>
        <Photo url={p.profilePreviewUrl} size={104} radius="6px" />
      </header>
      <div style={{ display: "flex", flexDirection: "column", gap: density.gap + 2 }}>
        {order.filter((k) => !EXEC_BOTTOM.includes(k) && hasSection(k, resumeData)).map((k) => (
          <Section key={k} k={k} />
        ))}
        {bottom.length > 0 && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: density.gap + 2 }}>
            {bottom.map((k) => (
              <Section key={k} k={k} variant={{ skills: "tags" }} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const TEMPLATES = [
  { id: "01", name: "Classic", note: "One column, no photo. Best for ATS filters.", Component: Classic },
  { id: "02", name: "Sidebar", note: "Photo and skills in a side column.", Component: Sidebar },
  { id: "03", name: "Modern", note: "Coloured header, two columns.", Component: Modern },
  { id: "04", name: "Minimal", note: "Dates in the margin, lots of white space.", Component: Minimal },
  { id: "05", name: "Executive", note: "Bold name block with accent rules.", Component: Executive },
];

export const FREE_TEMPLATES = ["01", "02"];
