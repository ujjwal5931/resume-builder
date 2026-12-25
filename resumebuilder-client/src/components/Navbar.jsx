import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { Briefcase, ChevronDown, Crown, FileText, Globe, LogOut, Mail, MessagesSquare, Settings } from "lucide-react";
import { useAppContext } from "../context/AppContext";
import { getInitials } from "../util/helper";
import Logo from "./Logo.jsx";
import TabBar from "./TabBar.jsx";

export const Avatar = ({ user, size = 36 }) => {
  if (user?.profileImageUrl) {
    return <img src={user.profileImageUrl} alt="" className="rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <div
      className="rounded-full bg-ink text-white flex items-center justify-center font-semibold"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      aria-hidden="true"
    >
      {getInitials(user?.name)}
    </div>
  );
};

const PAGES = [
  { to: "/dashboard", label: "Resumes", short: "Resumes", icon: FileText },
  { to: "/applications", label: "Applications", short: "Jobs", icon: Briefcase },
  { to: "/cover-letters", label: "Cover letters", short: "Letters", icon: Mail },
  { to: "/interview", label: "Interview", short: "Interview", icon: MessagesSquare },
  { to: "/portfolio", label: "Portfolio", short: "Portfolio", icon: Globe },
];

const navClass = ({ isActive }) =>
  `px-3 py-1.5 whitespace-nowrap rounded-full text-[15px] font-semibold transition-colors ${isActive ? "bg-ink text-white" : "text-pencil hover:text-ink hover:bg-desk"}`;

const Navbar = ({ wide = false }) => {
  const { user, logout } = useAppContext();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const close = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate("/");
  };

  const isPremium = user?.subscriptionPlan === "premium";

  return (
    <>
    <header className="bg-paper/80 backdrop-blur-md supports-[backdrop-filter]:bg-paper/70 border-b border-rule sticky top-0 z-30">
      <div className={`${wide ? "max-w-[1500px]" : "max-w-[1320px]"} mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4`}>
        <div className="flex items-center gap-6">
          <Logo to={user ? "/dashboard" : "/"} />
          {user && (
            <nav className="hidden lg:flex items-center gap-1" aria-label="Main">
              {PAGES.map((p) => <NavLink key={p.to} to={p.to} className={navClass}>{p.label}</NavLink>)}
              <NavLink to="/pricing" className={navClass}>{isPremium ? "Billing" : "Pricing"}</NavLink>
            </nav>
          )}
        </div>

        {user ? (
          <div className="flex items-center gap-3">
            {isPremium ? (
              <Link to="/pricing" className="tag !bg-highlight-soft" title="Plan and billing">
                <Crown size={14} /> Premium
              </Link>
            ) : (
              <Link to="/pricing" className="btn btn-highlight btn-sm max-[359px]:hidden">
                <Crown size={15} /> Upgrade
              </Link>
            )}

            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenuOpen(!menuOpen)}
                className="flex items-center gap-2 rounded-full md:rounded-lg md:pl-1 md:pr-2 py-1 hover:bg-desk cursor-pointer"
                aria-label={`Menu for ${user.name}`}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
              >
                <Avatar user={user} />
                <span className="hidden md:block lg:hidden xl:block text-[15px] font-semibold max-w-[140px] truncate">{user.name}</span>
                <ChevronDown size={16} className="hidden md:block text-pencil" />
              </button>

              {menuOpen && (
                <div role="menu" className="absolute right-0 mt-2 w-64 panel shadow-lg py-1.5 z-40">
                  <div className="px-4 py-2.5 border-b border-rule">
                    <p className="font-semibold truncate">{user.name}</p>
                    <p className="text-sm text-pencil truncate">{user.email}</p>
                  </div>
                  {PAGES.map(({ to, label, icon: Icon }) => (
                    <Link key={to} role="menuitem" to={to} onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-desk lg:hidden">
                      <Icon size={17} /> {label}
                    </Link>
                  ))}
                  <Link role="menuitem" to="/profile" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-desk">
                    <Settings size={17} /> Account settings
                  </Link>
                  <Link role="menuitem" to="/pricing" onClick={() => setMenuOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 hover:bg-desk lg:hidden">
                    <Crown size={17} /> {isPremium ? "Plan and billing" : "Pricing"}
                  </Link>
                  <button role="menuitem" onClick={handleLogout} className="w-full flex items-center gap-2.5 px-4 py-2.5 text-danger hover:bg-desk cursor-pointer">
                    <LogOut size={17} /> Log out
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Link to="/login" className="btn btn-ghost !rounded-full max-sm:btn-sm">Log in</Link>
            <Link to="/register" className="btn btn-primary !rounded-full max-sm:hidden">Create account</Link>
          </div>
        )}
      </div>
    </header>
    {/* not in the editor, which needs the whole screen, or on the public landing page */}
    {user && !wide && pathname !== "/" && <TabBar pages={PAGES} />}
    </>
  );
};

export default Navbar;
