import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const get = vi.fn();
const post = vi.fn();
vi.mock("../util/axiosConfig", () => ({ default: { get: (...a) => get(...a), post: (...a) => post(...a) } }));

import JobMatchPanel from "../pages/editor/JobMatchPanel.jsx";

const JOB = "We need a Java developer who knows Spring Boot and Kafka very well.";
const RESULT = {
  match: {
    jobTitle: "Java Developer",
    score: 72,
    parts: [{ id: "skills", label: "Skills", score: 72, weight: 45, reason: "1 of 2 found" }],
    items: [
      { name: "Spring Boot", kind: "skill", required: true, status: "match", evidence: "Built a refund service in Spring Boot" },
      { name: "Kafka", kind: "skill", required: false, status: "not_found", evidence: "" },
    ],
    advice: [{ section: "projects", text: "<b>Move</b> the refund project up" }],
    resumeShortened: false,
  },
  allowance: { enabled: true, used: 2, limit: 3 },
};

const saveNow = vi.fn();
const show = async (job = JOB) => {
  render(<JobMatchPanel resumeId="r1" jobDescription={job} saveNow={saveNow} />);
  return screen.findByRole("button", { name: /Compare with AI/ });
};

beforeEach(() => {
  get.mockReset().mockResolvedValue({ data: { enabled: true, used: 1, limit: 3 } });
  post.mockReset().mockResolvedValue({ data: RESULT });
  saveNow.mockReset().mockResolvedValue(true);
});

describe("JobMatchPanel", () => {
  it("is hidden when the server has no AI, or can't say", async () => {
    get.mockResolvedValueOnce({ data: { enabled: false, used: 0, limit: 3 } });
    const { container, unmount } = render(<JobMatchPanel resumeId="r1" jobDescription={JOB} saveNow={saveNow} />);
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
    unmount();
    get.mockRejectedValueOnce(new Error("404"));
    const second = render(<JobMatchPanel resumeId="r1" jobDescription={JOB} saveNow={saveNow} />);
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    expect(second.container).toBeEmptyDOMElement();
  });

  it("sends nothing until the user agrees", async () => {
    const button = await show();
    expect(button).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox"));
    expect(button).toBeEnabled();
    expect(post).not.toHaveBeenCalled();
  });

  it("needs a job description of a sensible length", async () => {
    const button = await show("short");
    await userEvent.click(screen.getByRole("checkbox"));
    expect(button).toBeDisabled();
    expect(screen.getByText(/Paste the full job description/)).toBeInTheDocument();
  });

  it("refuses a job description that is too long", async () => {
    await show("x".repeat(6001));
    expect(screen.getByText(/Shorten it to 6,000 characters \(now 6,001\)/)).toBeInTheDocument();
  });

  it("saves the resume first, then shows the score, evidence and what is left", async () => {
    const button = await show();
    expect(screen.getByText("2 of 3 left today")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(button);

    expect(await screen.findByText("72/100")).toBeInTheDocument();
    expect(saveNow.mock.invocationCallOrder[0]).toBeLessThan(post.mock.invocationCallOrder[0]);
    expect(post).toHaveBeenCalledWith("/api/ai/job-match", { resumeId: "r1", jobDescription: JOB, consent: true }, { timeout: 60000 });
    expect(screen.getByText("“Built a refund service in Spring Boot”")).toBeInTheDocument();
    expect(screen.getByText("Not found in your resume (1)")).toBeInTheDocument();
    expect(screen.getByText(/<b>Move<\/b>/)).toBeInTheDocument(); // shown as plain text, never as HTML
    expect(screen.getByText("1 of 3 left today")).toBeInTheDocument();
  });

  it("does not ask the AI when the resume couldn't be saved", async () => {
    saveNow.mockResolvedValueOnce(false);
    const button = await show();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent("couldn't be saved");
    expect(post).not.toHaveBeenCalled();
  });

  it("shows the server's message when it fails, and lets the user try again", async () => {
    post.mockRejectedValueOnce({ response: { status: 429, data: { message: "You have used your 3 AI checks for today." } } });
    const button = await show();
    await userEvent.click(screen.getByRole("checkbox"));
    await userEvent.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent("used your 3 AI checks");
    expect(button).toBeEnabled();
  });
});
