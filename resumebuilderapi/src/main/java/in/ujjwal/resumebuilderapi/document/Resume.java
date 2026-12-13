package in.ujjwal.resumebuilderapi.document;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.LocalDateTime;
import java.util.List;

@Document(collection = "resumes")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Resume {

    @Id
    private String id;

    @Indexed
    private String userId;
    private String title;
    private String thumbnailLink;

    private Template template;
    private ProfileInfo profileInfo;
    private ContactInfo contactInfo;
    private List<WorkExperience> workExperience;
    private List<Education> education;
    private List<Skill> skills;
    private List<Project> projects;
    private List<Certification> certifications;
    private List<Language> languages;
    private List<String> interests;

    /** Order of the sections on the resume, e.g. ["summary","workExperience","projects",...] */
    private List<String> sectionOrder;

    // ---------- public share link ----------
    @Builder.Default
    private Boolean shared = false;

    /** Random id used in the public URL /r/{shareId}. Unguessable, not the database id. */
    @Indexed(unique = true, sparse = true)
    private String shareId;

    @Builder.Default
    private Long viewCount = 0L;

    @CreatedDate
    private LocalDateTime createdAt;

    @LastModifiedDate
    private LocalDateTime updatedAt;

    // ---------- small nested classes ----------

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Template {
        private String theme;              // "01" .. "05"
        private List<String> colorPalette; // 5 hex colors
        private String fontFamily;         // "serif", "sans", "mono"
        private String density;            // "compact", "normal", "relaxed"
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class ProfileInfo {
        private String profilePreviewUrl;
        private String fullName;
        private String designation;
        private String summary;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class ContactInfo {
        private String email;
        private String phone;
        private String location;
        private String linkedIn;
        private String github;
        private String website;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class WorkExperience {
        private String company;
        private String role;
        private String startDate;
        private String endDate;
        private String description;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Education {
        private String degree;
        private String institution;
        private String startDate;
        private String endDate;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Skill {
        private String name;
        private Integer progress; // 0 - 100
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Project {
        private String title;
        private String description;
        private String github;
        private String liveDemo;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Certification {
        private String title;
        private String issuer;
        private String year;
    }

    @Data @Builder @NoArgsConstructor @AllArgsConstructor
    public static class Language {
        private String name;
        private Integer progress; // 0 - 100
    }
}
