import Logo from "../components/Logo.jsx";

// Auth pages: one sheet of paper in the middle of the desk
const AuthLayout = ({ title, subtitle, children, footer }) => (
  <div className="min-h-screen flex flex-col items-center px-4 py-10">
    <Logo />
    <main className="sheet w-full max-w-[440px] mt-8 p-7 md:p-9">
      <h1 className="text-[28px] font-bold leading-tight">{title}</h1>
      {subtitle && <p className="mt-2 text-ink-soft">{subtitle}</p>}
      <div className="mt-7">{children}</div>
    </main>
    {footer && <div className="mt-6 text-[15px] text-ink-soft text-center">{footer}</div>}
  </div>
);

export default AuthLayout;
