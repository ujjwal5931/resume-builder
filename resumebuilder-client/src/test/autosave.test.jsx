import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("../util/axiosConfig", () => ({ default: { get: vi.fn(), put: vi.fn(), post: vi.fn() } }));
vi.mock("../components/Navbar.jsx", () => ({ default: () => null }));

import axiosInstance from "../util/axiosConfig";
import EditResume from "../pages/EditResume.jsx";

const RESUME = { id: "r1", title: "First", updatedAt: "2026-12-25T10:00:00Z", template: { theme: "01" }, profileInfo: {}, contactInfo: {} };

let puts; // every save sent to the server: { title, finish(), fail() }

const flush = () => act(async () => { await Promise.resolve(); });
const wait = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const type = (title) => fireEvent.change(screen.getByLabelText("Resume name"), { target: { value: title } });
const statusText = () => screen.getAllByRole("status").map((el) => el.textContent).join(" ");
const leaveWarning = () => {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

const openEditor = async () => {
  render(
    <MemoryRouter initialEntries={["/resume/r1"]}>
      <Link to="/other">Leave</Link>
      <Link to="/resume/r1">Return</Link>
      <Routes>
        <Route path="/resume/:resumeId" element={<EditResume />} />
        <Route path="*" element={<p>Somewhere else</p>} />
      </Routes>
    </MemoryRouter>
  );
  await flush();
  await flush();
};

describe("autosave never loses an edit", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    puts = [];
    axiosInstance.get.mockImplementation((url) =>
      Promise.resolve({ data: url.includes("templates") ? { availableTemplates: ["01"] } : structuredClone(RESUME) }));
    axiosInstance.put.mockImplementation((url, data) =>
      new Promise((resolve, reject) => {
        puts.push({
          title: data.title,
          finish: () => act(async () => { resolve({ data: { updatedAt: "2026-12-25T10:05:00Z" } }); }),
          fail: () => act(async () => { reject(new Error("offline")); }),
        });
      }));
  });

  afterEach(async () => {
    cleanup();
    for (let i = 0; i < puts.length; i++) await puts[i].finish(); // no save may leak into the next test
    vi.useRealTimers();
  });

  it("saves once typing stops", async () => {
    await openEditor();
    type("A");
    type("AB");
    await wait(1300);
    expect(puts.map((p) => p.title)).toEqual(["AB"]);
    await puts[0].finish();
    expect(statusText()).toContain("Saved");
    expect(leaveWarning()).toBe(false);
  });

  it("also saves an edit made while another save is still running", async () => {
    await openEditor();
    type("A");
    await wait(1300);
    type("AB"); // the first save has not finished yet
    await puts[0].finish();
    expect(statusText()).not.toContain("Saved");
    expect(leaveWarning()).toBe(true);
    await wait(1300);
    expect(puts.map((p) => p.title)).toEqual(["A", "AB"]);
    await puts[1].finish();
    expect(statusText()).toContain("Saved");
  });

  it("sends one save at a time, so an older one can't arrive last", async () => {
    await openEditor();
    type("A");
    await wait(1300);
    type("AB");
    await wait(5000);
    expect(puts.map((p) => p.title)).toEqual(["A"]);
    await puts[0].finish();
    await wait(1300);
    expect(puts.map((p) => p.title)).toEqual(["A", "AB"]);
  });

  it("saves an edit when leaving the page straight after typing", async () => {
    await openEditor();
    type("A");
    fireEvent.click(screen.getByText("Leave"));
    await flush();
    expect(screen.getByText("Somewhere else")).toBeInTheDocument();
    expect(puts.map((p) => p.title)).toEqual(["A"]);
  });

  it("saves the newest edit when leaving during a save", async () => {
    await openEditor();
    type("A");
    await wait(1300);
    type("AB");
    fireEvent.click(screen.getByText("Leave"));
    await puts[0].finish();
    await flush();
    expect(puts.map((p) => p.title)).toEqual(["A", "AB"]);
  });

  it("reopening waits for the last save, so it never shows an old copy", async () => {
    await openEditor();
    type("A");
    fireEvent.click(screen.getByText("Leave"));
    axiosInstance.get.mockClear();
    fireEvent.click(screen.getByText("Return"));
    await flush();
    const resumeLoads = () => axiosInstance.get.mock.calls.filter(([url]) => url.includes("r1")).length;
    expect(resumeLoads()).toBe(0);
    await puts[0].finish();
    await flush();
    expect(resumeLoads()).toBe(1);
  });

  it("keeps the edit after a failed save and saves it on retry", async () => {
    await openEditor();
    type("A");
    await wait(1300);
    await puts[0].fail();
    expect(leaveWarning()).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await flush();
    expect(puts.map((p) => p.title)).toEqual(["A", "A"]);
    await puts[1].finish();
    expect(leaveWarning()).toBe(false);
  });

  it("does not save when nothing was changed", async () => {
    await openEditor();
    await wait(5000);
    fireEvent.click(screen.getByText("Leave"));
    await flush();
    expect(puts).toEqual([]);
  });
});
