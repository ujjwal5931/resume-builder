// ATS (applicant tracking system) check.
// Scores a resume out of 100 using the same things recruiters and ATS filters look for,
// and (optionally) how well it matches a pasted job description.

export const ACTION_VERBS = [
  "achieved", "analyzed", "architected", "automated", "built", "collaborated", "created", "decreased",
  "delivered", "deployed", "designed", "developed", "drove", "enhanced", "established", "implemented",
  "improved", "increased", "integrated", "launched", "led", "managed", "migrated", "optimized",
  "organized", "owned", "reduced", "refactored", "resolved", "scaled", "shipped", "simplified",
  "streamlined", "tested", "trained", "wrote", "mentored", "coordinated", "researched", "presented",
  "cut", "added", "made", "ran", "grew", "saved", "won", "configured", "maintained", "contributed", "supported",
  "handled", "monitored", "documented", "debugged", "fixed", "planned", "taught", "hosted", "converted",
];

const STOP_WORDS = new Set(
  ("a an and are as at be by for from has have in is it its of on or that the to was were will with you your " +
    "we our us they their this these those such than then there which who whom what when where why how all any " +
    "can could should would may might must not no yes also into over under about above after before between " +
    "both each few more most other some own same so too very just only per via etc work working team teams " +
    "role roles job candidate candidates looking ability strong good great excellent experience years year " +
    "required requirements preferred plus skills skill knowledge understanding including include includes " +
    "using use used new across within well like need needs hiring hire join looking want wants help ideal " +
    "opportunity company apply must-have nice").split(" ")
);

const words = (text = "") => (text.toLowerCase().match(/[a-z][a-z0-9+#.]*/g) || []).filter(Boolean);

const countWords = (text = "") => (text.trim() ? text.trim().split(/\s+/).length : 0);

const lines = (text = "") =>
  text
    .split(/\n|•|•/)
    .map((l) => l.replace(/^[\s\-*–]+/, "").trim())
    .filter(Boolean);

const filled = (list = []) =>
  list.filter((item) =>
    typeof item === "string" ? item.trim() : Object.entries(item || {}).some(([k, v]) => k !== "progress" && v)
  );

/** All the text a recruiter would read on the resume. */
export const resumeText = (r = {}) => {
  const parts = [
    r.profileInfo?.designation,
    r.profileInfo?.summary,
    ...filled(r.workExperience).flatMap((w) => [w.role, w.company, w.description]),
    ...filled(r.projects).flatMap((p) => [p.title, p.description]),
    ...filled(r.education).flatMap((e) => [e.degree, e.institution]),
    ...filled(r.skills).map((s) => s.name),
    ...filled(r.certifications).flatMap((c) => [c.title, c.issuer]),
    ...filled(r.languages).map((l) => l.name),
    ...filled(r.interests),
  ];
  return parts.filter(Boolean).join(" \n ");
};

/** Important words in a job description, most frequent first. */
export const extractKeywords = (jobDescription = "", max = 25) => {
  const counts = new Map();
  for (const w of words(jobDescription)) {
    const word = w.replace(/\.+$/, "");
    if (word.length < 3 || STOP_WORDS.has(word) || /^\d+$/.test(word)) continue;
    counts.set(word, (counts.get(word) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, max)
    .map(([w]) => w);
};

export const keywordMatch = (resume, jobDescription) => {
  const keywords = extractKeywords(jobDescription);
  if (keywords.length === 0) return null;
  const have = new Set(words(resumeText(resume)).map((w) => w.replace(/\.+$/, "")));
  const matched = keywords.filter((k) => have.has(k));
  const missing = keywords.filter((k) => !have.has(k));
  return { percent: Math.round((matched.length / keywords.length) * 100), matched, missing };
};

const MAX_LINE_WORDS = 35;

/** Things worth fixing that don't change the score. */
export const extraTips = (r = {}) => {
  const work = filled(r.workExperience);
  const tips = [];

  for (const w of work) {
    const job = w.role || w.company || "One of your jobs";
    if (w.startDate && w.endDate && w.endDate < w.startDate) tips.push(`${job} ends before it starts. Check the dates.`);
    else if (!w.startDate) tips.push(`${job} has no start date.`);
  }
  for (const e of filled(r.education)) {
    if (e.startDate && e.endDate && e.endDate < e.startDate) {
      tips.push(`${e.degree || e.institution || "One of your courses"} ends before it starts. Check the dates.`);
    }
  }

  const points = [...work, ...filled(r.projects)].flatMap((item) => lines(item.description || ""));
  const openings = new Map();
  for (const point of points) {
    const first = words(point)[0];
    if (first && ACTION_VERBS.includes(first)) openings.set(first, (openings.get(first) || 0) + 1);
  }
  for (const [verb, times] of openings) {
    if (times >= 3) tips.push(`${times} points start with "${verb}". Use a different verb for some of them.`);
  }

  const long = points.filter((point) => countWords(point) > MAX_LINE_WORDS).length;
  if (long > 0) {
    tips.push(`${long === 1 ? "1 point has" : `${long} points have`} more than ${MAX_LINE_WORDS} words. Split or shorten ${long === 1 ? "it" : "them"}.`);
  }
  return tips;
};

/** Returns { score, checks: [{ id, label, passed, tip, weight }], match } */
export const analyzeResume = (r = {}, jobDescription = "") => {
  const work = filled(r.workExperience);
  const projects = filled(r.projects);
  const education = filled(r.education);
  const skills = filled(r.skills).filter((s) => s.name?.trim());
  const contact = r.contactInfo || {};
  const summary = r.profileInfo?.summary || "";
  const summaryWords = countWords(summary);

  const descriptions = [...work.map((w) => w.description || ""), ...projects.map((p) => p.description || "")];
  const bulletLines = descriptions.flatMap(lines);
  const actionLines = bulletLines.filter((l) => ACTION_VERBS.includes(words(l)[0]));
  const hasNumbers = descriptions.some((d) => /\d/.test(d));
  const firstPerson = /\b(i|me|my|myself)\b/i.test([summary, ...descriptions].join(" "));
  const totalWords = countWords(resumeText(r));

  const checks = [
    {
      id: "contact",
      weight: 10,
      label: "Email and phone number",
      passed: Boolean(contact.email?.trim() && contact.phone?.trim()),
      tip: "Add both an email and a phone number so recruiters can reach you.",
    },
    {
      id: "links",
      weight: 5,
      label: "LinkedIn or GitHub link",
      passed: Boolean(contact.linkedIn?.trim() || contact.github?.trim()),
      tip: "Add your LinkedIn or GitHub. Most tech recruiters check one of them.",
    },
    {
      id: "summary",
      weight: 10,
      label: "Summary of 30 to 90 words",
      passed: summaryWords >= 30 && summaryWords <= 90,
      tip:
        summaryWords < 30
          ? `Your summary has ${summaryWords} words. Write 2 to 4 sentences about what you do and what you're looking for.`
          : `Your summary has ${summaryWords} words. Trim it to the 2 or 3 strongest sentences.`,
    },
    {
      id: "experience",
      weight: 15,
      label: "Experience with role, company and dates",
      passed: work.some((w) => w.role && w.company && w.startDate) || projects.length >= 3,
      tip: "Add an internship or job with the role, company and start date. No experience yet? Add 3 or more projects instead.",
    },
    {
      id: "verbs",
      weight: 10,
      label: "Bullet points start with action verbs",
      passed: bulletLines.length > 0 && actionLines.length / bulletLines.length >= 0.5,
      tip: "Start each point with a verb like Built, Improved, Reduced or Led, one point per line.",
    },
    {
      id: "numbers",
      weight: 10,
      label: "Results are measured with numbers",
      passed: hasNumbers,
      tip: "Add numbers that show impact, e.g. \"cut page load time by 40%\" or \"used by 2,000 students\".",
    },
    {
      id: "skills",
      weight: 10,
      label: "At least 6 skills",
      passed: skills.length >= 6,
      tip: `You have ${skills.length} skill${skills.length === 1 ? "" : "s"}. List at least 6 tools, languages or frameworks you've used.`,
    },
    {
      id: "education",
      weight: 10,
      label: "Education with degree and institution",
      passed: education.some((e) => e.degree && e.institution),
      tip: "Add your degree and college or university.",
    },
    {
      id: "projects",
      weight: 10,
      label: "Two or more projects with descriptions",
      passed: projects.filter((p) => p.title && p.description).length >= 2,
      tip: "Add at least 2 projects with a short description of what you built and the tech you used.",
    },
    {
      id: "pronouns",
      weight: 5,
      label: "No \"I\", \"me\" or \"my\"",
      passed: !firstPerson,
      tip: "Resumes are written without I, me or my. \"I built a chat app\" becomes \"Built a chat app\".",
    },
    {
      id: "length",
      weight: 5,
      label: "Between 250 and 800 words",
      passed: totalWords >= 250 && totalWords <= 800,
      tip:
        totalWords < 250
          ? `The resume has about ${totalWords} words. Add more detail to your experience and projects.`
          : `The resume has about ${totalWords} words. Cut it down so it fits on one page.`,
    },
  ];

  const score = checks.reduce((sum, c) => sum + (c.passed ? c.weight : 0), 0);
  return { score, checks, match: jobDescription.trim() ? keywordMatch(r, jobDescription) : null };
};

export const scoreLabel = (score) => {
  if (score >= 85) return "Ready to send";
  if (score >= 65) return "Nearly there";
  if (score >= 40) return "Needs work";
  return "Just started";
};
