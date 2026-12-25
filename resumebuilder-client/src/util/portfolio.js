// The public portfolio page: /p/{address}

export const DESIGNS = [
  { id: "paper", name: "Paper", text: "Quiet and light, like a printed page" },
  { id: "night", name: "Night", text: "Dark, with projects as cards" },
  { id: "bold", name: "Bold", text: "Big name on yellow" },
];

const hasText = (v) => Boolean(v?.trim());

/** What visitors see, for the preview. The server decides the same thing in PublicPortfolioResponse.java. */
export const toPublicView = (resume, s) => {
  const info = resume?.profileInfo || {};
  const contact = resume?.contactInfo || {};
  return {
    design: s.design,
    fullName: info.fullName,
    headline: info.designation,
    summary: info.summary,
    photo: s.showPhoto ? info.profilePreviewUrl : null,
    email: s.showEmail ? contact.email : null,
    phone: s.showPhone ? contact.phone : null,
    linkedIn: contact.linkedIn,
    github: contact.github,
    website: contact.website,
    skills: (resume?.skills || []).map((x) => x.name).filter(hasText),
    projects: (resume?.projects || []).filter((p) => hasText(p.title) || hasText(p.description)),
  };
};

/** "Asha Räo" -> "asha-rao" */
export const suggestAddress = (name) =>
  (name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30).replace(/^-+|-+$/g, "");

export const isAddress = (v) => v.length >= 3 && v.length <= 30 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(v);

/** Hidden contact details that the user also typed into the text of the page: ["email", "phone number"] */
export const typedInText = (resume, s) => {
  const view = toPublicView(resume, s);
  const text = [view.headline, view.summary, ...view.projects.flatMap((p) => [p.title, p.description])].join("\n").toLowerCase();
  const digits = (v) => (v || "").replace(/\D/g, "");
  const { email, phone } = resume?.contactInfo || {};
  const found = [];
  if (!s.showEmail && hasText(email) && text.includes(email.trim().toLowerCase())) found.push("email");
  // the last 8 digits, so it is found with and without a country code
  if (!s.showPhone && digits(phone).length >= 8 && digits(text.replace(/[\s()+-]/g, "")).includes(digits(phone).slice(-8))) found.push("phone number");
  return found;
};
