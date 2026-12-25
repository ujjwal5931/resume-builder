package in.ujjwal.resumebuilderapi.service;

import in.ujjwal.resumebuilderapi.document.JobMatch;
import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.dto.AiJobRequest;
import in.ujjwal.resumebuilderapi.dto.JobMatchResult;
import in.ujjwal.resumebuilderapi.exception.BadRequestException;
import in.ujjwal.resumebuilderapi.exception.ServiceUnavailableException;
import in.ujjwal.resumebuilderapi.repository.JobMatchRepository;
import in.ujjwal.resumebuilderapi.util.JobMatchScorer;
import in.ujjwal.resumebuilderapi.util.ResumeText;
import in.ujjwal.resumebuilderapi.util.TokenUtil;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.util.Optional;

/** Compares a resume with a job description. The AI reads both; JobMatchScorer checks it and scores. */
@Service
public class JobMatchService {

    /** Change this when the prompt or the scoring changes, so old saved results are not reused. */
    private static final String VERSION = "job-match-v1";
    private static final int MAX_ANSWER_TOKENS = 3000;

    private final ResumeService resumeService;
    private final AiClient aiClient;
    private final JobMatchRepository repository;
    private final AiTaskService aiTaskService;
    private final AiTaskService.Task task;

    public JobMatchService(ResumeService resumeService, AiClient aiClient, AiTaskService aiTaskService,
                           JobMatchRepository repository) {
        this.resumeService = resumeService;
        this.aiClient = aiClient;
        this.aiTaskService = aiTaskService;
        this.repository = repository;
        this.task = aiTaskService.load(VERSION, MAX_ANSWER_TOKENS);
    }

    public JobMatchResult match(AiJobRequest request, User user) {
        Resume stored = resumeService.getResumeById(request.getResumeId(), user);
        String resumeId = stored.getId();
        ResumeText resume = ResumeText.of(stored, YearMonth.now(ZoneOffset.UTC));
        String job = ResumeText.redact(request.getJobDescription());
        if (resume.full().length() < 50) {
            throw new BadRequestException("Fill in more of your resume first, so there is something to compare");
        }
        if (!aiClient.isEnabled()) {
            throw new ServiceUnavailableException("The AI is not available right now. Please try again later.");
        }

        String hash = TokenUtil.sha256(String.join("\n--\n", VERSION, aiClient.model(), resumeId,
                String.valueOf(resume.months()), resume.full(), resume.work(), job));
        Optional<JobMatch> saved = repository.findFirstByUserIdAndInputHash(user.getId(), hash);
        if (saved.isPresent()) {
            return saved.get().getResult();
        }

        JobMatchResult result = askAi(resume, job, user);
        repository.save(JobMatch.builder().userId(user.getId()).resumeId(resumeId).inputHash(hash)
                .result(result).createdAt(Instant.now()).build());
        return result;
    }

    private JobMatchResult askAi(ResumeText resume, String job, User user) {
        String input = "<resume>\n" + resume.full() + "\n</resume>\n\n<job>\n" + job + "\n</job>";
        return aiTaskService.run(task, input, user, answer -> {
            JobMatchResult result = JobMatchScorer.score(answer, resume, job);
            if (result == null) {
                throw new BadRequestException("We couldn't find any requirements in that text. "
                        + "Paste the full job description.");
            }
            return result;
        });
    }
}
