import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import Navbar from "../components/Navbar.jsx";
import RenderResume from "../components/ResumeTemplates/RenderResume.jsx";
import { SAMPLE_RESUME } from "../util/sampleResume";
import { useAppContext } from "../context/AppContext";
import { DEFAULT_COLORS } from "../components/ResumeTemplates/RenderResume.jsx";

const STEPS = [
  {
    title: "Write it one section at a time",
    text: "Contact details, experience, projects, education and skills, each on its own short form. The page on the right updates as you type.",
  },
  {
    title: "Check it against the job",
    text: "Get a score out of 100 with a plain list of what to fix. Paste the job description to see which keywords you're missing.",
  },
  {
    title: "Send it as a PDF or a link",
    text: "Download an A4 PDF with clickable links, email it straight from the app, or share a read-only link and see how many times it was opened.",
  },
];

// Phrases a recruiter's highlighter would mark on the sample resume
const HIGHLIGHTS = ["Backend Developer, Java & Spring Boot", "from 40s to 6s", "used by 3,000 students"];

// Wraps those phrases (inside the rendered sample) in a highlighter mark that swipes in once
const useHighlights = (rootRef, phrases) => {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let delay = 0.5;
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

const LandingPage = () => {
  const { user } = useAppContext();
  const start = user ? "/dashboard" : "/register";
  const sheetRef = useRef(null);
  const [sheetWidth, setSheetWidth] = useState(480);
  useHighlights(sheetRef, HIGHLIGHTS);

  useEffect(() => {
    const update = () => setSheetWidth(Math.min(480, window.innerWidth - 48));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  return (
    <div className="min-h-screen">
      <Navbar />

      {/* Hero: the resume itself, marked up the way a recruiter reads it */}
      <section className="max-w-[1200px] mx-auto px-5 md:px-8 pt-14 md:pt-20 pb-16 grid lg:grid-cols-[1fr_520px] gap-12 items-center overflow-x-hidden">
        <div className="max-w-xl">
          <h1 className="text-[40px] sm:text-[48px] md:text-[60px] leading-[1.02] font-extrabold">
            Write a resume a recruiter can read in six seconds.
          </h1>
          <p className="mt-6 text-[19px] leading-relaxed text-ink-soft">
            Fill in one section at a time and watch the page update. Check it against the job you want, then download a PDF or share a link.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link to={start} className="btn btn-primary !px-6 !py-3 text-[16px]">
              {user ? "Open your resumes" : "Create your resume"}
            </Link>
            {!user && (
              <Link to="/login" className="btn btn-ghost !py-3 text-[16px]">
                I already have an account
              </Link>
            )}
          </div>
          <ul className="mt-8 space-y-2 text-[15px] text-ink-soft">
            {["Free to start, with 2 layouts", "No watermark on your PDF", "Your data stays private unless you share a link"].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <Check size={17} className="text-ok" aria-hidden="true" /> {t}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative mx-auto lg:mx-0" ref={sheetRef}>
          <div className="sheet overflow-hidden rotate-[1.2deg]">
            <RenderResume templateId="01" resumeData={SAMPLE_RESUME} colorPalette={DEFAULT_COLORS} containerWidth={sheetWidth} />
          </div>
        </div>
      </section>

      {/* How it works: a real three-step sequence */}
      <section className="bg-paper border-y border-rule">
        <div className="max-w-[1200px] mx-auto px-5 md:px-8 py-16">
          <h2 className="text-[32px] font-bold max-w-2xl">From blank page to sent, in three steps</h2>
          <ol className="mt-10 grid md:grid-cols-3 gap-10">
            {STEPS.map((s, i) => (
              <li key={s.title}>
                <span className="font-display text-[44px] font-extrabold text-rule leading-none">{i + 1}</span>
                <h3 className="mt-3 text-[20px] font-bold">{s.title}</h3>
                <p className="mt-2 text-ink-soft leading-relaxed">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Plans */}
      <section className="max-w-[1200px] mx-auto px-5 md:px-8 py-16 grid md:grid-cols-[1fr_1fr] gap-10 items-start">
        <div>
          <h2 className="text-[32px] font-bold">One payment, no subscription</h2>
          <p className="mt-3 text-ink-soft max-w-md">
            Everything you need is free. Premium adds three more layouts for a one-time ₹999.
          </p>
        </div>
        <div className="panel divide-y divide-rule">
          <div className="p-5 flex justify-between gap-4">
            <div>
              <p className="font-bold text-[18px]">Free</p>
              <p className="text-pencil">Classic and Sidebar layouts, ATS check, PDF, email and share link</p>
            </div>
            <p className="font-display text-[24px] font-bold">₹0</p>
          </div>
          <div className="p-5 flex justify-between gap-4">
            <div>
              <p className="font-bold text-[18px]">Premium</p>
              <p className="text-pencil">Adds Modern, Minimal and Executive layouts</p>
            </div>
            <p className="font-display text-[24px] font-bold">₹999</p>
          </div>
        </div>
      </section>

      <footer className="border-t border-rule">
        <div className="max-w-[1200px] mx-auto px-5 md:px-8 py-8 text-sm text-pencil flex flex-wrap justify-between gap-3">
          <span>Resume Builder</span>
          <span>Built with React and Spring Boot</span>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
