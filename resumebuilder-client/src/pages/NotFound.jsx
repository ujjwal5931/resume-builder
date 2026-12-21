import { Link } from "react-router-dom";
import Logo from "../components/Logo.jsx";

const NotFound = () => (
  <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center">
    <Logo />
    <p className="mt-10 font-display text-[120px] md:text-[160px] font-extrabold leading-none tracking-[-0.05em]">
      4<span className="accent font-normal text-pen">0</span>4
    </p>
    <h1 className="mt-2 text-[28px] font-bold">This page doesn't exist</h1>
    <p className="mt-2 text-ink-soft">Check the address, or go back to your resumes.</p>
    <Link to="/dashboard" className="btn btn-primary !rounded-full !px-6 mt-7">Go to my resumes</Link>
  </div>
);

export default NotFound;
