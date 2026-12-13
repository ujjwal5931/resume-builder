import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";

// ---- mocks ----
const post = vi.fn();
vi.mock("../util/axiosConfig", () => ({
  default: { post: (...a) => post(...a), get: vi.fn(), put: vi.fn() },
  refreshSession: () => Promise.reject(new Error("no session")),
  setSessionExpiredHandler: () => {},
}));

vi.mock("../util/wakeServer", () => ({ wakeServer: () => Promise.resolve(true) }));

import PasswordField from "../components/PasswordField.jsx";
import Login from "../pages/Login.jsx";
import Register from "../pages/Register.jsx";
import ProtectedRoute from "../components/ProtectedRoute.jsx";
import RenderResume from "../components/ResumeTemplates/RenderResume.jsx";
import { TEMPLATES } from "../components/ResumeTemplates/Templates.jsx";
import { AppContextProvider } from "../context/AppContext.jsx";
import { SAMPLE_RESUME } from "../util/sampleResume";
import { useState } from "react";

const withApp = (ui, path = "/") =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppContextProvider>{ui}</AppContextProvider>
    </MemoryRouter>
  );

beforeEach(() => post.mockReset());

describe("PasswordField", () => {
  it("ticks off rules as you type", async () => {
    const Wrapper = () => {
      const [v, setV] = useState("");
      return <PasswordField value={v} onChange={setV} />;
    };
    render(<Wrapper />);
    expect(screen.getByText("A number").closest("li")).toHaveTextContent("(missing)");
    await userEvent.type(screen.getByLabelText("Password"), "Abcdefg1!");
    for (const rule of ["8 to 64 characters", "An uppercase letter", "A lowercase letter", "A number", "A symbol, like ! @ # $"]) {
      expect(screen.getByText(rule).closest("li")).toHaveTextContent("(done)");
    }
  });
});

describe("Login", () => {
  it("checks the form before calling the server", async () => {
    withApp(<Login />, "/login");
    await userEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a valid email address");
    expect(post).not.toHaveBeenCalled();
  });

  it("offers to resend the email when the account isn't verified", async () => {
    post.mockRejectedValueOnce({ response: { data: { message: "Please verify your email before logging in" } } });
    withApp(<Login />, "/login");
    await userEvent.type(screen.getByLabelText("Email"), "a@b.com");
    await userEvent.type(screen.getByLabelText("Password"), "whatever");
    await userEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByRole("button", { name: "Send the verification email again" })).toBeInTheDocument();
  });

  it("shows the lockout message from the server", async () => {
    post.mockRejectedValueOnce({ response: { status: 423, data: { message: "Too many failed attempts. Try again in 15 minute(s)." } } });
    withApp(<Login />, "/login");
    await userEvent.type(screen.getByLabelText("Email"), "a@b.com");
    await userEvent.type(screen.getByLabelText("Password"), "wrong");
    await userEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Too many failed attempts");
  });
});

describe("Register", () => {
  it("won't submit a weak password", async () => {
    withApp(<Register />, "/register");
    await userEvent.type(screen.getByLabelText("Full name"), "Test User");
    await userEvent.type(screen.getByLabelText("Email"), "t@test.com");
    await userEvent.type(screen.getByLabelText("Password"), "password");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("doesn't meet all the rules");
    expect(post).not.toHaveBeenCalled();
  });

  it("shows the check-your-inbox screen after signing up", async () => {
    post.mockResolvedValueOnce({ data: {} });
    withApp(<Register />, "/register");
    await userEvent.type(screen.getByLabelText("Full name"), "Test User");
    await userEvent.type(screen.getByLabelText("Email"), "t@test.com");
    await userEvent.type(screen.getByLabelText("Password"), "Str0ng!Pass");
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("heading", { name: "Check your inbox" })).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith("/api/auth/register", expect.objectContaining({ email: "t@test.com" }));
  });
});

describe("ProtectedRoute", () => {
  it("sends logged-out visitors to the login page", async () => {
    withApp(
      <Routes>
        <Route path="/dashboard" element={<ProtectedRoute><p>secret dashboard</p></ProtectedRoute>} />
        <Route path="/login" element={<p>login page</p>} />
      </Routes>,
      "/dashboard"
    );
    expect(await screen.findByText("login page")).toBeInTheDocument();
    expect(screen.queryByText("secret dashboard")).not.toBeInTheDocument();
  });
});

describe("Resume templates", () => {
  it.each(TEMPLATES.map((t) => [t.name, t.id]))("%s renders the content and labelled links", (_, id) => {
    render(<RenderResume templateId={id} resumeData={SAMPLE_RESUME} />);
    expect(screen.getByText("Ujjwal Prakash")).toBeInTheDocument();
    expect(screen.getByText(/Finly Labs/)).toBeInTheDocument();
    const github = screen.getAllByRole("link", { name: "GitHub" });
    expect(github[0]).toHaveAttribute("href", "https://github.com/ujjwal5931");
    github.forEach((a) => expect(a).toHaveAttribute("rel", "noopener noreferrer"));
  });

  it("follows the chosen section order", () => {
    const data = { ...SAMPLE_RESUME, sectionOrder: ["education", "summary", "workExperience", "projects", "skills", "certifications", "languages", "interests"] };
    render(<RenderResume templateId="01" resumeData={data} />);
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings[0]).toBe("Education");
    expect(headings[1]).toBe("Summary");
  });
});

describe("token storage", () => {
  it("never puts the access token in localStorage", async () => {
    const { setAccessToken, getAccessToken } = await import("../util/tokenStore");
    setAccessToken("abc.def.ghi");
    expect(getAccessToken()).toBe("abc.def.ghi");
    expect(JSON.stringify({ ...localStorage })).not.toContain("abc.def.ghi");
    await waitFor(() => expect(localStorage.length).toBe(0));
  });
});

describe("Modal", () => {
  it("keeps the cursor in the text field while typing", async () => {
    const { default: Modal } = await import("../components/Modal.jsx");
    const Wrapper = () => {
      const [name, setName] = useState("");
      return (
        <Modal isOpen onClose={() => {}} title="New resume">
          <label htmlFor="n">Name</label>
          <input id="n" value={name} onChange={(e) => setName(e.target.value)} />
        </Modal>
      );
    };
    render(<Wrapper />);
    const field = screen.getByLabelText("Name");
    expect(field).toHaveFocus();
    await userEvent.keyboard("Backend developer");
    expect(field).toHaveValue("Backend developer");
    expect(field).toHaveFocus();
  });

  it("closes with Escape", async () => {
    const { default: Modal } = await import("../components/Modal.jsx");
    const onClose = vi.fn();
    render(<Modal isOpen onClose={onClose} title="Test"><p>hi</p></Modal>);
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
