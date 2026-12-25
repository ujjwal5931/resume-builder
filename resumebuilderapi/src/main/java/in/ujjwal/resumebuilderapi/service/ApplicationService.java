package in.ujjwal.resumebuilderapi.service;

import in.ujjwal.resumebuilderapi.document.JobApplication;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.dto.ApplicationRequest;
import in.ujjwal.resumebuilderapi.exception.BadRequestException;
import in.ujjwal.resumebuilderapi.exception.NotFoundException;
import in.ujjwal.resumebuilderapi.repository.JobApplicationRepository;
import in.ujjwal.resumebuilderapi.util.ResumeSanitizer;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;

/** The job application tracker. */
@Service
@RequiredArgsConstructor
public class ApplicationService {

    public static final int MAX_APPLICATIONS = 300;
    private static final int MAX_HISTORY = 50;

    private final JobApplicationRepository repository;
    private final ResumeService resumeService;

    public List<JobApplication> list(User user) {
        return repository.findByUserIdOrderByUpdatedAtDesc(user.getId());
    }

    public JobApplication create(ApplicationRequest request, User user) {
        if (repository.countByUserId(user.getId()) >= MAX_APPLICATIONS) {
            throw new BadRequestException("You can track up to " + MAX_APPLICATIONS + " applications. Delete one first.");
        }
        JobApplication application = JobApplication.builder().userId(user.getId())
                .history(new ArrayList<>()).createdAt(Instant.now()).build();
        return save(application, request, user);
    }

    public JobApplication update(String id, ApplicationRequest request, User user) {
        return save(get(id, user), request, user);
    }

    public void delete(String id, User user) {
        repository.delete(get(id, user));
    }

    private JobApplication save(JobApplication a, ApplicationRequest r, User user) {
        String resumeId = ResumeSanitizer.text(r.resumeId(), 40);
        if (!resumeId.isEmpty() && !resumeId.equals(a.getResumeId())) {
            resumeService.getResumeById(resumeId, user); // 404 if it isn't theirs
        }
        a.setCompany(ResumeSanitizer.text(r.company(), ResumeSanitizer.SHORT));
        a.setTitle(ResumeSanitizer.text(r.title(), ResumeSanitizer.SHORT));
        a.setUrl(ResumeSanitizer.url(r.url(), 1000));
        a.setLocation(ResumeSanitizer.text(r.location(), ResumeSanitizer.SHORT));
        a.setSalary(ResumeSanitizer.text(r.salary(), ResumeSanitizer.SHORT));
        a.setResumeId(resumeId);
        a.setAppliedOn(date(r.appliedOn()));
        a.setFollowUpOn(date(r.followUpOn()));
        a.setNotes(ResumeSanitizer.text(r.notes(), ResumeSanitizer.LONG));
        if (!r.status().equals(a.getStatus())) {
            a.setStatus(r.status());
            if (a.getHistory().size() >= MAX_HISTORY) {
                a.getHistory().remove(0);
            }
            a.getHistory().add(new JobApplication.StatusChange(r.status(), Instant.now()));
        }
        a.setUpdatedAt(Instant.now());
        return repository.save(a);
    }

    private static String date(String value) {
        String v = ResumeSanitizer.text(value, 10);
        if (v.isEmpty()) {
            return "";
        }
        try {
            return LocalDate.parse(v).toString();
        } catch (DateTimeParseException e) {
            throw new BadRequestException("Dates must look like 2026-12-25");
        }
    }

    /** Someone else's id gives 404, not 403. */
    private JobApplication get(String id, User user) {
        return repository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new NotFoundException("Application not found"));
    }
}
