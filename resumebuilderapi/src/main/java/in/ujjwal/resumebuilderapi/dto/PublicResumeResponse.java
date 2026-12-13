package in.ujjwal.resumebuilderapi.dto;

import in.ujjwal.resumebuilderapi.document.Resume;

import java.util.List;

/**
 * What a public share link returns. No database ids, no owner id, no thumbnail -
 * only what is printed on the resume itself.
 */
public record PublicResumeResponse(
        String title,
        Resume.Template template,
        Resume.ProfileInfo profileInfo,
        Resume.ContactInfo contactInfo,
        List<Resume.WorkExperience> workExperience,
        List<Resume.Education> education,
        List<Resume.Skill> skills,
        List<Resume.Project> projects,
        List<Resume.Certification> certifications,
        List<Resume.Language> languages,
        List<String> interests,
        List<String> sectionOrder,
        long viewCount
) {
    public static PublicResumeResponse from(Resume r, long views) {
        return new PublicResumeResponse(
                r.getTitle(), r.getTemplate(), r.getProfileInfo(), r.getContactInfo(),
                r.getWorkExperience(), r.getEducation(), r.getSkills(), r.getProjects(),
                r.getCertifications(), r.getLanguages(), r.getInterests(), r.getSectionOrder(), views);
    }
}
