import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster, toast } from "react-hot-toast";

vi.mock("../util/axiosConfig", () => ({
  default: { get: vi.fn(), put: vi.fn(), post: vi.fn() },
  refreshSession: vi.fn(),
  setSessionExpiredHandler: vi.fn(),
}));
vi.mock("../util/wakeServer", () => ({ wakeServer: () => Promise.resolve() }));

import axiosInstance, { refreshSession } from "../util/axiosConfig";
import { AppContextProvider, useAppContext } from "../context/AppContext.jsx";
import { useAutosave } from "../util/useAutosave";

const MINUTE = 60 * 1000;
const KEY = "rb-last-activity";
const wait = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const move = () => act(async () => { fireEvent.pointerMove(window); });
const logouts = () => axiosInstance.post.mock.calls.filter(([url]) => url.includes("logout")).length;

const Editor = () => {
  const { resume, load, change } = useAutosave("r1");
  return (
    <>
      <button onClick={() => load({ id: "r1", title: "Old" })}>load</button>
      <button onClick={() => change((r) => ({ ...r, title: "New" }))}>edit</button>
      <p>{resume?.title}</p>
    </>
  );
};
const Page = () => {
  const { user, loading } = useAppContext();
  if (loading) return <p>loading</p>;
  return user ? <><p>Hello {user.name}</p><Editor /></> : <p>Logged out</p>;
};

const open = async (session) => {
  refreshSession.mockResolvedValue({ name: "Test", token: "t", ...session });
  render(<AppContextProvider><Page /><Toaster /></AppContextProvider>);
  await wait(10);
};

describe("logging out after no activity", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    vi.clearAllMocks();
    axiosInstance.post.mockResolvedValue({});
    axiosInstance.put.mockResolvedValue({ data: { updatedAt: "2026-12-25T10:00:00Z" } });
  });
  afterEach(() => {
    act(() => toast.remove());
    cleanup();
    vi.useRealTimers();
  });

  it("warns after 29 minutes and logs out after 30", async () => {
    await open({ idleTimeoutMinutes: 30 });
    await wait(28 * MINUTE);
    expect(screen.queryByText(/logged out in a minute/)).toBeNull();
    await wait(1.5 * MINUTE);
    expect(screen.getByText(/logged out in a minute/)).toBeInTheDocument();
    expect(screen.getByText("Hello Test")).toBeInTheDocument();
    await wait(MINUTE);
    expect(screen.getByText("Logged out")).toBeInTheDocument();
    expect(screen.getByText(/because there was no activity/)).toBeInTheDocument();
    expect(logouts()).toBe(1);
  });

  it("stays logged in and renews the login while someone is active", async () => {
    await open({ idleTimeoutMinutes: 30 });
    for (let i = 0; i < 12; i++) {
      await wait(10 * MINUTE);
      await move();
    }
    expect(screen.getByText("Hello Test")).toBeInTheDocument();
    expect(refreshSession).toHaveBeenCalledTimes(1 + 12);
  });

  it("moving the mouse during the warning keeps the login", async () => {
    await open({ idleTimeoutMinutes: 30 });
    await wait(29.5 * MINUTE);
    await move();
    await wait(5 * MINUTE);
    expect(screen.getByText("Hello Test")).toBeInTheDocument();
    expect(screen.queryByText(/logged out in a minute/)).toBeNull();
  });

  it("activity in another tab counts", async () => {
    await open({ idleTimeoutMinutes: 30 });
    await wait(20 * MINUTE);
    localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), minutes: 30 }));
    await wait(20 * MINUTE);
    expect(screen.getByText("Hello Test")).toBeInTheDocument();
  });

  it("never logs out someone who ticked Keep me logged in", async () => {
    await open({});
    await wait(24 * 60 * MINUTE);
    expect(screen.getByText("Hello Test")).toBeInTheDocument();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("waking a laptop after the limit logs out, even when the mouse moves first", async () => {
    await open({ idleTimeoutMinutes: 30 });
    vi.setSystemTime(Date.now() + 60 * MINUTE); // timers stood still
    await move();
    await wait(10);
    expect(screen.getByText("Logged out")).toBeInTheDocument();
  });

  it("opening the site again after the limit asks for the password", async () => {
    localStorage.setItem(KEY, JSON.stringify({ at: Date.now() - 31 * MINUTE, minutes: 30 }));
    await open({ idleTimeoutMinutes: 30 });
    expect(screen.getByText("Logged out")).toBeInTheDocument();
    expect(refreshSession).not.toHaveBeenCalled();
    expect(logouts()).toBe(1);
  });

  it("saves an unsaved edit before logging out", async () => {
    await open({ idleTimeoutMinutes: 30 });
    fireEvent.click(screen.getByText("load"));
    axiosInstance.put.mockRejectedValueOnce(new Error("offline"));
    fireEvent.click(screen.getByText("edit"));
    await wait(5000); // the autosave failed, so the edit is still unsaved
    await wait(31 * MINUTE);
    expect(axiosInstance.put).toHaveBeenCalledTimes(2);
    expect(axiosInstance.put.mock.calls[1][1].title).toBe("New");
    expect(axiosInstance.put.mock.invocationCallOrder[1]).toBeLessThan(axiosInstance.post.mock.invocationCallOrder[0]);
    expect(screen.getByText("Logged out")).toBeInTheDocument();
  });
});
