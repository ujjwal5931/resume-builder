import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Download } from "lucide-react";
import toast from "react-hot-toast";
import Logo from "../components/Logo.jsx";
import Spinner from "../components/Spinner.jsx";
import RenderResume from "../components/ResumeTemplates/RenderResume.jsx";
import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";
import { generatePdfBlob, getErrorMessage } from "../util/helper";

// Read-only page for a shared resume: /r/:shareId
const PublicResume = () => {
  const { shareId } = useParams();
  const [resume, setResume] = useState(null);
  const [error, setError] = useState(null);
  const [width, setWidth] = useState(800);
  const [downloading, setDownloading] = useState(false);
  const fullRef = useRef(null);
  const loaded = useRef(false);

  useEffect(() => {
    if (loaded.current) return; // count one view, even in React StrictMode
    loaded.current = true;
    axiosInstance
      .get(API_PATHS.PUBLIC.RESUME(shareId))
      .then((res) => setResume(res.data))
      .catch((err) => setError(getErrorMessage(err, "This resume link is not available")));
  }, [shareId]);

  useEffect(() => {
    const update = () => setWidth(Math.min(800, window.innerWidth - 32));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useEffect(() => {
    if (resume?.profileInfo?.fullName) document.title = `${resume.profileInfo.fullName} - Resume`;
  }, [resume]);

  const download = async () => {
    setDownloading(true);
    try {
      const blob = await generatePdfBlob(fullRef.current);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(resume.profileInfo?.fullName || "resume").replace(/[^A-Za-z0-9 ._-]/g, "")}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Couldn't create the PDF. Try again.");
    } finally {
      setDownloading(false);
    }
  };

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center">
        <Logo />
        <h1 className="mt-8 text-[28px] font-bold">This resume isn't available</h1>
        <p className="mt-2 text-ink-soft max-w-md">The owner may have turned off the link, or it was typed incorrectly.</p>
        <Link to="/" className="btn btn-primary mt-6">Make your own resume</Link>
      </div>
    );
  }

  if (!resume) {
    return <div className="min-h-screen flex items-center justify-center"><Spinner label="Loading resume" /></div>;
  }

  return (
    <div className="min-h-screen">
      <header className="bg-paper border-b border-rule">
        <div className="max-w-[860px] mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <Logo />
          <button className="btn btn-primary btn-sm" onClick={download} disabled={downloading}>
            {downloading ? <Spinner size={16} label="Preparing PDF" /> : <Download size={16} />} Download PDF
          </button>
        </div>
      </header>
      <main className="py-8 px-4 flex justify-center">
        <div className="sheet">
          <RenderResume templateId={resume.template?.theme} resumeData={resume} colorPalette={resume.template?.colorPalette} containerWidth={width} />
        </div>
      </main>
      <footer className="pb-10 text-center text-[14px] text-pencil">
        Made with <Link to="/" className="link">Resume Builder</Link>
      </footer>
      <div style={{ position: "fixed", left: -10000, top: 0 }} aria-hidden="true">
        <RenderResume ref={fullRef} templateId={resume.template?.theme} resumeData={resume} colorPalette={resume.template?.colorPalette} />
      </div>
    </div>
  );
};

export default PublicResume;
