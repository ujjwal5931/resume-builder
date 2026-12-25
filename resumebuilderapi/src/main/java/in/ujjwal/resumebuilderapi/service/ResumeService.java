package in.ujjwal.resumebuilderapi.service;

import in.ujjwal.resumebuilderapi.document.Portfolio;
import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.document.ResumeVersion;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.dto.CreateResumeRequest;
import in.ujjwal.resumebuilderapi.dto.PublicResumeResponse;
import in.ujjwal.resumebuilderapi.exception.BadRequestException;
import in.ujjwal.resumebuilderapi.exception.NotFoundException;
import in.ujjwal.resumebuilderapi.repository.JobMatchRepository;
import in.ujjwal.resumebuilderapi.repository.ResumeRepository;
import in.ujjwal.resumebuilderapi.util.AppConstants;
import in.ujjwal.resumebuilderapi.util.ResumeSanitizer;
import in.ujjwal.resumebuilderapi.util.TokenUtil;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.time.Instant;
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
    private final JobMatchRepository jobMatchRepository;
    private final ResumeVersionService versionService;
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

    /** Stores a resume that was read from a file. It is cleaned the same way as an edit in the app. */
    public Resume createImported(Resume imported, User user) {
        checkLimit(user);
        Resume resume = ResumeSanitizer.sanitize(imported);
        resume.setUserId(user.getId());
        log.info("Importing a resume for user {}", user.getId());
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
        Resume before = getResumeById(id, user); // 404 before anything else if it isn't theirs
        Resume clean = ResumeSanitizer.sanitize(updated);

        // Basic users can only use the free templates
        List<String> allowed = templatesService.getAllowedTemplates(user);
        if (!allowed.contains(clean.getTemplate().getTheme())) {
            throw new BadRequestException("This template needs a Premium plan");
        }

        versionService.saveBeforeNewSitting(before);

        // Write ONLY the editable content, field by field. Saving the whole document would also write back
        // old values of "shared" and "viewCount" if they changed while this save was running.
        Update update = new Update();
        setOrRemove(update, "title", clean.getTitle());
        setOrRemove(update, "template", clean.getTemplate());
        setOrRemove(update, "profileInfo", clean.getProfileInfo());
        setOrRemove(update, "contactInfo", clean.getContactInfo());
        setOrRemove(update, "workExperience", clean.getWorkExperience());
        setOrRemove(update, "education", clean.getEducation());
        setOrRemove(update, "skills", clean.getSkills());
        setOrRemove(update, "projects", clean.getProjects());
        setOrRemove(update, "certifications", clean.getCertifications());
        setOrRemove(update, "languages", clean.getLanguages());
        setOrRemove(update, "interests", clean.getInterests());
        setOrRemove(update, "sectionOrder", clean.getSectionOrder());
        return applyUpdate(id, user, update);
    }

    public List<ResumeVersion> versions(String id, User user) {
        return versionService.list(getResumeById(id, user));
    }

    /** Copies the resume as it is stored now. */
    public void saveVersion(String id, String reason, User user) {
        versionService.save(getResumeById(id, user), reason);
    }

    /** Puts an older copy back. The present content is copied first, so this can be undone too. */
    public Resume restoreVersion(String id, String versionId, User user) {
        Resume current = getResumeById(id, user);
        Resume old = versionService.content(current, versionId);
        if (old.getTemplate() != null
                && !templatesService.getAllowedTemplates(user).contains(old.getTemplate().getTheme())) {
            old.setTemplate(current.getTemplate()); // made with Premium: bring the text back in today's design
        }
        versionService.save(current, "Before you restored a copy");
        return updateResume(id, old, user);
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
        getResumeById(id, user);
        if (enabled) {
            // Only fills in the link id when there is none yet
            mongoTemplate.updateFirst(ownedBy(id, user).addCriteria(Criteria.where("shareId").is(null)),
                    new Update().set("shareId", TokenUtil.shortId()), Resume.class);
        }
        Resume resume = applyUpdate(id, user, new Update().set("shared", enabled));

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
        getResumeById(id, user);
        Map<String, String> result = new HashMap<>();
        Update update = new Update();

        if (thumbnail != null && !thumbnail.isEmpty()) {
            String url = fileUploadService.uploadImage(thumbnail);
            update.set("thumbnailLink", url);
            result.put("thumbnailLink", url);
        }

        if (profileImage != null && !profileImage.isEmpty()) {
            String url = fileUploadService.uploadImage(profileImage);
            update.set("profileInfo.profilePreviewUrl", url);
            result.put("profilePreviewUrl", url);
        }

        if (!result.isEmpty()) {
            applyUpdate(id, user, update);
        }
        return result;
    }

    public void deleteResume(String id, User user) {
        Resume resume = getResumeById(id, user);
        resumeRepository.delete(resume);
        jobMatchRepository.deleteByResumeId(resume.getId());
        versionService.deleteAll(resume.getId());
        // A public page made from it goes offline and waits for another resume
        mongoTemplate.updateFirst(
                Query.query(Criteria.where("_id").is(user.getId()).and("resumeId").is(resume.getId())),
                new Update().set("published", false).unset("resumeId"), Portfolio.class);
        log.info("Deleted resume {}", id);
    }

    private Query ownedBy(String id, User user) {
        return Query.query(Criteria.where("_id").is(id).and("userId").is(user.getId()));
    }

    /** Changes only the given fields and returns the resume as it is now stored. */
    private Resume applyUpdate(String id, User user, Update update) {
        update.set("updatedAt", Instant.now());
        Resume saved = mongoTemplate.findAndModify(ownedBy(id, user), update,
                FindAndModifyOptions.options().returnNew(true), Resume.class);
        if (saved == null) {
            throw new NotFoundException("Resume not found"); // deleted in the meantime
        }
        return saved;
    }

    private static void setOrRemove(Update update, String field, Object value) {
        if (value == null) {
            update.unset(field);
        } else {
            update.set(field, value);
        }
    }

    public void checkLimit(User user) {
        if (resumeRepository.countByUserId(user.getId()) >= MAX_RESUMES_PER_USER) {
            throw new BadRequestException("You can have up to " + MAX_RESUMES_PER_USER + " resumes");
        }
    }
}
