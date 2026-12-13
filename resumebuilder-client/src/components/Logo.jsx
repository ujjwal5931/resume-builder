import { Link } from "react-router-dom";

// A sheet of paper with one highlighted line
export const LogoMark = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    <rect x="6" y="3" width="20" height="26" rx="1.5" fill="#14213D" />
    <rect x="10" y="9" width="12" height="2" fill="#fff" opacity="0.5" />
    <rect x="10" y="14" width="12" height="4" fill="#FFE45C" />
    <rect x="10" y="21" width="8" height="2" fill="#fff" opacity="0.5" />
  </svg>
);

const Logo = ({ to = "/" }) => (
  <Link to={to} className="inline-flex items-center gap-2 text-ink whitespace-nowrap" aria-label="Resume Builder home">
    <LogoMark />
    <span className="font-display text-[19px] font-bold tracking-tight">Resume Builder</span>
  </Link>
);

export default Logo;
