import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }));
vi.mock("../util/axiosConfig", () => ({ default: http }));
vi.mock("../components/Navbar.jsx", () => ({ default: () => null }));
vi.mock("../context/AppContext", () => ({ useAppContext: () => ({ user: { name: "Asha Rao" } }) }));

import Dashboard from "../pages/Dashboard.jsx";
import Input from "../components/Input.jsx";
import MoreMenu from "../components/MoreMenu.jsx";
import { isDue, today } from "../util/applications";
import { isFilled } from "../util/sections";

let data;
const allowance = { enabled: true, used: 1, limit: 3 };
const pdf = () => new File(["%PDF-1.7"], "My CV.pdf", { type: "application/pdf" });

beforeEach(() => {
  data = { "/api/resumes": [], "/api/applications": [], "/api/ai/allowance": allowance };
  http.get.mockReset().mockImplementation((path) => (path in data ? Promise.resolve({ data: data[path] }) : Promise.reject(new Error(path))));
  http.post.mockReset();
});

const show = () => render(<MemoryRouter><Dashboard /></MemoryRouter>);
const openImport = async () => {
  show();
  await userEvent.click((await screen.findAllByRole("button", { name: "Import a file" }))[0]);
};

describe("Import a resume", () => {
  it("needs a file and consent, then says what to check", async () => {
    http.post.mockResolvedValue({ data: { resumeId: "r9", notes: ["Compare each section with your file."], allowance: { ...allowance, used: 2 } } });
    await openImport();
    const button = screen.getByRole("button", { name: "Import resume" });
    await userEvent.upload(screen.getByLabelText("Resume file"), pdf());
    expect(button).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(button);
    expect(await screen.findByText("Compare each section with your file.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open and check it/ })).toHaveAttribute("href", "/resume/r9");
    const [path, form] = http.post.mock.calls[0];
    expect(path).toBe("/api/ai/import");
    expect(form.get("file").name).toBe("My CV.pdf");
  });

  it("refuses other files and shows why an import failed", async () => {
    http.post.mockRejectedValue({ response: { data: { message: "That PDF has a password." } } });
    await openImport();
    const field = screen.getByLabelText("Resume file");
    await userEvent.setup({ applyAccept: false }).upload(field, new File(["x"], "photo.png"));
    expect(screen.getByRole("alert")).toHaveTextContent("Choose a PDF");
    expect(screen.getByRole("button", { name: "Import resume" })).toBeDisabled();
    await userEvent.upload(field, pdf());
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(screen.getByRole("button", { name: "Import resume" }));
    expect(await screen.findByText("That PDF has a password.")).toBeInTheDocument();
  });

  it("is not offered when the server has no AI", async () => {
    data["/api/ai/allowance"] = { enabled: false, used: 0, limit: 3 };
    show();
    expect(await screen.findByRole("heading", { name: /Start your first resume/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Import a file" })).toBeNull();
  });
});

describe("Dashboard", () => {
  it("reminds of follow-ups that are due", async () => {
    data["/api/applications"] = [
      { status: "applied", followUpOn: "2020-01-01" },
      { status: "closed", followUpOn: "2020-01-01" },
      { status: "applied", followUpOn: "2999-01-01" },
    ];
    show();
    expect(await screen.findByRole("link", { name: "1 job is waiting for your follow-up" })).toHaveAttribute("href", "/applications");
  });

  it("works when the applications can't be loaded", async () => {
    delete data["/api/applications"];
    show();
    expect(await screen.findByRole("link", { name: "Track your jobs" })).toBeInTheDocument();
  });
});

describe("small helpers", () => {
  it("a month field says it when a date has only a year", () => {
    const { rerender } = render(<Input label="Started" type="month" value="2021" onChange={() => {}} />);
    expect(screen.getByText(/Your resume says 2021/)).toBeInTheDocument();
    rerender(<Input label="Started" type="month" value="2021-06" onChange={() => {}} />);
    expect(screen.queryByText(/Your resume says/)).toBeNull();
  });

  it("knows which jobs are due and which sections are filled in", () => {
    expect(isDue({ status: "applied", followUpOn: today() })).toBe(true);
    expect(isDue({ status: "applied", followUpOn: "" })).toBe(false);
    const resume = { workExperience: [{ role: " " }], skills: [{ name: "Java", progress: 0 }], interests: [""] };
    expect(["profile", "contact", "work", "skills", "extras"].map((s) => isFilled(s, resume))).toEqual([false, false, false, true, false]);
  });

  it("menu: opens, runs the action and closes", async () => {
    const onClick = vi.fn();
    render(<MoreMenu label="More actions" items={[{ label: "Older copies", icon: () => null, onClick }]} />);
    await userEvent.click(screen.getByRole("button", { name: "More actions" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Older copies" }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();
  });
});
