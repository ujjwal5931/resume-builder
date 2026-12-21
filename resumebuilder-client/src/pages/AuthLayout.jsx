import { Check } from "lucide-react";
import Logo from "../components/Logo.jsx";
import RenderResume, { DEFAULT_COLORS } from "../components/ResumeTemplates/RenderResume.jsx";
import { SAMPLE_RESUME } from "../util/sampleResume";

const POINTS = ["Live A4 preview as you type", "ATS score with a list of fixes", "PDF, email or a share link"];

// Auth pages: the form on paper, with an ink panel showing a sample page on wide screens
const AuthLayout = ({ title, subtitle, children, footer }) => (
  <div className="min-h-screen lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
    <div className="flex flex-col px-5 py-8 md:px-10">
      <Logo />
      <div className="flex-1 flex items-center justify-center py-10">
        <main className="w-full max-w-[420px] reveal is-in">
          <h1 className="text-[34px] md:text-[40px] font-extrabold leading-[1.05] tracking-[-0.02em]">{title}</h1>
          {subtitle && <p className="mt-3 text-[17px] text-ink-soft">{subtitle}</p>}
          <div className="sheet !rounded-2xl mt-8 p-6 md:p-8">{children}</div>
          {footer && <div className="mt-6 text-[15px] text-ink-soft text-center">{footer}</div>}
        </main>
      </div>
    </div>

    <aside aria-hidden="true" className="hidden lg:flex relative overflow-hidden bg-ink text-white flex-col justify-between p-12">
      <div className="pointer-events-none absolute -right-24 -top-24 size-[420px] rounded-full bg-highlight/15 blur-3xl" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.07] [background-image:radial-gradient(#fff_1px,transparent_1px)] [background-size:22px_22px]" />

      <div className="relative">
        <p className="eyebrow !text-white/60">Resume Builder</p>
        <p className="mt-4 font-display text-[40px] leading-[1.05] font-extrabold max-w-md">
          One good page, <span className="accent font-normal text-highlight text-[1.1em]">checked</span> before you send it.
        </p>
        <ul className="mt-7 space-y-2.5 text-white/75">
          {POINTS.map((p) => (
            <li key={p} className="flex items-center gap-2.5">
              <Check size={17} className="text-highlight" /> {p}
            </li>
          ))}
        </ul>
      </div>

      <div className="relative mt-10 flex justify-center">
        <div className="sheet overflow-hidden w-[380px] max-h-[360px] rotate-[-3deg] translate-y-16 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.7)]" style={{ animation: "float 7s ease-in-out infinite" }}>
          <RenderResume templateId="01" resumeData={SAMPLE_RESUME} colorPalette={DEFAULT_COLORS} containerWidth={380} />
        </div>
      </div>
    </aside>
  </div>
);

export default AuthLayout;
