import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Briefcase, Check, Crown, Download, FileCheck2, Link2, Mail, MessagesSquare, PenLine, Sparkles } from "lucide-react";
import Navbar from "../components/Navbar.jsx";
import RenderResume, { DEFAULT_COLORS } from "../components/ResumeTemplates/RenderResume.jsx";
import { FREE_TEMPLATES, TEMPLATES } from "../components/ResumeTemplates/Templates.jsx";
import { Reveal, ScoreRing, useCountUp, usePointerTilt, useScrollProgress } from "../components/fx.jsx";
import { SAMPLE_RESUME } from "../util/sampleResume";
import { analyzeResume } from "../util/ats";
import { useViewportWidth } from "../util/useViewportWidth";
import { useAppContext } from "../context/AppContext";

const STEPS = [
  {
    icon: PenLine,
    title: "Write it one section at a time",
    text: "Contact details, experience, projects, education and skills, each on its own short form. The page updates as you type.",
  },
  {
    icon: FileCheck2,
    title: "Check it against the job",
    text: "Get a score out of 100 with a plain list of what to fix. Paste the job description to see which keywords you're missing.",
  },
  {
    icon: Download,
    title: "Send it as a PDF, Word file or link",
    text: "Download an A4 PDF with clickable links or a Word file, email it straight from the app, or share a read-only link and see how many times it was opened.",
  },
];

const FEATURES = [
  "Live A4 preview",
  "ATS score out of 100",
  "Job description keyword match",
  "PDF with clickable links",
  "Word download",
  "AI job match with evidence",
  "Cover letters",
  "Interview practice",
  "Job tracker",
  "Email from the app",
  "Share link with view count",
  "5 layouts",
  "6 colour palettes",
  "3 fonts",
  "Autosave",
];

const TOOLS = [
  {
    icon: Briefcase,
    title: "Keep track of every job",
    text: "Save the advert, move it from applied to interview, and see when it is time to follow up.",
  },
  {
    icon: Mail,
    title: "A letter for each job",
    text: "Get a first draft made from your resume and the advert, then edit it and download a PDF.",
  },
  {
    icon: MessagesSquare,
    title: "Practise the questions",
    text: "Eight questions you could be asked, with feedback on the answers you write.",
  },
];

// Phrases a recruiter's highlighter would mark on the sample resume
const HIGHLIGHTS = ["Backend Developer, Java & Spring Boot", "from 40s to 6s", "used by 3,000 students"];

// Wraps those phrases (inside the rendered sample) in a highlighter mark that swipes in once
const useHighlights = (rootRef, phrases) => {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let delay = 1.1;
    phrases.forEach((phrase) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const i = node.nodeValue.indexOf(phrase);
        if (i === -1 || node.parentElement.classList.contains("mark")) continue;
        const hit = node.splitText(i);
        hit.splitText(phrase.length);
        const span = document.createElement("span");
        span.className = "mark mark-swipe";
        span.style.animationDelay = `${delay}s`;
        delay += 0.35;
        hit.parentNode.replaceChild(span, hit);
        span.appendChild(hit);
        break;
      }
    });
  }, [rootRef, phrases]);
};

/* ---------------- Hero: a fanned stack of real templates that follows the pointer ---------------- */
const SheetStack = ({ width, score }) => {
  const frontRef = useRef(null);
  const [stageRef, tilt] = usePointerTilt();
  const [ready, setReady] = useState(false);
  useHighlights(frontRef, HIGHLIGHTS);
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const sheets = [
    { id: "05", base: "translate3d(-22%, 4%, -160px) rotate(-9deg)", palette: ["#F3EEE6", "#E6DCCB", "#C9B79A", "#7A4E2D", "#2A1F17"] },
    { id: "02", base: "translate3d(18%, -3%, -80px) rotate(6deg)", palette: DEFAULT_COLORS },
    { id: "01", base: "translate3d(0, 0, 0) rotate(-1deg)", palette: DEFAULT_COLORS, front: true },
  ];

  return (
    <div ref={stageRef} className="relative mx-auto" style={{ width, perspective: 1600 }}>
      <div
        className="relative"
        style={{
          transformStyle: "preserve-3d",
          transform: `rotateY(${tilt.x * 14}deg) rotateX(${-tilt.y * 10}deg)`,
          transition: "transform 0.5s cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        {sheets.map((s, i) => (
          <div
            key={s.id}
            ref={s.front ? frontRef : undefined}
            className={`sheet overflow-hidden ${s.front ? "relative" : "absolute inset-x-0 top-0"}`}
            aria-hidden={!s.front}
            style={{
              transform: ready ? s.base : "translate3d(0, 40px, 0) rotate(0deg)",
              opacity: ready ? (s.front ? 1 : 0.92) : 0,
              transition: `transform 1.1s ${0.1 + i * 0.12}s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.8s ${i * 0.12}s`,
              maxHeight: s.front ? undefined : width * 1.3,
            }}
          >
            <RenderResume templateId={s.id} resumeData={SAMPLE_RESUME} colorPalette={s.palette} containerWidth={width} />
          </div>
        ))}

        {/* notes pinned to the page */}
        <div
          className="absolute -left-6 md:-left-16 top-[38%] sheet !rounded-xl px-4 py-3 flex items-center gap-3"
          style={{ transform: "translateZ(60px) rotate(-3deg)", animation: "float 6s ease-in-out infinite" }}
        >
          <ScoreRing score={score} size={52} stroke={5} label="ATS score for this sample" />
          <div className="leading-tight">
            <p className="text-[13px] font-bold">ATS check</p>
            <p className="text-[12px] text-pencil">this sample, out of 100</p>
          </div>
        </div>
        <p
          className="absolute -right-2 -top-12 accent text-pen text-[24px] leading-none max-sm:hidden"
          style={{ transform: "translateZ(80px) rotate(4deg)" }}
          aria-hidden="true"
        >
          numbers stand out ↓
        </p>
      </div>
    </div>
  );
};

/* ---------------- Scroll story: the page builds itself ---------------- */
const BuildStory = ({ score }) => {
  const trackRef = useRef(null);
  const progress = useScrollProgress(trackRef, 0, 1);
  const active = Math.min(STEPS.length - 1, Math.floor(progress * STEPS.length * 0.999));
  const reveal = Math.min(1, progress / 0.4);
  const shownScore = useCountUp(score, active >= 1, 1400);
  const vw = useViewportWidth();
  const sheetW = Math.min(440, vw - 48);

  return (
    <section className="relative border-y border-rule bg-paper/70">
      {/* desktop: sticky page on the left, steps scroll on the right */}
      <div ref={trackRef} className="hidden lg:block" style={{ height: "260vh" }}>
        <div className="sticky top-16 h-[calc(100vh-4rem)] max-w-[1200px] mx-auto px-8 grid grid-cols-[1fr_1fr] gap-16 items-center">
          <div className="relative flex justify-center">
            <div className="relative sheet overflow-hidden" style={{ width: sheetW }}>
              <RenderResume templateId="01" resumeData={SAMPLE_RESUME} colorPalette={DEFAULT_COLORS} containerWidth={sheetW} />
              {/* paper not yet written */}
              <div
                className="absolute inset-x-0 bottom-0 bg-paper"
                style={{ height: `${(1 - reveal) * 100}%`, transition: "height 0.2s linear" }}
              >
                <div className="absolute -top-px inset-x-0 h-[2px] bg-highlight" />
                <span className="absolute -top-3 right-6 inline-flex size-6 items-center justify-center rounded-full bg-ink text-white">
                  <PenLine size={13} />
                </span>
              </div>
            </div>

            <div
              className="absolute -right-2 top-10 sheet !rounded-2xl p-4 flex items-center gap-3 transition-all duration-700"
              style={{ opacity: active >= 1 ? 1 : 0, transform: active >= 1 ? "none" : "translateY(16px) scale(0.95)" }}
            >
              <ScoreRing score={shownScore} size={64} />
              <div>
                <p className="font-bold text-[14px]">ATS score</p>
                <p className="text-[12px] text-pencil max-w-[9rem]">Tips tell you what to fix</p>
              </div>
            </div>

            <div
              className="absolute -left-4 bottom-16 flex flex-col gap-2 transition-all duration-700"
              style={{ opacity: active >= 2 ? 1 : 0, transform: active >= 2 ? "none" : "translateX(-16px)" }}
            >
              {[
                { icon: Download, t: "Download PDF" },
                { icon: Mail, t: "Email it" },
                { icon: Link2, t: "Share a link" },
              ].map(({ icon: Icon, t }, i) => (
                <span
                  key={t}
                  className="sheet !rounded-full px-3.5 py-2 text-[14px] font-semibold inline-flex items-center gap-2 w-fit"
                  style={{ transitionDelay: `${i * 0.08}s` }}
                >
                  <Icon size={15} /> {t}
                </span>
              ))}
            </div>
          </div>

          <div>
            <p className="eyebrow">How it works</p>
            <h2 className="mt-3 text-[44px] leading-[1.02] font-extrabold">
              From blank page to <span className="accent text-[1.12em]">sent.</span>
            </h2>
            <ol className="mt-10 space-y-3">
              {STEPS.map((s, i) => {
                const on = i === active;
                const Icon = s.icon;
                return (
                  <li
                    key={s.title}
                    className={`rounded-2xl border p-5 transition-all duration-500 ${on ? "bg-paper border-ink shadow-[0_18px_40px_-24px_rgba(20,33,61,0.5)]" : "border-transparent opacity-45"}`}
                  >
                    <div className="flex items-center gap-3">
                      <span className={`inline-flex size-9 items-center justify-center rounded-full transition-colors ${on ? "bg-highlight" : "bg-desk"}`}>
                        <Icon size={17} />
                      </span>
                      <h3 className="text-[20px] font-bold">{s.title}</h3>
                    </div>
                    <p className="mt-2 pl-12 text-ink-soft leading-relaxed">{s.text}</p>
                  </li>
                );
              })}
            </ol>
            <div className="mt-6 ml-5 h-1 w-48 rounded-full bg-desk-deep overflow-hidden">
              <div className="h-full bg-ink rounded-full" style={{ width: `${progress * 100}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* phones and tablets: simple stacked steps */}
      <div className="lg:hidden max-w-[640px] mx-auto px-5 py-16">
        <p className="eyebrow">How it works</p>
        <h2 className="mt-3 text-[34px] leading-[1.05] font-extrabold">
          From blank page to <span className="accent text-[1.12em]">sent.</span>
        </h2>
        <ol className="mt-8 space-y-4">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            return (
              <Reveal as="li" key={s.title} delay={i * 0.08} className="panel p-5">
                <div className="flex items-center gap-3">
                  <span className="inline-flex size-9 items-center justify-center rounded-full bg-highlight">
                    <Icon size={17} />
                  </span>
                  <h3 className="text-[19px] font-bold">{s.title}</h3>
                </div>
                <p className="mt-2 text-ink-soft leading-relaxed">{s.text}</p>
              </Reveal>
            );
          })}
        </ol>
      </div>
    </section>
  );
};

const LandingPage = () => {
  const { user } = useAppContext();
  const start = user ? "/dashboard" : "/register";
  const vw = useViewportWidth();
  const stackWidth = Math.min(440, vw - 64);
  const score = useMemo(() => analyzeResume(SAMPLE_RESUME).score, []);

  return (
    <div className="min-h-screen overflow-x-clip">
      <Navbar />

      {/* Hero */}
      <section className="relative">
        <div aria-hidden="true" className="pointer-events-none absolute right-[-10%] top-[-20%] h-[640px] w-[640px] rounded-full bg-highlight/25 blur-[120px]" />
        <div className="relative max-w-[1240px] mx-auto px-5 md:px-8 pt-12 md:pt-20 pb-24 grid lg:grid-cols-[1.05fr_1fr] gap-16 lg:gap-10 items-center">
          <div className="max-w-xl">
            <p className="eyebrow inline-flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-pen" /> Resume builder with an ATS check
            </p>
            <h1 className="mt-5 text-[44px] sm:text-[56px] md:text-[72px] leading-[0.98] font-extrabold tracking-[-0.03em]">
              Write a resume a recruiter reads in{" "}
              <span className="accent mark mark-swipe text-[1.1em] tracking-[-0.01em]" style={{ animationDelay: "0.6s" }}>
                six seconds.
              </span>
            </h1>
            <p className="mt-7 text-[19px] leading-relaxed text-ink-soft max-w-lg">
              Fill in one section at a time and watch the page update. Check it against the job you want, then download a PDF or share a link.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link to={start} className="btn btn-primary group !rounded-full !px-7 !py-3.5 text-[16px]">
                {user ? "Open your resumes" : "Create your resume"}
                <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
              </Link>
              {!user && (
                <Link to="/login" className="btn btn-ghost !rounded-full !py-3.5 text-[16px]">
                  I already have an account
                </Link>
              )}
            </div>
            <ul className="mt-9 grid sm:grid-cols-3 gap-3 text-[14px] text-ink-soft">
              {["Free to start, with 2 layouts", "No watermark on your PDF", "Private unless you share a link"].map((t) => (
                <li key={t} className="flex items-start gap-2">
                  <Check size={16} className="mt-0.5 shrink-0 text-ok" aria-hidden="true" /> {t}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative py-6">
            <SheetStack width={stackWidth} score={score} />
          </div>
        </div>
      </section>

      {/* Features ticker */}
      <section aria-label="Features" className="relative border-y border-rule bg-ink text-white overflow-hidden py-4">
        <div className="marquee flex w-max gap-10 pr-10">
          {[...FEATURES, ...FEATURES].map((f, i) => (
            <span key={i} aria-hidden={i >= FEATURES.length} className="inline-flex items-center gap-3 font-display text-[18px] font-semibold whitespace-nowrap">
              <Sparkles size={15} className="text-highlight" /> {f}
            </span>
          ))}
        </div>
      </section>

      <BuildStory score={score} />

      {/* Layouts */}
      <section className="max-w-[1240px] mx-auto px-5 md:px-8 py-24">
        <Reveal className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="eyebrow">Layouts</p>
            <h2 className="mt-3 text-[36px] md:text-[48px] leading-[1.02] font-extrabold max-w-2xl">
              Five layouts. <span className="accent text-[1.1em]">One</span> set of content.
            </h2>
          </div>
          <p className="text-ink-soft max-w-sm">Switch layout, colours, font and spacing at any time. Your words stay where they are.</p>
        </Reveal>
        <ul className="mt-12 flex gap-6 overflow-x-auto pb-6 -mx-5 px-5 md:mx-0 md:px-0 md:grid md:grid-cols-5 md:overflow-visible [scrollbar-width:none]">
          {TEMPLATES.map((t, i) => {
            const free = FREE_TEMPLATES.includes(t.id);
            return (
              <Reveal as="li" key={t.id} delay={i * 0.07} className="shrink-0 w-[200px] md:w-auto">
                <div className="lift sheet overflow-hidden relative">
                  <div className="pointer-events-none" aria-hidden="true">
                    <RenderResume templateId={t.id} resumeData={SAMPLE_RESUME} colorPalette={DEFAULT_COLORS} containerWidth={vw >= 768 ? Math.min(216, (Math.min(vw, 1240) - 64 - 96) / 5) : 200} />
                  </div>
                  {!free && (
                    <span className="absolute top-2 right-2 tag !bg-highlight !text-[11px]">
                      <Crown size={11} /> Premium
                    </span>
                  )}
                </div>
                <p className="mt-4 font-bold">{t.name}</p>
                <p className="text-[14px] text-pencil leading-snug">{t.note}</p>
              </Reveal>
            );
          })}
        </ul>
      </section>

      {/* After the resume */}
      <section className="border-y border-rule bg-paper/70">
        <div className="max-w-[1240px] mx-auto px-5 md:px-8 py-20 md:py-24 grid lg:grid-cols-[0.8fr_1.2fr] gap-12 items-start">
          <Reveal>
            <p className="eyebrow">After the resume</p>
            <h2 className="mt-3 text-[36px] md:text-[48px] leading-[1.02] font-extrabold">
              Then get the <span className="accent text-[1.1em]">interview.</span>
            </h2>
            <p className="mt-5 text-[17px] text-ink-soft max-w-md">
              The AI suggests and you decide. It only gets your text when you ask for something, without your name or contact
              details, and it warns you when a suggestion says something your resume doesn't.
            </p>
          </Reveal>
          <ul className="space-y-3">
            {TOOLS.map(({ icon: Icon, title, text }, i) => (
              <Reveal as="li" key={title} delay={i * 0.08} className="panel !rounded-2xl p-5 md:p-6 flex gap-4">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-highlight">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-[20px] font-bold">{title}</h3>
                  <p className="mt-1 text-ink-soft leading-relaxed">{text}</p>
                </div>
              </Reveal>
            ))}
          </ul>
        </div>
      </section>

      {/* Plans */}
      <section className="max-w-[1240px] mx-auto px-5 md:px-8 py-24">
        <Reveal>
          <p className="eyebrow">Pricing</p>
          <h2 className="mt-3 text-[36px] md:text-[48px] leading-[1.02] font-extrabold">
            One payment, <span className="accent text-[1.1em]">no subscription.</span>
          </h2>
        </Reveal>
        <div className="mt-12 grid md:grid-cols-2 gap-6">
          <Reveal className="panel !rounded-3xl p-8 flex flex-col">
            <p className="font-display text-[22px] font-bold">Free</p>
            <p className="mt-1 font-display text-[56px] font-extrabold leading-none">₹0</p>
            <ul className="mt-6 space-y-2.5 text-ink-soft">
              {["Classic and Sidebar layouts", "ATS check and keyword match", "PDF and Word download, email and share link", "Job tracker, cover letters and interview practice"].map((t) => (
                <li key={t} className="flex gap-2"><Check size={18} className="mt-0.5 text-ok shrink-0" /> {t}</li>
              ))}
            </ul>
            <Link to={start} className="btn btn-secondary !rounded-full mt-8 self-start">Start free</Link>
          </Reveal>
          <Reveal delay={0.1} className="relative overflow-hidden rounded-3xl bg-ink text-white p-8 flex flex-col shadow-[0_30px_60px_-30px_rgba(20,33,61,0.8)]">
            <div aria-hidden="true" className="absolute -right-20 -top-20 size-64 rounded-full bg-highlight/10 blur-3xl" />
            <p className="relative font-display text-[22px] font-bold inline-flex items-center gap-2">
              <Crown size={20} className="text-highlight" /> Premium
            </p>
            <p className="relative mt-1 font-display text-[56px] font-extrabold leading-none">
              <span className="text-highlight">₹999</span> <span className="text-[18px] font-semibold text-white/60">once</span>
            </p>
            <ul className="relative mt-6 space-y-2.5 text-white/80">
              {["Everything in Free", "Adds Modern, Minimal and Executive layouts", "More AI requests a day", "Pay once through Razorpay"].map((t) => (
                <li key={t} className="flex gap-2"><Check size={18} className="mt-0.5 text-highlight shrink-0" /> {t}</li>
              ))}
            </ul>
            <Link to={user ? "/pricing" : "/register"} className="btn btn-highlight !rounded-full mt-8 self-start">
              {user ? "See Premium" : "Create an account"}
            </Link>
          </Reveal>
        </div>
      </section>

      {/* Final call */}
      <section className="border-t border-rule bg-paper/70">
        <Reveal className="max-w-[1000px] mx-auto px-5 md:px-8 py-24 md:py-32 text-center">
          <h2 className="text-[40px] md:text-[68px] leading-[1] font-extrabold tracking-[-0.03em]">
            Your next interview starts with <span className="accent text-[1.1em] pen-underline">one good page.</span>
          </h2>
          <Link to={start} className="btn btn-primary group !rounded-full !px-8 !py-4 text-[17px] mt-10">
            {user ? "Open your resumes" : "Create your resume"}
            <ArrowRight size={19} className="transition-transform group-hover:translate-x-1" />
          </Link>
        </Reveal>
      </section>

      <footer className="border-t border-rule">
        <div className="max-w-[1240px] mx-auto px-5 md:px-8 py-8 text-sm text-pencil flex flex-wrap justify-between gap-3">
          <span className="font-display font-bold text-ink">Resume Builder</span>
          <span>Built with React and Spring Boot</span>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
