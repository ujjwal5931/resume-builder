package in.ujjwal.resumebuilderapi.service;

import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.dto.CreateResumeRequest;
import in.ujjwal.resumebuilderapi.dto.PublicResumeResponse;
import in.ujjwal.resumebuilderapi.exception.NotFoundException;
import in.ujjwal.resumebuilderapi.repository.ResumeRepository;
import in.ujjwal.resumebuilderapi.util.AppConstants;
import in.ujjwal.resumebuilderapi.util.ResumeSanitizer;
import in.ujjwal.resumebuilderapi.util.TokenUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class ResumeService {

    public static final int MAX_RESUMES_PER_USER = 50;

    private final ResumeRepository resumeRepository;
    private final FileUploadService fileUploadService;
    private final TemplatesService templatesService;
    private final MongoTemplate mongoTemplate;

    public Resume createResume(CreateResumeRequest request, User user) {
        checkLimit(user);
        Resume resume = Resume.builder()
                .userId(user.getId())
                .title(ResumeSanitizer.text(request.getTitle(), ResumeSanitizer.SHORT))
                .template(Resume.Template.builder()
                        .theme(AppConstants.DEFAULT_THEME)
                        .colorPalette(new ArrayList<>(AppConstants.DEFAULT_COLORS))
                        .fontFamily("serif")
                        .density("normal")
                        .build())
                .profileInfo(Resume.ProfileInfo.builder().fullName(user.getName()).build())
                .contactInfo(Resume.ContactInfo.builder().email(user.getEmail()).build())
                .workExperience(new ArrayList<>(List.of(new Resume.WorkExperience())))
                .education(new ArrayList<>(List.of(new Resume.Education())))
                .skills(new ArrayList<>(List.of(new Resume.Skill(null, 0))))
                .projects(new ArrayList<>(List.of(new Resume.Project())))
                .certifications(new ArrayList<>(List.of(new Resume.Certification())))
                .languages(new ArrayList<>(List.of(new Resume.Language(null, 0))))
                .interests(new ArrayList<>(List.of("")))
                .sectionOrder(new ArrayList<>(AppConstants.SECTIONS))
                .shared(false)
                .viewCount(0L)
                .build();

        log.info("Creating resume '{}' for user {}", resume.getTitle(), user.getId());
        return resumeRepository.save(resume);
    }

    public List<Resume> getUserResumes(User user) {
        return resumeRepository.findByUserIdOrderByUpdatedAtDesc(user.getId());
    }

    /** Only returns the resume if it belongs to this user. Someone else's id gives 404, not 403. */
    public Resume getResumeById(String id, User user) {
        return resumeRepository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new NotFoundException("Resume not found"));
    }

    public Resume updateResume(String id, Resume updated, User user) {
        Resume existing = getResumeById(id, user);
        Resume clean = ResumeSanitizer.sanitize(updated);

        // Basic users can only use the free templates
        List<String> allowed = templatesService.getAllowedTemplates(user);
        if (!allowed.contains(clean.getTemplate().getTheme())) {
            throw new RuntimeException("This template needs a Premium plan");
        }

        // Copy ONLY the editable content. userId, sharing, view count and thumbnail can't be changed here.
        existing.setTitle(clean.getTitle());
        existing.setTemplate(clean.getTemplate());
        existing.setProfileInfo(clean.getProfileInfo());
        existing.setContactInfo(clean.getContactInfo());
        existing.setWorkExperience(clean.getWorkExperience());
        existing.setEducation(clean.getEducation());
        existing.setSkills(clean.getSkills());
        existing.setProjects(clean.getProjects());
        existing.setCertifications(clean.getCertifications());
        existing.setLanguages(clean.getLanguages());
        existing.setInterests(clean.getInterests());
        existing.setSectionOrder(clean.getSectionOrder());

        return resumeRepository.save(existing);
    }

    public Resume duplicateResume(String id, User user) {
        checkLimit(user);
        Resume source = getResumeById(id, user);
        Resume copy = Resume.builder()
                .userId(user.getId())
                .title(ResumeSanitizer.text("Copy of " + source.getTitle(), ResumeSanitizer.SHORT))
                .thumbnailLink(source.getThumbnailLink())
                .template(source.getTemplate())
                .profileInfo(source.getProfileInfo())
                .contactInfo(source.getContactInfo())
                .workExperience(source.getWorkExperience())
                .education(source.getEducation())
                .skills(source.getSkills())
                .projects(source.getProjects())
                .certifications(source.getCertifications())
                .languages(source.getLanguages())
                .interests(source.getInterests())
                .sectionOrder(source.getSectionOrder())
                .shared(false)
                .viewCount(0L)
                .build();
        return resumeRepository.save(copy);
    }

    /** Turns the public read-only link on or off. The link id is random and stays the same if re-enabled. */
    public Map<String, Object> setSharing(String id, boolean enabled, User user) {
        Resume resume = getResumeById(id, user);
        if (enabled && resume.getShareId() == null) {
            resume.setShareId(TokenUtil.shortId());
        }
        resume.setShared(enabled);
        resumeRepository.save(resume);

        Map<String, Object> result = new HashMap<>();
        result.put("shared", enabled);
        result.put("shareId", resume.getShareId());
        result.put("viewCount", resume.getViewCount() == null ? 0 : resume.getViewCount());
        return result;
    }

    /** Public view: works only while sharing is ON. Counts the view and hides private fields. */
    public PublicResumeResponse getPublicResume(String shareId) {
        if (shareId == null || !shareId.matches("^[A-Za-z0-9_-]{8,32}$")) {
            throw new NotFoundException("This resume link is not available");
        }
        Resume resume = resumeRepository.findByShareIdAndSharedTrue(shareId)
                .orElseThrow(() -> new NotFoundException("This resume link is not available"));

        mongoTemplate.updateFirst(
                Query.query(Criteria.where("_id").is(resume.getId())),
                new Update().inc("viewCount", 1),
                Resume.class);
        long views = (resume.getViewCount() == null ? 0 : resume.getViewCount()) + 1;
        return PublicResumeResponse.from(resume, views);
    }

    /** Uploads the preview thumbnail and (optionally) the profile photo shown on the resume. */
    public Map<String, String> uploadResumeImages(String id, MultipartFile thumbnail,
                                                  MultipartFile profileImage, User user) {
        Resume resume = getResumeById(id, user);
        Map<String, String> result = new HashMap<>();

        if (thumbnail != null && !thumbnail.isEmpty()) {
            String url = fileUploadService.uploadImage(thumbnail);
            resume.setThumbnailLink(url);
            result.put("thumbnailLink", url);
        }

        if (profileImage != null && !profileImage.isEmpty()) {
            String url = fileUploadService.uploadImage(profileImage);
            if (resume.getProfileInfo() == null) {
                resume.setProfileInfo(new Resume.ProfileInfo());
            }
            resume.getProfileInfo().setProfilePreviewUrl(url);
            result.put("profilePreviewUrl", url);
        }

        resumeRepository.save(resume);
        return result;
    }

    public void deleteResume(String id, User user) {
        Resume resume = getResumeById(id, user);
        resumeRepository.delete(resume);
        log.info("Deleted resume {}", id);
    }

    private void checkLimit(User user) {
        if (resumeRepository.countByUserId(user.getId()) >= MAX_RESUMES_PER_USER) {
            throw new RuntimeException("You can have up to " + MAX_RESUMES_PER_USER + " resumes");
        }
    }
}
