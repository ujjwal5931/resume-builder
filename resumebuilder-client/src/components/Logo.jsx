import { Link } from "react-router-dom";

// An ink tile holding a sheet with a folded corner, one highlighted line and a red pen tick
export const LogoMark = ({ size = 28 }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    <rect width="32" height="32" rx="8" fill="#14213D" />
    <path d="M9 6.5h10l4.5 4.5v14.5a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1v-18a1 1 0 0 1 1-1Z" fill="#FBF9F4" />
    <path d="M19 6.5V11h4.5" fill="#D9D2C3" />
    <rect x="11" y="13" width="9" height="1.6" rx="0.8" fill="#14213D" opacity="0.35" />
    <rect x="10.4" y="16.4" width="10.2" height="3.4" rx="0.6" fill="#FFE45C" />
    <rect x="11" y="21.8" width="6" height="1.6" rx="0.8" fill="#14213D" opacity="0.35" />
    <path d="M19.5 23.2l1.8 1.8 3.7-4.4" fill="none" stroke="#D4482A" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const Logo = ({ to = "/" }) => (
  <Link to={to} className="group inline-flex items-center gap-2.5 text-ink whitespace-nowrap" aria-label="Resume Builder home">
    <span className="transition-transform duration-300 group-hover:-rotate-6">
      <LogoMark />
    </span>
    <span className="font-display text-[19px] font-bold tracking-tight">
      Resume <span className="accent font-normal text-[1.12em]">Builder</span>
    </span>
  </Link>
);

export default Logo;
