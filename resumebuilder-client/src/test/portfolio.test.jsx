import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const http = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));
vi.mock("../util/axiosConfig", () => ({ default: http }));
vi.mock("../components/Navbar.jsx", () => ({ default: () => null }));

import Portfolio from "../pages/Portfolio.jsx";
import PublicPortfolio from "../pages/PublicPortfolio.jsx";
import PortfolioPage from "../components/PortfolioPage.jsx";
import { DESIGNS, isAddress, suggestAddress, toPublicView, typedInText } from "../util/portfolio";

const resume = {
  id: "r1", title: "Backend CV",
  profileInfo: { fullName: "Asha Räo", designation: "Developer", summary: "I build APIs.", profilePreviewUrl: "https://img.test/a.png" },
  contactInfo: { email: "asha@mail.com", phone: "+91 98765 43210", location: "Pune", github: "github.com/asha" },
  workExperience: [{ company: "Hidden Corp" }],
  skills: [{ name: "Java" }, { name: "" }],
  projects: [{ title: "Tracker", description: "- Live map\n- Fast", liveDemo: "javascript:alert(1)" }, { title: "", description: "" }],
};
const off = { resumeId: null, published: false, address: null, design: "paper", showEmail: false, showPhone: false, showPhoto: false };

let data;
beforeEach(() => {
  data = { "/api/resumes": [resume], "/api/portfolio": off };
  http.get.mockReset().mockImplementation((path) => (path in data ? Promise.resolve({ data: data[path] }) : Promise.reject({ response: { status: 404 } })));
  http.put.mockReset().mockImplementation((path, body) => Promise.resolve({ data: body }));
});
const show = () => render(<MemoryRouter><Portfolio /></MemoryRouter>);

describe("Portfolio rules", () => {
  it("makes and checks addresses", () => {
    expect(suggestAddress("  Asha Räo! ")).toBe("asha-rao");
    expect(suggestAddress("आशा")).toBe("");
    expect(suggestAddress("a".repeat(29) + " b")).toBe("a".repeat(29));
    expect(["asha-rao", "a1b"].every(isAddress)).toBe(true);
    expect(["ab", "-abc", "a--b", "Asha", "a".repeat(31)].some(isAddress)).toBe(false);
  });

  it("keeps private details out unless they are ticked", () => {
    const hidden = JSON.stringify(toPublicView(resume, off));
    for (const secret of ["asha@mail.com", "98765", "a.png", "Pune", "Hidden Corp", "Backend CV"]) expect(hidden).not.toContain(secret);
    expect(toPublicView(resume, { ...off, showEmail: true, showPhone: true, showPhoto: true })).toMatchObject({ email: "asha@mail.com", phone: "+91 98765 43210", photo: "https://img.test/a.png" });
  });

  it("notices hidden details typed into the text", () => {
    const typed = { ...resume, profileInfo: { ...resume.profileInfo, summary: "Write to Asha@mail.com or call 098765-43210" } };
    expect(typedInText(resume, off)).toEqual([]);
    expect(typedInText(typed, off)).toEqual(["email", "phone number"]);
    expect(typedInText(typed, { ...off, showEmail: true, showPhone: true })).toEqual([]);
  });
});

describe("Portfolio page", () => {
  it.each(DESIGNS.map((d) => d.id))("the %s design shows everything and no unsafe link", (design) => {
    const { container } = render(<PortfolioPage data={toPublicView(resume, { ...off, design, showEmail: true })} />);
    expect(screen.getByRole("heading", { level: 1, name: "Asha Räo" })).toBeInTheDocument();
    for (const text of ["Developer", "I build APIs.", "Tracker", "Live map", "Java"]) expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "GitHub" })).toHaveAttribute("href", "https://github.com/asha");
    expect(screen.getByRole("link", { name: "asha@mail.com" })).toHaveAttribute("href", "mailto:asha@mail.com");
    expect(container.querySelector('a[href^="javascript"]')).toBeNull();
  });

  it("an almost empty resume has no empty sections", () => {
    render(<PortfolioPage data={toPublicView({ profileInfo: { fullName: "Asha" } }, { ...off, design: "bold" })} />);
    expect(screen.queryAllByRole("heading", { level: 2 })).toHaveLength(0);
    expect(screen.queryAllByRole("list")).toHaveLength(0);
  });
});

describe("Portfolio settings", () => {
  it("publishes only when asked, with the private details off", async () => {
    show();
    expect(await screen.findByLabelText("Address")).toHaveValue("asha-rao");
    expect(screen.getByText("Nobody can see the page until you publish it.")).toBeInTheDocument();
    expect(http.put).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("radio", { name: "Bold" }));
    await userEvent.click(screen.getByRole("button", { name: "Publish page" }));
    expect(http.put).toHaveBeenCalledWith("/api/portfolio", { ...off, resumeId: "r1", address: "asha-rao", design: "bold", published: true });
    expect(await screen.findByLabelText("Your page is live")).toHaveValue(`${window.location.origin}/p/asha-rao`);
    expect(screen.getByRole("button", { name: "Everything is saved" })).toBeDisabled();
  });

  it("turning it off does not save other open changes", async () => {
    const live = { ...off, resumeId: "r1", address: "asha", published: true };
    data["/api/portfolio"] = live;
    show();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Email" }));
    expect(within(screen.getByLabelText("Preview of your page")).getByText("asha@mail.com")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Address"), "-2");
    expect(screen.getByText("The old link stops working when you save.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Turn the page off" }));
    expect(http.put).toHaveBeenCalledWith("/api/portfolio", { ...live, published: false });
  });

  it("needs a resume with a name", async () => {
    data["/api/resumes"] = [{ ...resume, profileInfo: {} }];
    show();
    expect(await screen.findByRole("button", { name: "Publish page" })).toBeDisabled();
    expect(screen.getByRole("link", { name: "Add your name" })).toHaveAttribute("href", "/resume/r1");
  });
});

describe("Public address", () => {
  const visit = () => render(<MemoryRouter initialEntries={["/p/asha"]}><Routes><Route path="/p/:address" element={<PublicPortfolio />} /></Routes></MemoryRouter>);

  it("shows the page, or says that it isn't available", async () => {
    const { unmount } = visit();
    expect(await screen.findByRole("heading", { name: "This page isn't available" })).toBeInTheDocument();
    unmount();
    data["/api/public/portfolios/asha"] = toPublicView(resume, off);
    visit();
    expect(await screen.findByRole("heading", { level: 1, name: "Asha Räo" })).toBeInTheDocument();
    expect(document.title).toBe("Asha Räo - Developer");
  });
});
