package in.ujjwal.resumebuilderapi.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.document.ResumeVersion;
import in.ujjwal.resumebuilderapi.exception.NotFoundException;
import in.ujjwal.resumebuilderapi.repository.ResumeVersionRepository;
import in.ujjwal.resumebuilderapi.util.TokenUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Keeps older copies of a resume. Callers check first that the resume belongs to the user. */
@Service
@RequiredArgsConstructor
public class ResumeVersionService {

    public static final int MAX_VERSIONS = 20;

    /** An edit after this long starts a new sitting, and the resume is copied before it changes. */
    private static final Duration NEW_SITTING = Duration.ofMinutes(30);

    private static final List<String> CONTENT = List.of("title", "template", "profileInfo", "contactInfo",
            "workExperience", "education", "skills", "projects", "certifications", "languages", "interests",
            "sectionOrder");

    private final ResumeVersionRepository repository;
    private final ObjectMapper mapper;

    public List<ResumeVersion> list(Resume resume) {
        return repository.findByResumeIdAndUserIdOrderByCreatedAtDesc(resume.getId(), resume.getUserId());
    }

    /** Copies the resume as it is now, unless the newest copy is already the same. */
    public void save(Resume resume, String reason) {
        Map<String, Object> content = mapper.convertValue(resume, new TypeReference<>() { });
        content.keySet().retainAll(CONTENT);
        String hash = hash(content);
        Optional<ResumeVersion> newest = repository.findFirstByResumeIdOrderByCreatedAtDesc(resume.getId());
        if (newest.isPresent() && hash.equals(newest.get().getContentHash())) {
            return;
        }
        repository.save(ResumeVersion.builder().userId(resume.getUserId()).resumeId(resume.getId())
                .reason(reason).content(content).contentHash(hash).createdAt(Instant.now()).build());
        List<ResumeVersion> all = list(resume);
        if (all.size() > MAX_VERSIONS) {
            repository.deleteAll(all.subList(MAX_VERSIONS, all.size()));
        }
    }

    /** Called before an edit is saved. */
    public void saveBeforeNewSitting(Resume before) {
        Instant last = before.getUpdatedAt();
        if (last != null && last.isBefore(Instant.now().minus(NEW_SITTING))) {
            save(before, "Before you edited");
        }
    }

    public Resume content(Resume resume, String versionId) {
        ResumeVersion version = repository.findByIdAndResumeIdAndUserId(versionId, resume.getId(), resume.getUserId())
                .orElseThrow(() -> new NotFoundException("That copy no longer exists"));
        return mapper.convertValue(version.getContent(), Resume.class);
    }

    public void deleteAll(String resumeId) {
        repository.deleteByResumeId(resumeId);
    }

    private String hash(Map<String, Object> content) {
        try {
            return TokenUtil.sha256(mapper.writeValueAsString(content));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Could not read the resume", e);
        }
    }
}
