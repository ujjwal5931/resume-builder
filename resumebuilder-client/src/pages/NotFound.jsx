import { Link } from "react-router-dom";
import Logo from "../components/Logo.jsx";

const NotFound = () => (
  <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center">
    <Logo />
    <h1 className="mt-8 text-[28px] font-bold">This page doesn't exist</h1>
    <p className="mt-2 text-ink-soft">Check the address, or go back to your resumes.</p>
    <Link to="/dashboard" className="btn btn-primary mt-6">Go to my resumes</Link>
  </div>
);

export default NotFound;
