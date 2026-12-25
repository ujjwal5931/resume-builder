package in.ujjwal.resumebuilderapi.service;

import tools.jackson.databind.JsonNode;
import in.ujjwal.resumebuilderapi.document.CoverLetter;
import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.dto.AiJobRequest;
import in.ujjwal.resumebuilderapi.dto.ImproveRequest;
import in.ujjwal.resumebuilderapi.exception.BadRequestException;
import in.ujjwal.resumebuilderapi.util.NewClaims;
import in.ujjwal.resumebuilderapi.util.ResumeText;
import org.springframework.stereotype.Service;

import java.time.YearMonth;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;

/** Suggests better wording and drafts cover letters. It never changes the resume. */
@Service
public class WritingService {

    public record Suggestion(String text, List<String> warnings) {
    }

    public record Draft(CoverLetter letter, List<String> warnings) {
    }

    private final ResumeService resumeService;
    private final CoverLetterService coverLetterService;
    private final AiTaskService aiTaskService;
    private final AiTaskService.Task improve;
    private final AiTaskService.Task letter;

    public WritingService(ResumeService resumeService, CoverLetterService coverLetterService,
                          AiTaskService aiTaskService) {
        this.resumeService = resumeService;
        this.coverLetterService = coverLetterService;
        this.aiTaskService = aiTaskService;
        this.improve = aiTaskService.load("improve-text-v1", 2000);
        this.letter = aiTaskService.load("cover-letter-v1", 2000);
    }

    public List<Suggestion> improve(ImproveRequest request, User user) {
        Resume resume = resumeService.getResumeById(request.getResumeId(), user);
        String name = fullName(resume);
        String text = ResumeText.redact(request.getText(), name);
        String role = resume.getProfileInfo() == null ? ""
                : ResumeText.redact(resume.getProfileInfo().getDesignation(), name);
        String input = "Part of the resume: " + request.getSection().label() + "\nRole wanted: " + role
                + "\n\n<text>\n" + text + "\n</text>";
        return aiTaskService.run(improve, input, user, answer -> {
            List<Suggestion> list = new ArrayList<>();
            for (JsonNode s : answer.path("suggestions")) {
                String better = s.path("text").asString("").trim();
                if (!better.isEmpty() && better.length() <= ImproveRequest.MAX_CHARS && !better.equals(text)
                        && list.size() < 2) {
                    list.add(new Suggestion(better, NewClaims.warnings(better, text)));
                }
            }
            if (list.isEmpty()) {
                throw AiTaskService.unusable();
            }
            return list;
        });
    }

    public Draft coverLetter(AiJobRequest request, User user) {
        Resume stored = resumeService.getResumeById(request.getResumeId(), user);
        coverLetterService.checkLimit(user); // before the AI is used
        ResumeText resume = ResumeText.of(stored, YearMonth.now(ZoneOffset.UTC));
        if (resume.full().length() < 50) {
            throw new BadRequestException("Fill in more of your resume first, so there is something to write about");
        }
        String job = ResumeText.redact(request.getJobDescription());
        String input = "<resume>\n" + resume.full() + "\n</resume>\n\n<job>\n" + job + "\n</job>";
        return aiTaskService.run(letter, input, user, answer -> {
            List<String> paragraphs = new ArrayList<>();
            for (JsonNode p : answer.path("paragraphs")) {
                if (!p.asString("").isBlank()) {
                    paragraphs.add(p.asString("").trim());
                }
            }
            if (paragraphs.isEmpty()) {
                throw new BadRequestException("We couldn't find a job in that text. Paste the full job description.");
            }
            String text = String.join("\n\n", paragraphs);
            String jobTitle = answer.path("jobTitle").asString("").trim();
            String body = "Dear Hiring Team,\n\n" + text + "\n\nSincerely,\n" + fullName(stored);
            CoverLetter saved = coverLetterService.create(
                    jobTitle.isEmpty() || jobTitle.equals("null") ? "Cover letter" : jobTitle, body, user);
            return new Draft(saved, NewClaims.warnings(text, resume.full() + "\n" + job));
        });
    }

    private static String fullName(Resume resume) {
        String name = resume.getProfileInfo() == null ? null : resume.getProfileInfo().getFullName();
        return name == null ? "" : name.trim();
    }
}
