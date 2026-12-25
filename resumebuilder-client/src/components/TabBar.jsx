import { NavLink } from "react-router-dom";

/** Phones and tablets: the main pages at the bottom of the screen, within reach of a thumb. */
const TabBar = ({ pages }) => (
  <nav aria-label="Pages" className="tab-bar lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-paper/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
    <ul className="mx-auto grid max-w-[560px] grid-cols-5">
      {pages.map(({ to, label, short, icon: Icon }) => (
        <li key={to}>
          <NavLink to={to} aria-label={label} className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2 text-[12px] font-semibold ${isActive ? "text-ink" : "text-pencil"}`}>
            {({ isActive }) => (
              <>
                <span className={`inline-flex h-7 w-14 items-center justify-center rounded-full transition-colors ${isActive ? "bg-highlight" : ""}`}>
                  <Icon size={19} aria-hidden="true" />
                </span>
                {short}
              </>
            )}
          </NavLink>
        </li>
      ))}
    </ul>
  </nav>
);

export default TabBar;
