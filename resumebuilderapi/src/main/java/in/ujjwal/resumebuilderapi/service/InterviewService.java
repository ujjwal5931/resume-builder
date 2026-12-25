package in.ujjwal.resumebuilderapi.service;

import tools.jackson.databind.JsonNode;
import in.ujjwal.resumebuilderapi.document.InterviewSession;
import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.dto.AiJobRequest;
import in.ujjwal.resumebuilderapi.exception.BadRequestException;
import in.ujjwal.resumebuilderapi.exception.NotFoundException;
import in.ujjwal.resumebuilderapi.repository.InterviewSessionRepository;
import in.ujjwal.resumebuilderapi.util.ResumeSanitizer;
import in.ujjwal.resumebuilderapi.util.ResumeText;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;

/** Interview practice: questions for one job, and feedback on the answers the user types. */
@Service
public class InterviewService {

    public static final int MAX_SESSIONS = 20;
    private static final int MAX_QUESTIONS = 8;

    private final ResumeService resumeService;
    private final InterviewSessionRepository repository;
    private final AiTaskService aiTaskService;
    private final MongoTemplate mongoTemplate;
    private final AiTaskService.Task ask;
    private final AiTaskService.Task review;

    public InterviewService(ResumeService resumeService, InterviewSessionRepository repository,
                            AiTaskService aiTaskService, MongoTemplate mongoTemplate) {
        this.resumeService = resumeService;
        this.repository = repository;
        this.aiTaskService = aiTaskService;
        this.mongoTemplate = mongoTemplate;
        this.ask = aiTaskService.load("interview-questions-v1", 2500);
        this.review = aiTaskService.load("interview-feedback-v1", 1500);
    }

    public List<InterviewSession> list(User user) {
        return repository.findByUserIdOrderByCreatedAtDesc(user.getId());
    }

    public InterviewSession create(AiJobRequest request, User user) {
        Resume stored = resumeService.getResumeById(request.getResumeId(), user);
        if (repository.countByUserId(user.getId()) >= MAX_SESSIONS) {
            throw new BadRequestException("You can keep up to " + MAX_SESSIONS + " practice sets. Delete one first.");
        }
        ResumeText resume = ResumeText.of(stored, YearMonth.now(ZoneOffset.UTC));
        String input = "<resume>\n" + resume.full() + "\n</resume>\n\n<job>\n"
                + ResumeText.redact(request.getJobDescription()) + "\n</job>";
        return aiTaskService.run(ask, input, user, answer -> {
            List<InterviewSession.Question> questions = new ArrayList<>();
            for (JsonNode q : answer.path("questions")) {
                String text = ResumeSanitizer.text(q.path("question").asString(""), 500);
                if (!text.isEmpty() && questions.size() < MAX_QUESTIONS) {
                    questions.add(new InterviewSession.Question(q.path("kind").asString(""), text,
                            ResumeSanitizer.text(q.path("tip").asString(""), 500), "", null));
                }
            }
            if (questions.isEmpty()) {
                throw new BadRequestException("We couldn't find a job in that text. Paste the full job description.");
            }
            String title = ResumeSanitizer.text(answer.path("jobTitle").asString(""), ResumeSanitizer.SHORT);
            return repository.save(InterviewSession.builder().userId(user.getId())
                    .jobTitle(title.isEmpty() || title.equals("null") ? "Interview practice" : title)
                    .nameOnResume(stored.getProfileInfo() == null ? null : stored.getProfileInfo().getFullName())
                    .questions(questions).createdAt(Instant.now()).build());
        });
    }

    public InterviewSession answer(String id, int index, String text, User user) {
        InterviewSession session = get(id, user);
        if (index < 0 || index >= session.getQuestions().size()) {
            throw new BadRequestException("Unknown question");
        }
        InterviewSession.Question question = session.getQuestions().get(index);
        String input = "Job: " + session.getJobTitle() + "\nQuestion: " + question.getQuestion()
                + "\n\n<answer>\n" + withoutNames(text, session.getNameOnResume(), user.getName()) + "\n</answer>";
        InterviewSession.Feedback feedback = aiTaskService.run(review, input, user, answer -> {
            InterviewSession.Feedback f = new InterviewSession.Feedback(
                    texts(answer.path("good")), texts(answer.path("improve")));
            if (f.good().isEmpty() && f.improve().isEmpty()) {
                throw AiTaskService.unusable();
            }
            return f;
        });
        // Only this question, so two answers sent at the same time don't overwrite each other
        mongoTemplate.updateFirst(
                Query.query(Criteria.where("_id").is(id).and("userId").is(user.getId())),
                new Update().set("questions." + index + ".answer", ResumeSanitizer.text(text, ResumeSanitizer.LONG))
                        .set("questions." + index + ".feedback", feedback),
                InterviewSession.class);
        return get(id, user);
    }

    public void delete(String id, User user) {
        repository.delete(get(id, user));
    }

    /** People say "I'm Asha", so each part of a name is removed as well, not only the full name. */
    private static String withoutNames(String text, String... names) {
        String out = ResumeText.redact(text);
        for (String name : names) {
            for (String part : name == null ? new String[0] : name.trim().split("\\s+")) {
                out = ResumeText.redact(out, part);
            }
        }
        return out;
    }

    private static List<String> texts(JsonNode list) {
        List<String> out = new ArrayList<>();
        for (JsonNode n : list) {
            if (!n.asString("").isBlank() && out.size() < 4) {
                out.add(ResumeSanitizer.text(n.asString(""), 600));
            }
        }
        return out;
    }

    /** Someone else's id gives 404, not 403. */
    private InterviewSession get(String id, User user) {
        return repository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new NotFoundException("Practice set not found"));
    }
}
