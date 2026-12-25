import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock("../util/axiosConfig", () => ({ default: http }));
vi.mock("../components/Navbar.jsx", () => ({ default: () => null }));

import Applications from "../pages/Applications.jsx";
import { today } from "../util/applications";
import CoverLetters from "../pages/CoverLetters.jsx";
import InterviewPrep from "../pages/InterviewPrep.jsx";
import HistoryModal from "../pages/editor/HistoryModal.jsx";
import ImproveText from "../pages/editor/ImproveText.jsx";
import { analyzeResume, extraTips } from "../util/ats";

const ALLOWANCE = { enabled: true, used: 1, limit: 3 };
const JOB = "We need a Java developer who knows Spring Boot and Kafka very well.";
let data;

beforeEach(() => {
  data = { "/api/ai/allowance": ALLOWANCE, "/api/resumes": [{ id: "r1", title: "Backend CV" }] };
  http.get.mockReset().mockImplementation((path) => (path in data ? Promise.resolve({ data: data[path] }) : Promise.reject(new Error(path))));
  for (const method of ["post", "put", "delete"]) http[method].mockReset();
});

const show = (page) => render(<MemoryRouter>{page}</MemoryRouter>);

describe("ImproveText", () => {
  const TEXT = "worked on the refund service";
  const suggestion = { text: "- Built the refund service with Kafka", warnings: ["\"Kafka\" is not in your text."] };
  const saveNow = vi.fn();
  const onUse = vi.fn();
  const view = (text = TEXT, agreed = true) => (
    <ImproveText ai={{ left: 2, limit: 3, agreed, setAgreed: vi.fn(), setAllowance: vi.fn() }} resumeId="r1" section="projects" text={text} saveNow={saveNow} onUse={onUse} />
  );
  const open = async (element) => {
    const page = render(element);
    await userEvent.click(screen.getByRole("button", { name: "Improve with AI" }));
    return page;
  };

  beforeEach(() => {
    saveNow.mockReset().mockResolvedValue(true);
    onUse.mockReset();
    http.post.mockImplementation((path) => Promise.resolve({ data: path.startsWith("/api/ai") ? { suggestions: [suggestion], allowance: ALLOWANCE } : [] }));
  });

  it("asks for consent and enough text first", async () => {
    const page = await open(view(TEXT, false));
    expect(screen.getByRole("button", { name: "Suggest wording" })).toBeDisabled();
    page.rerender(view("short"));
    expect(screen.getByRole("button", { name: "Suggest wording" })).toBeDisabled();
    expect(http.post).not.toHaveBeenCalled();
  });

  it("keeps a copy before replacing the text, and can undo it", async () => {
    const page = await open(view());
    await userEvent.click(screen.getByRole("button", { name: "Suggest wording" }));
    expect(await screen.findByText(/is not in your text/)).toBeInTheDocument();
    expect(onUse).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Use this" }));
    await waitFor(() => expect(onUse).toHaveBeenCalledWith(suggestion.text));
    expect(saveNow).toHaveBeenCalled();
    expect(http.post).toHaveBeenLastCalledWith("/api/resumes/r1/versions", { beforeAi: true });
    page.rerender(view(suggestion.text));
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onUse).toHaveBeenLastCalledWith(TEXT);
  });

  it("never replaces text that changed, or that couldn't be saved", async () => {
    const page = await open(view());
    await userEvent.click(screen.getByRole("button", { name: "Suggest wording" }));
    saveNow.mockResolvedValueOnce(false);
    await userEvent.click(await screen.findByRole("button", { name: "Use this" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("nothing was replaced");
    page.rerender(view("something else entirely"));
    await userEvent.click(screen.getByRole("button", { name: "Use this" }));
    expect(await screen.findByText(/You changed the text/)).toBeInTheDocument();
    expect(onUse).not.toHaveBeenCalled();
  });
});

describe("HistoryModal", () => {
  it("saves first, then restores the chosen copy", async () => {
    data["/api/resumes/r1/versions"] = [{ id: "v1", reason: "Before you edited", createdAt: new Date().toISOString() }];
    http.post.mockResolvedValue({ data: { id: "r1", title: "Old" } });
    const saveNow = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
    const onRestored = vi.fn();
    render(<HistoryModal isOpen onClose={vi.fn()} resumeId="r1" saveNow={saveNow} onRestored={onRestored} />);
    const button = await screen.findByRole("button", { name: /Restore the copy/ });
    await userEvent.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent("couldn't be saved");
    expect(http.post).not.toHaveBeenCalled();
    await userEvent.click(button);
    await waitFor(() => expect(onRestored).toHaveBeenCalledWith({ id: "r1", title: "Old" }));
    expect(http.post).toHaveBeenCalledWith("/api/resumes/r1/versions/v1/restore", {});
  });
});

describe("Applications", () => {
  const app = { id: "a1", company: "Finly", title: "Java Developer", status: "applied", followUpOn: "2020-01-01", resumeId: "r1", history: [] };

  it("shows what is due and moves a job to another status", async () => {
    data["/api/applications"] = [app];
    http.put.mockImplementation((path, form) => Promise.resolve({ data: { ...app, ...form } }));
    show(<Applications />);
    expect(await screen.findByText("1 follow-up is due.")).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Status of Java Developer at Finly"), "offer");
    expect(await within(screen.getByRole("region", { name: "Offer" })).findByText("Java Developer")).toBeInTheDocument();
    const [path, form] = http.put.mock.calls[0];
    expect(path).toBe("/api/applications/a1");
    expect(form).toMatchObject({ company: "Finly", status: "offer", resumeId: "r1", notes: "" });
    expect(form).not.toHaveProperty("history");
  });

  it("puts the job back when the change can't be saved", async () => {
    data["/api/applications"] = [app];
    http.put.mockRejectedValue(new Error("down"));
    show(<Applications />);
    await userEvent.selectOptions(await screen.findByLabelText("Status of Java Developer at Finly"), "closed");
    await waitFor(() => expect(screen.getByLabelText("Status of Java Developer at Finly")).toHaveValue("applied"));
  });

  it("shows the server's reason when a job can't be added", async () => {
    data["/api/applications"] = [];
    http.post.mockRejectedValue({ response: { data: { errors: { company: "Company is required" } } } });
    show(<Applications />);
    await userEvent.click(await screen.findByRole("button", { name: "Add a job" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Company is required");
  });

  it("uses the local date", () => {
    expect(today(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
});

describe("CoverLetters", () => {
  it("opens the AI draft with the things to check", async () => {
    data["/api/cover-letters"] = [];
    const letter = { id: "l1", title: "Java Developer", body: "Dear Hiring Team,", updatedAt: new Date().toISOString() };
    http.post.mockResolvedValue({ data: { draft: { letter, warnings: ["The number 40 is new."] }, allowance: ALLOWANCE } });
    show(<CoverLetters />);
    await userEvent.click(await screen.findByRole("button", { name: "Write with AI" }));
    await userEvent.type(await screen.findByLabelText("Job description"), JOB);
    const button = screen.getByRole("button", { name: "Write a draft" });
    expect(button).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(button);
    expect(await screen.findByText("The number 40 is new.")).toBeInTheDocument();
    expect(screen.getByLabelText("Letter")).toHaveValue("Dear Hiring Team,");
    expect(http.post).toHaveBeenCalledWith("/api/ai/cover-letter", { resumeId: "r1", jobDescription: JOB, consent: true }, expect.anything());
  });

  it("works without the AI, and saves the open letter when another one is opened", async () => {
    data["/api/ai/allowance"] = { enabled: false, used: 0, limit: 3 };
    data["/api/cover-letters"] = [{ id: "l1", title: "One", body: "a" }, { id: "l2", title: "Two", body: "b" }];
    http.put.mockImplementation((path, letter) => Promise.resolve({ data: { ...letter, updatedAt: "2026-01-01T00:00:00Z" } }));
    show(<CoverLetters />);
    await userEvent.type(await screen.findByLabelText("Letter"), " more");
    expect(screen.queryByRole("button", { name: "Write with AI" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Two/ }));
    expect(screen.getByLabelText("Letter")).toHaveValue("b");
    expect(http.put).toHaveBeenCalledWith("/api/cover-letters/l1", expect.objectContaining({ body: "a more" }));
    await userEvent.click(screen.getByRole("button", { name: /One/ }));
    expect(screen.getByLabelText("Letter")).toHaveValue("a more");
  });
});

describe("InterviewPrep", () => {
  it("sends one answer after consent and shows its feedback", async () => {
    const question = { kind: "technical", question: "What is a bean?", tip: "Say who creates it", answer: "", feedback: null };
    data["/api/ai/interviews"] = [{ id: "s1", jobTitle: "Java Developer", questions: [question], createdAt: new Date().toISOString() }];
    const answer = "A bean is an object that Spring creates";
    http.post.mockResolvedValue({
      data: {
        session: { id: "s1", jobTitle: "Java Developer", questions: [{ ...question, answer, feedback: { good: ["Clear"], improve: ["Add an example"] } }] },
        allowance: ALLOWANCE,
      },
    });
    show(<InterviewPrep />);
    await userEvent.type(await screen.findByLabelText("Your answer to question 1"), answer);
    const button = screen.getByRole("button", { name: "Get feedback" });
    expect(button).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(button);
    expect(await screen.findByText("Add an example")).toBeInTheDocument();
    expect(http.post).toHaveBeenCalledWith("/api/ai/interviews/s1/answers/0", { answer, consent: true }, expect.anything());
  });
});

describe("extra tips", () => {
  const resume = {
    workExperience: [
      { role: "Intern", startDate: "2025-06", endDate: "2025-01", description: "- Built A\n- Built B\n- Built C" },
      { role: "Tester", description: "word ".repeat(40) },
    ],
  };

  it("finds wrong dates, repeated verbs and long points", () => {
    const tips = extraTips(resume).join(" ");
    expect(tips).toContain("Intern ends before it starts");
    expect(tips).toContain("Tester has no start date");
    expect(tips).toContain('3 points start with "built"');
    expect(tips).toContain("1 point has more than 35 words");
    expect(extraTips({})).toEqual([]);
  });

  it("leaves the score alone", () => {
    const fixed = structuredClone(resume);
    fixed.workExperience[0].endDate = "2025-12";
    expect(analyzeResume(fixed).score).toBe(analyzeResume(resume).score);
  });
});
