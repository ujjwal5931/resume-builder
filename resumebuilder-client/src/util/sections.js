const FIELDS = {
  work: ["workExperience", "role", "company"],
  education: ["education", "degree", "institution"],
  skills: ["skills", "name"],
  projects: ["projects", "title"],
  certs: ["certifications", "title"],
};

/** True when a section of the editor has something in it. Shown as a tick on its tab. */
export const isFilled = (section, resume) => {
  if (section === "profile") return Boolean(resume.profileInfo?.fullName && resume.profileInfo?.summary);
  if (section === "contact") return Boolean(resume.contactInfo?.email && resume.contactInfo?.phone);
  if (section === "extras") {
    return (resume.languages || []).some((l) => l?.name) || (resume.interests || []).some((i) => i?.trim());
  }
  const [list, ...keys] = FIELDS[section];
  return (resume[list] || []).some((item) => keys.some((k) => item?.[k]?.trim()));
};
