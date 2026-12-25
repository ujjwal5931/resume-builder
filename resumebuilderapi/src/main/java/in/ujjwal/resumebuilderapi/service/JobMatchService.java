package in.ujjwal.resumebuilderapi.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.ujjwal.resumebuilderapi.document.JobMatch;
import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.dto.JobMatchRequest;
import in.ujjwal.resumebuilderapi.dto.JobMatchResult;
import in.ujjwal.resumebuilderapi.exception.BadRequestException;
import in.ujjwal.resumebuilderapi.exception.ServiceUnavailableException;
import in.ujjwal.resumebuilderapi.repository.JobMatchRepository;
import in.ujjwal.resumebuilderapi.util.JobMatchScorer;
import in.ujjwal.resumebuilderapi.util.ResumeText;
import in.ujjwal.resumebuilderapi.util.TokenUtil;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneOffset;
import java.util.Optional;

/** Compares a resume with a job description. The AI reads both; JobMatchScorer checks it and scores. */
@Service
@Slf4j
public class JobMatchService {

    /** Change this when the prompt or the scoring changes, so old saved results are not reused. */
    private static final String VERSION = "job-match-v1";
    private static final int MAX_ANSWER_TOKENS = 3000;

    private final ResumeService resumeService;
    private final AiClient aiClient;
    private final AiUsageService usageService;
    private final JobMatchRepository repository;
    private final String prompt;
    private final JsonNode schema;

    public JobMatchService(ResumeService resumeService, AiClient aiClient, AiUsageService usageService,
                           JobMatchRepository repository, ObjectMapper mapper) throws IOException {
        this.resumeService = resumeService;
        this.aiClient = aiClient;
        this.usageService = usageService;
        this.repository = repository;
        this.prompt = new ClassPathResource("prompts/" + VERSION + ".txt").getContentAsString(StandardCharsets.UTF_8);
        this.schema = mapper.readTree(new ClassPathResource("prompts/" + VERSION + ".schema.json")
                .getContentAsString(StandardCharsets.UTF_8));
    }

    public JobMatchResult match(JobMatchRequest request, User user) {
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
        LocalDate day = usageService.reserve(user);
        long start = System.currentTimeMillis();
        boolean answered = false;
        boolean done = false;
        try {
            AiClient.Reply reply = aiClient.askForJson(prompt,
                    "<resume>\n" + resume.full() + "\n</resume>\n\n<job>\n" + job + "\n</job>",
                    "job_match", schema, MAX_ANSWER_TOKENS);
            answered = true;
            usageService.addTokens(day, user, reply.tokens());
            log.info("AI job match: user {}, model {}, {} tokens, {} ms, usable {}", user.getId(), aiClient.model(),
                    reply.tokens(), System.currentTimeMillis() - start, reply.json() != null);
            if (reply.json() == null) {
                throw new ServiceUnavailableException("The AI gave an answer we can't use. Please try again.");
            }
            JobMatchResult result = JobMatchScorer.score(reply.json(), resume, job);
            if (result == null) {
                throw new BadRequestException("We couldn't find any requirements in that text. "
                        + "Paste the full job description.");
            }
            done = true;
            return result;
        } finally {
            if (!done) {
                usageService.giveBackToUser(day, user);
            }
            if (!answered) {
                usageService.giveBackToSite(day);
            }
        }
    }
}
