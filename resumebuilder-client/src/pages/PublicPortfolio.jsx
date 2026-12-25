import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Logo from "../components/Logo.jsx";
import PortfolioPage from "../components/PortfolioPage.jsx";
import Spinner from "../components/Spinner.jsx";
import axiosInstance from "../util/axiosConfig";
import { API_PATHS } from "../util/apiPaths";

// A user's public page: /p/:address
const PublicPortfolio = () => {
  const { address } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let current = true;
    axiosInstance
      .get(API_PATHS.PUBLIC.PORTFOLIO(address), { timeout: 90000 }) // the free server may have to wake up first
      .then((res) => {
        if (!current) return;
        document.title = `${res.data.fullName || "Portfolio"}${res.data.headline ? ` - ${res.data.headline}` : ""}`;
        setData(res.data);
      })
      .catch((err) => current && setError(err.response?.status === 404 ? "missing" : "failed"));
    return () => {
      current = false;
      document.title = "Resume Builder";
    };
  }, [address]);

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-4 text-center">
        <Logo />
        <h1 className="mt-8 text-[28px] font-bold">{error === "missing" ? "This page isn't available" : "The page didn't load"}</h1>
        <p className="mt-2 text-ink-soft max-w-md">
          {error === "missing" ? "The owner may have turned it off, or the address was typed incorrectly." : "Check your connection and try again."}
        </p>
        {error === "missing"
          ? <Link to="/" className="btn btn-primary mt-6">Make your own page</Link>
          : <button className="btn btn-primary mt-6" onClick={() => window.location.reload()}>Try again</button>}
      </div>
    );
  }

  if (!data) return <div className="min-h-screen flex items-center justify-center"><Spinner label="Loading the page" /></div>;

  return (
    <main className="grid min-h-screen">
      <PortfolioPage
        data={data}
        footer={<p className="py-6 text-center text-[14px]"><span className="opacity-75">Made with</span> <Link to="/" className="font-semibold underline underline-offset-4">Resume Builder</Link></p>}
      />
    </main>
  );
};

export default PublicPortfolio;
