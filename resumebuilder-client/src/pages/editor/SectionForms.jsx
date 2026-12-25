import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import Input from "../../components/Input.jsx";
import ProfilePhotoSelector from "../../components/ProfilePhotoSelector.jsx";

// ---------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------

const SectionHeader = ({ title, help }) => (
  <div className="mb-5">
    <h2 className="text-[24px] font-bold leading-tight">{title}</h2>
    {help && <p className="mt-1 text-ink-soft">{help}</p>}
  </div>
);

// A list section (experience, projects...): each entry can be moved or removed
const ItemList = ({ items, itemName, onAdd, onRemove, onMove, render }) => (
  <div>
    <ol className="flex flex-col gap-4">
      {(items || []).map((item, index) => (
        <li key={index} className="border border-rule rounded-lg">
          <div className="flex items-center justify-between px-4 py-2 border-b border-rule bg-[#f8f9fb] rounded-t-lg">
            <span className="text-[14px] font-semibold text-pencil">
              {itemName} {index + 1}
            </span>
            <div className="flex items-center">
              <button type="button" className="btn btn-ghost !p-1.5" disabled={index === 0} onClick={() => onMove(index, -1)} aria-label={`Move ${itemName} ${index + 1} up`}>
                <ArrowUp size={16} />
              </button>
              <button type="button" className="btn btn-ghost !p-1.5" disabled={index === items.length - 1} onClick={() => onMove(index, 1)} aria-label={`Move ${itemName} ${index + 1} down`}>
                <ArrowDown size={16} />
              </button>
              <button type="button" className="btn btn-ghost !p-1.5 text-danger" onClick={() => onRemove(index)} aria-label={`Remove ${itemName} ${index + 1}`}>
                <Trash2 size={16} />
              </button>
            </div>
          </div>
          <div className="p-4 pb-0">{render(item, index)}</div>
        </li>
      ))}
    </ol>
    <button type="button" className="btn btn-secondary mt-4" onClick={onAdd}>
      <Plus size={17} /> Add {itemName.toLowerCase()}
    </button>
  </div>
);

// 1-5 level picker used for skills and languages
export const LevelPicker = ({ value, onChange, label }) => {
  const level = Math.round((value || 0) / 20);
  const names = ["Not set", "Beginner", "Basic", "Good", "Strong", "Expert"];
  return (
    <div className="mb-4">
      <span className="field-label" id={`${label}-level`}>Level: {names[level]}</span>
      <div className="flex gap-1.5" role="radiogroup" aria-labelledby={`${label}-level`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={level === n}
            aria-label={names[n]}
            onClick={() => onChange(n * 20)}
            className={`h-9 flex-1 rounded-md border cursor-pointer ${n <= level ? "bg-ink border-ink" : "bg-paper border-rule hover:border-pencil"}`}
          />
        ))}
      </div>
    </div>
  );
};

const two = "grid grid-cols-1 sm:grid-cols-2 gap-x-4";

// ---------------------------------------------------------------
// The sections
// ---------------------------------------------------------------

export const ProfileForm = ({ data, update, onPhoto, photoUploading, improve }) => (
  <div>
    <SectionHeader title="About you" help="Your name, the role you want, and a short summary." />
    <ProfilePhotoSelector
      image={null}
      setImage={(file) => onPhoto(file)}
      preview={data?.profilePreviewUrl || null}
      setPreview={(url) => !url && update("profilePreviewUrl", "")}
      label={photoUploading ? "Uploading photo…" : "Photo (optional)"}
    />
    <div className={two}>
      <Input value={data?.fullName} onChange={(v) => update("fullName", v)} label="Full name" placeholder="Ujjwal Prakash" maxLength={120} />
      <Input value={data?.designation} onChange={(v) => update("designation", v)} label="Role you want" placeholder="Backend Developer" maxLength={120} />
    </div>
    <Input
      value={data?.summary}
      onChange={(v) => update("summary", v)}
      label="Summary"
      textarea
      rows={5}
      maxLength={3000}
      placeholder="Final-year B.Tech student who builds Spring Boot services. Built a payments module used by 3,000 students during an internship…"
      hint="2 to 4 sentences: what you do, one result you're proud of, and what you're looking for."
    />
    {improve?.("summary", data?.summary, (v) => update("summary", v))}
  </div>
);

export const ContactForm = ({ data, update }) => (
  <div>
    <SectionHeader title="Contact" help="Links show on the resume as short labels like “GitHub”, and stay clickable in the PDF." />
    <div className={two}>
      <Input value={data?.email} onChange={(v) => update("email", v)} label="Email" type="email" placeholder="you@example.com" />
      <Input value={data?.phone} onChange={(v) => update("phone", v)} label="Phone" placeholder="+91 98765 43210" maxLength={25} />
    </div>
    <Input value={data?.location} onChange={(v) => update("location", v)} label="City" placeholder="Pune, India" />
    <div className={two}>
      <Input value={data?.linkedIn} onChange={(v) => update("linkedIn", v)} label="LinkedIn" placeholder="linkedin.com/in/yourname" />
      <Input value={data?.github} onChange={(v) => update("github", v)} label="GitHub" placeholder="github.com/yourname" />
    </div>
    <Input value={data?.website} onChange={(v) => update("website", v)} label="Portfolio or website" placeholder="yourname.dev" />
  </div>
);

export const WorkForm = ({ items, list, improve }) => (
  <div>
    <SectionHeader title="Experience" help="Jobs and internships, most recent first. Leave the end date empty if you still work there." />
    <ItemList
      items={items}
      itemName="Job"
      onAdd={() => list.add({ company: "", role: "", startDate: "", endDate: "", description: "" })}
      onRemove={list.remove}
      onMove={list.move}
      render={(item, i) => (
        <>
          <div className={two}>
            <Input value={item.role} onChange={(v) => list.update(i, "role", v)} label="Role" placeholder="Backend Intern" />
            <Input value={item.company} onChange={(v) => list.update(i, "company", v)} label="Company" placeholder="Finly Labs" />
            <Input value={item.startDate} onChange={(v) => list.update(i, "startDate", v)} label="Started" type="month" />
            <Input value={item.endDate} onChange={(v) => list.update(i, "endDate", v)} label="Ended" type="month" />
          </div>
          <Input
            value={item.description}
            onChange={(v) => list.update(i, "description", v)}
            label="What you did"
            textarea
            maxLength={3000}
            placeholder={"- Built a refund service handling 1,200 requests a day\n- Cut report time from 40s to 6s"}
            hint="One point per line, starting with a verb. Add numbers where you can."
          />
          {improve?.("workExperience", item.description, (v) => list.update(i, "description", v))}
        </>
      )}
    />
  </div>
);

export const EducationForm = ({ items, list }) => (
  <div>
    <SectionHeader title="Education" help="Your degree first. Add school only if you're early in college." />
    <ItemList
      items={items}
      itemName="Course"
      onAdd={() => list.add({ degree: "", institution: "", startDate: "", endDate: "" })}
      onRemove={list.remove}
      onMove={list.move}
      render={(item, i) => (
        <div className={two}>
          <Input value={item.degree} onChange={(v) => list.update(i, "degree", v)} label="Degree" placeholder="B.Tech, Computer Science" />
          <Input value={item.institution} onChange={(v) => list.update(i, "institution", v)} label="College or university" placeholder="College of Engineering, Pune" />
          <Input value={item.startDate} onChange={(v) => list.update(i, "startDate", v)} label="Started" type="month" />
          <Input value={item.endDate} onChange={(v) => list.update(i, "endDate", v)} label="Finished (or expected)" type="month" />
        </div>
      )}
    />
  </div>
);

export const SkillsForm = ({ items, list }) => (
  <div>
    <SectionHeader title="Skills" help="Tools, languages and frameworks you've actually used. Aim for 6 to 12." />
    <ItemList
      items={items}
      itemName="Skill"
      onAdd={() => list.add({ name: "", progress: 60 })}
      onRemove={list.remove}
      onMove={list.move}
      render={(item, i) => (
        <div className={two}>
          <Input value={item.name} onChange={(v) => list.update(i, "name", v)} label="Skill" placeholder="Spring Boot" maxLength={60} />
          <LevelPicker value={item.progress} onChange={(v) => list.update(i, "progress", v)} label={`skill-${i}`} />
        </div>
      )}
    />
  </div>
);

export const ProjectsForm = ({ items, list, improve }) => (
  <div>
    <SectionHeader title="Projects" help="What you built, the tech you used, and a link people can open." />
    <ItemList
      items={items}
      itemName="Project"
      onAdd={() => list.add({ title: "", description: "", github: "", liveDemo: "" })}
      onRemove={list.remove}
      onMove={list.move}
      render={(item, i) => (
        <>
          <Input value={item.title} onChange={(v) => list.update(i, "title", v)} label="Project name" placeholder="Resume Builder" />
          <Input
            value={item.description}
            onChange={(v) => list.update(i, "description", v)}
            label="What it does"
            textarea
            maxLength={3000}
            placeholder={"- Full-stack app with React, Spring Boot and MongoDB\n- JWT login with refresh tokens"}
          />
          {improve?.("projects", item.description, (v) => list.update(i, "description", v))}
          <div className={two}>
            <Input value={item.github} onChange={(v) => list.update(i, "github", v)} label="GitHub link" placeholder="github.com/you/project" />
            <Input value={item.liveDemo} onChange={(v) => list.update(i, "liveDemo", v)} label="Live demo link" placeholder="project.you.dev" />
          </div>
        </>
      )}
    />
  </div>
);

export const CertificationsForm = ({ items, list }) => (
  <div>
    <SectionHeader title="Certifications" help="Courses or exams with a certificate. Skip this if you don't have any." />
    <ItemList
      items={items}
      itemName="Certificate"
      onAdd={() => list.add({ title: "", issuer: "", year: "" })}
      onRemove={list.remove}
      onMove={list.move}
      render={(item, i) => (
        <div className={two}>
          <Input value={item.title} onChange={(v) => list.update(i, "title", v)} label="Certificate" placeholder="Oracle Certified Java Programmer" />
          <Input value={item.issuer} onChange={(v) => list.update(i, "issuer", v)} label="Issued by" placeholder="Oracle" />
          <Input value={item.year} onChange={(v) => list.update(i, "year", v)} label="Year" placeholder="2025" maxLength={4} />
        </div>
      )}
    />
  </div>
);

export const ExtrasForm = ({ languages, interests, langList, interestList }) => (
  <div>
    <SectionHeader title="Languages and interests" help="Optional, but they give an interviewer something to talk about." />
    <h3 className="text-[18px] font-bold mb-3">Languages</h3>
    <ItemList
      items={languages}
      itemName="Language"
      onAdd={() => langList.add({ name: "", progress: 60 })}
      onRemove={langList.remove}
      onMove={langList.move}
      render={(item, i) => (
        <div className={two}>
          <Input value={item.name} onChange={(v) => langList.update(i, "name", v)} label="Language" placeholder="English" maxLength={60} />
          <LevelPicker value={item.progress} onChange={(v) => langList.update(i, "progress", v)} label={`lang-${i}`} />
        </div>
      )}
    />
    <h3 className="text-[18px] font-bold mt-8 mb-3">Interests</h3>
    <div className="flex flex-col gap-2">
      {(interests || []).map((interest, i) => (
        <div key={i} className="flex items-start gap-2">
          <div className="flex-1">
            <Input value={interest} onChange={(v) => interestList.update(i, null, v)} placeholder="Chess" maxLength={60} />
          </div>
          <button type="button" className="btn btn-ghost !p-2.5 text-danger" onClick={() => interestList.remove(i)} aria-label={`Remove interest ${i + 1}`}>
            <Trash2 size={16} />
          </button>
        </div>
      ))}
    </div>
    <button type="button" className="btn btn-secondary" onClick={() => interestList.add("")}>
      <Plus size={17} /> Add interest
    </button>
  </div>
);
