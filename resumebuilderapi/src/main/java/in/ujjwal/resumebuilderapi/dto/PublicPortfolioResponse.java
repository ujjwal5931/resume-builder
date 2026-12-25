package in.ujjwal.resumebuilderapi.dto;

import in.ujjwal.resumebuilderapi.document.Portfolio;
import in.ujjwal.resumebuilderapi.document.Resume;

import java.util.List;

/**
 * What a visitor of /p/{address} gets. Only these parts of the resume are public: no ids, jobs, schools or
 * location, and the email, phone and photo are null unless the owner chose to show them.
 */
public record PublicPortfolioResponse(
        String design,
        String fullName,
        String headline,
        String summary,
        String photo,
        String email,
        String phone,
        String linkedIn,
        String github,
        String website,
        List<String> skills,
        List<Resume.Project> projects
) {
    public static PublicPortfolioResponse from(Portfolio p, Resume r) {
        Resume.ProfileInfo info = r.getProfileInfo() == null ? new Resume.ProfileInfo() : r.getProfileInfo();
        Resume.ContactInfo contact = r.getContactInfo() == null ? new Resume.ContactInfo() : r.getContactInfo();
        List<Resume.Skill> skills = r.getSkills() == null ? List.of() : r.getSkills();
        List<Resume.Project> projects = r.getProjects() == null ? List.of() : r.getProjects();
        return new PublicPortfolioResponse(p.getDesign(), info.getFullName(), info.getDesignation(), info.getSummary(),
                p.isShowPhoto() ? info.getProfilePreviewUrl() : null,
                p.isShowEmail() ? contact.getEmail() : null,
                p.isShowPhone() ? contact.getPhone() : null,
                contact.getLinkedIn(), contact.getGithub(), contact.getWebsite(),
                skills.stream().map(Resume.Skill::getName).filter(PublicPortfolioResponse::hasText).toList(),
                projects.stream().filter(x -> hasText(x.getTitle()) || hasText(x.getDescription())).toList());
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
