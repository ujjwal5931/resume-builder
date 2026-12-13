import { describe, expect, it, vi } from "vitest";
import { analyzeResume, extractKeywords, keywordMatch, scoreLabel } from "../util/ats";
import { checkPassword, isStrongPassword } from "../util/password";
import { contactLink, dateRange, hasSection, toUrl } from "../components/ResumeTemplates/TemplateParts.jsx";
import { SAMPLE_RESUME } from "../util/sampleResume";
import { validateEmail, getInitials, getErrorMessage } from "../util/helper";

describe("ATS score", () => {
  it("gives an empty resume a low score with tips", () => {
    const { score, checks } = analyzeResume({});
    expect(score).toBeLessThan(20);
    expect(checks.filter((c) => !c.passed).length).toBeGreaterThan(8);
    checks.forEach((c) => expect(c.tip.length).toBeGreaterThan(10));
  });

  it("weights add up to 100", () => {
    const { checks } = analyzeResume(SAMPLE_RESUME);
    expect(checks.reduce((s, c) => s + c.weight, 0)).toBe(100);
  });

  it("scores a complete resume highly", () => {
    expect(analyzeResume(SAMPLE_RESUME).score).toBeGreaterThanOrEqual(80);
  });

  it("flags first-person words", () => {
    const r = { ...SAMPLE_RESUME, profileInfo: { ...SAMPLE_RESUME.profileInfo, summary: "I am a developer and my goal is to build things." } };
    expect(analyzeResume(r).checks.find((c) => c.id === "pronouns").passed).toBe(false);
  });

  it("recognises action verbs and numbers in bullet points", () => {
    const r = {
      workExperience: [{ role: "Dev", company: "X", startDate: "2024-01", description: "- Built a cache\n- Reduced latency by 30%" }],
    };
    const checks = analyzeResume(r).checks;
    expect(checks.find((c) => c.id === "verbs").passed).toBe(true);
    expect(checks.find((c) => c.id === "numbers").passed).toBe(true);
  });

  it("matches job description keywords and ignores filler words", () => {
    const jd = "We need a Java developer with Spring Boot and Kafka. Kafka experience is a must. Java, Java.";
    const keywords = extractKeywords(jd);
    expect(keywords[0]).toBe("java");
    expect(keywords).toContain("kafka");
    expect(keywords).not.toContain("need");
    expect(keywords).not.toContain("with");

    const match = keywordMatch(SAMPLE_RESUME, jd);
    expect(match.matched).toContain("java");
    expect(match.missing).toContain("kafka");
    expect(match.percent).toBeGreaterThan(0);
    expect(match.percent).toBeLessThan(100);
  });

  it("labels scores in plain words", () => {
    expect(scoreLabel(90)).toBe("Ready to send");
    expect(scoreLabel(10)).toBe("Just started");
  });
});

describe("password rules (same as the server)", () => {
  it("accepts strong passwords", () => {
    expect(isStrongPassword("Str0ng!Pass")).toBe(true);
  });
  it.each(["short1!", "nouppercase1!", "NOLOWER1!", "NoNumber!", "NoSymbol11"])("rejects %s", (pw) => {
    expect(isStrongPassword(pw)).toBe(false);
  });
  it("reports each rule", () => {
    const rules = checkPassword("abc");
    expect(rules.find((r) => r.id === "lower").passed).toBe(true);
    expect(rules.find((r) => r.id === "upper").passed).toBe(false);
  });
});

describe("resume links", () => {
  it("adds https:// and never creates javascript: links", () => {
    expect(toUrl("github.com/me")).toBe("https://github.com/me");
    expect(toUrl("https://x.dev")).toBe("https://x.dev");
    expect(toUrl("javascript:alert(1)")).toBe("https://javascript:alert(1)");
  });
  it("shows short labels instead of long URLs", () => {
    expect(contactLink("github", "github.com/me")).toEqual({ label: "GitHub", href: "https://github.com/me" });
    expect(contactLink("linkedIn", "linkedin.com/in/me").label).toBe("LinkedIn");
    expect(contactLink("email", "a@b.com").href).toBe("mailto:a@b.com");
    expect(contactLink("location", "Pune").href).toBeNull();
    expect(contactLink("website", "")).toBeNull();
  });
  it("formats dates", () => {
    expect(dateRange("2024-05", "")).toBe("May 2024 – Present");
    expect(dateRange("2022-08", "2026-05")).toBe("Aug 2022 – May 2026");
    expect(dateRange("", "")).toBe("");
  });
  it("hides empty sections", () => {
    expect(hasSection("projects", { projects: [{ title: "", description: "" }] })).toBe(false);
    expect(hasSection("projects", { projects: [{ title: "App" }] })).toBe(true);
    expect(hasSection("summary", { profileInfo: { summary: "  " } })).toBe(false);
  });
});

describe("helpers", () => {
  it("validates emails", () => {
    expect(validateEmail("a@b.co")).toBe(true);
    expect(validateEmail("a@b")).toBe(false);
  });
  it("makes initials", () => {
    expect(getInitials("Ujjwal Prakash")).toBe("UP");
  });
  it("prefers the first field error from the server", () => {
    const err = { response: { data: { message: "Validation failed", errors: { password: "Too weak" } } } };
    expect(getErrorMessage(err)).toBe("Too weak");
    expect(getErrorMessage({}, "Fallback")).toBe("Fallback");
  });
});

describe("network errors", () => {
  it("explains a timeout instead of spinning", () => {
    expect(getErrorMessage({ code: "ECONNABORTED", request: {} })).toMatch(/took too long/);
  });
  it("explains when the server is down", () => {
    expect(getErrorMessage({ code: "ERR_NETWORK", request: {} })).toMatch(/Can't reach the server/);
  });
});

describe("waking the server", () => {
  it("retries until the health check answers, and warns when it is slow", async () => {
    vi.useFakeTimers();
    vi.resetModules();
    let calls = 0;
    vi.doMock("axios", () => ({
      default: { get: () => (++calls < 3 ? Promise.reject(new Error("502")) : Promise.resolve({ data: { status: "ok" } })) },
    }));
    const { wakeServer } = await import("../util/wakeServer");
    const onSlow = vi.fn();
    const done = wakeServer(onSlow);
    await vi.advanceTimersByTimeAsync(5000);
    expect(await done).toBe(true);
    expect(calls).toBe(3);
    expect(onSlow).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
    vi.doUnmock("axios");
  });
});
