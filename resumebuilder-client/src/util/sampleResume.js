// Example content used on the landing page and in template previews
export const SAMPLE_RESUME = {
  title: "Sample",
  template: { theme: "01", fontFamily: "serif", density: "normal" },
  profileInfo: {
    fullName: "Ujjwal Prakash",
    designation: "Backend Developer, Java & Spring Boot",
    summary:
      "Final-year B.Tech student who builds and ships Spring Boot services. Built a payments module used by 3,000 students during an internship, and enjoys turning slow APIs into fast ones. Looking for a backend developer role.",
  },
  contactInfo: {
    email: "ujjwal.prakash@example.com",
    phone: "+91 98765 43210",
    location: "Pune, India",
    linkedIn: "linkedin.com/in/ujjwalprakash",
    github: "github.com/ujjwal5931",
  },
  workExperience: [
    {
      role: "Backend Intern",
      company: "Finly Labs",
      startDate: "2025-05",
      endDate: "2025-08",
      description:
        "- Built a refund service in Spring Boot handling 1,200 requests a day\n- Cut report generation time from 40s to 6s by adding MongoDB indexes\n- Wrote 85 JUnit tests and raised coverage to 78%",
    },
  ],
  projects: [
    {
      title: "Resume Builder",
      description: "- Full-stack app with React, Spring Boot, MongoDB and Razorpay\n- JWT auth with refresh tokens and email verification",
      github: "github.com/ujjwal5931/resume-builder",
      liveDemo: "resume-builder-ujjwal.vercel.app",
    },
    {
      title: "Campus Bus Tracker",
      description: "- Live bus locations for 2,000 students using WebSockets",
      github: "github.com/ujjwal5931/bus-tracker",
    },
  ],
  education: [{ degree: "B.Tech, Computer Science", institution: "College of Engineering, Pune", startDate: "2022-08", endDate: "2026-05" }],
  skills: ["Java", "Spring Boot", "MongoDB", "MySQL", "React", "Docker", "Git", "JUnit"].map((name, i) => ({ name, progress: 100 - i * 8 })),
  certifications: [{ title: "Oracle Certified Java Programmer", issuer: "Oracle", year: "2025" }],
  languages: [{ name: "English", progress: 90 }, { name: "Hindi", progress: 100 }],
  interests: ["Chess", "Open source"],
  sectionOrder: ["summary", "workExperience", "projects", "skills", "education", "certifications", "languages", "interests"],
};
