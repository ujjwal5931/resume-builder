import { ArrowUpRight, Code, Globe, Link2, Mail, Phone } from "lucide-react";
import { contactLink, Description, toUrl } from "./ResumeTemplates/TemplateParts.jsx";

const ICONS = { email: Mail, phone: Phone, linkedIn: Link2, github: Code, website: Globe };

const external = (href) => (/^https?:/i.test(href) ? { target: "_blank", rel: "noopener noreferrer" } : {});

const contacts = (data) => Object.keys(ICONS).map((key) => ({ key, ...contactLink(key, data[key]) })).filter((l) => l.href);

const Contacts = ({ data, className }) => {
  const links = contacts(data);
  if (!links.length) return null;
  return (
    <ul className="flex flex-wrap gap-2.5" aria-label="Contact and links">
      {links.map(({ key, label, href }) => {
        const Icon = ICONS[key];
        return (
          <li key={key} className="max-w-full">
            <a href={href} {...external(href)} className={`inline-flex max-w-full items-center gap-2 px-4 py-2 text-[15px] font-semibold transition-colors ${className}`}>
              <Icon size={16} aria-hidden="true" className="shrink-0" /> <span className="min-w-0 break-all">{label}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
};

const ProjectLinks = ({ project, className }) => {
  const links = [["Live site", project.liveDemo], ["Code", project.github]].filter(([, url]) => url?.trim());
  if (!links.length) return null;
  return (
    <p className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
      {links.map(([label, url]) => (
        <a key={label} href={toUrl(url)} target="_blank" rel="noopener noreferrer" aria-label={`${label}: ${project.title || "project"}`} className={`inline-flex items-center gap-1 text-[15px] font-semibold underline underline-offset-4 ${className}`}>
          {label} <ArrowUpRight size={15} aria-hidden="true" />
        </a>
      ))}
    </p>
  );
};

const Photo = ({ url, className }) => (url ? <img src={url} alt="" className={`object-cover shrink-0 ${className}`} /> : null);

const Section = ({ title, heading, show, className = "", children }) =>
  show ? (
    <section className={className}>
      <h2 className={heading}>{title}</h2>
      {children}
    </section>
  ) : null;

const Paper = ({ d }) => {
  const heading = "!font-serif text-[22px] font-bold";
  const row = "border-t border-rule py-9 grid gap-x-10 gap-y-4 @3xl:grid-cols-[180px_1fr]";
  return (
    <div className="mx-auto max-w-[920px] px-5 @3xl:px-10 py-12 @3xl:py-20">
      <header className="pb-10 flex flex-col-reverse gap-6 @3xl:flex-row @3xl:justify-between">
        <div className="min-w-0">
          <h1 className="!font-serif font-bold break-words text-[42px] @3xl:text-[64px] leading-[1.02] tracking-[-0.02em]">{d.fullName}</h1>
          {d.headline?.trim() && <p className="mt-3 text-[19px] @3xl:text-[22px] text-ink-soft"><span className="mark">{d.headline}</span></p>}
          <div className="mt-6"><Contacts data={d} className="rounded-full border border-rule hover:border-ink" /></div>
        </div>
        <Photo url={d.photo} className="size-28 @3xl:size-36 rounded-full" />
      </header>
      <Section title="About" heading={heading} className={row} show={d.summary?.trim()}>
        <p className="font-serif text-[19px] leading-relaxed whitespace-pre-line break-words">{d.summary}</p>
      </Section>
      <Section title="Projects" heading={heading} className={row} show={d.projects.length}>
        <ul className="space-y-9 min-w-0">
          {d.projects.map((p, i) => (
            <li key={i} className="break-words">
              <h3 className="text-[20px] font-bold">{p.title}</h3>
              <div className="mt-1 text-[17px] text-ink-soft"><Description text={p.description} /></div>
              <ProjectLinks project={p} className="hover:text-pen" />
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Skills" heading={heading} className={row} show={d.skills.length}>
        <p className="text-[17px] leading-loose">{d.skills.join("  ·  ")}</p>
      </Section>
    </div>
  );
};

const Night = ({ d }) => {
  const heading = "!font-mono text-[14px] font-medium text-highlight !tracking-normal";
  return (
    <div className="mx-auto max-w-[1080px] px-5 @3xl:px-10 py-12 @3xl:py-20">
      <header className="flex flex-col gap-6 @3xl:flex-row @3xl:items-center @3xl:gap-10">
        <Photo url={d.photo} className="size-24 @3xl:size-40 rounded-3xl" />
        <div className="min-w-0">
          <p className="font-mono text-[15px] text-highlight break-words">{d.headline}</p>
          <h1 className="mt-2 font-extrabold break-words text-[40px] @3xl:text-[60px] leading-[1.02]">{d.fullName}</h1>
        </div>
      </header>
      {d.summary?.trim() && <p className="mt-8 max-w-[68ch] text-[18px] leading-relaxed text-[#c4cddd] whitespace-pre-line break-words">{d.summary}</p>}
      <div className="mt-8"><Contacts data={d} className="rounded-xl bg-white/10 hover:bg-highlight hover:text-ink" /></div>
      <Section title="Projects" heading={heading} className="mt-16" show={d.projects.length}>
        <ul className="mt-5 grid gap-4 @3xl:grid-cols-2">
          {d.projects.map((p, i) => (
            <li key={i} className="flex flex-col rounded-2xl border border-white/12 bg-white/5 p-6 break-words min-w-0">
              <h3 className="text-[21px] font-bold">{p.title}</h3>
              <div className="mt-1 text-[16px] text-[#c4cddd]"><Description text={p.description} /></div>
              <div className="mt-auto"><ProjectLinks project={p} className="text-highlight hover:text-white" /></div>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Skills" heading={heading} className="mt-14" show={d.skills.length}>
        <ul className="mt-5 flex flex-wrap gap-2">
          {d.skills.map((s, i) => <li key={i} className="rounded-lg border border-white/20 px-3 py-1.5 font-mono text-[14px] break-all">{s}</li>)}
        </ul>
      </Section>
    </div>
  );
};

const Bold = ({ d }) => {
  const heading = "font-extrabold text-[30px] @3xl:text-[44px] leading-none";
  const inner = "mx-auto max-w-[1080px] px-5 @3xl:px-10";
  return (
    <>
      <header className="bg-highlight text-ink">
        <div className={`${inner} py-12 @3xl:py-24 grid gap-8 @3xl:grid-cols-[1fr_auto] @3xl:items-end`}>
          <div className="min-w-0">
            <h1 className="font-extrabold break-words text-[52px] @3xl:text-[104px] leading-[0.9] tracking-[-0.04em]">{d.fullName}</h1>
            <p className="mt-6 text-[20px] @3xl:text-[26px] font-semibold">{d.headline}</p>
          </div>
          <Photo url={d.photo} className="size-32 @3xl:size-52 rounded-[28px]" />
        </div>
      </header>
      <div className={`${inner} py-12 @3xl:py-20 space-y-16`}>
        {d.summary?.trim() && <p className="max-w-[40ch] font-display font-semibold text-[24px] @3xl:text-[32px] leading-snug whitespace-pre-line break-words">{d.summary}</p>}
        <Section title="Projects" heading={heading} show={d.projects.length}>
          <ul className="mt-6 border-b-2 border-ink">
            {d.projects.map((p, i) => (
              <li key={i} className="border-t-2 border-ink py-7 grid gap-x-10 gap-y-2 @3xl:grid-cols-[2fr_3fr]">
                <h3 className="min-w-0 text-[24px] @3xl:text-[28px] font-bold leading-tight break-words">{p.title}</h3>
                <div className="min-w-0 text-[17px] text-ink-soft break-words">
                  <Description text={p.description} />
                  <ProjectLinks project={p} className="text-ink hover:text-pen" />
                </div>
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Skills" heading={heading} show={d.skills.length}>
          <ul className="mt-6 flex flex-wrap gap-2.5">
            {d.skills.map((s, i) => <li key={i} className="rounded-full bg-ink px-4 py-2 text-[16px] font-semibold text-white break-all">{s}</li>)}
          </ul>
        </Section>
      </div>
      {contacts(d).length > 0 && (
        <div className="bg-ink text-white">
          <div className={`${inner} py-12`}><Contacts data={d} className="rounded-full bg-white text-ink hover:bg-highlight" /></div>
        </div>
      )}
    </>
  );
};

const LOOKS = {
  paper: { Look: Paper, className: "bg-paper text-ink" },
  night: { Look: Night, className: "bg-[#0e1626] text-white" },
  bold: { Look: Bold, className: "bg-paper text-ink" },
};

/** One user's public page. It follows the width of its container, so the preview looks like the real thing. */
const PortfolioPage = ({ data, footer }) => {
  const { Look, className } = LOOKS[data.design] || LOOKS.paper;
  return (
    <div className={`@container flex min-h-full flex-col ${className}`}>
      <div className="flex-1"><Look d={data} /></div>
      {footer}
    </div>
  );
};

export default PortfolioPage;
