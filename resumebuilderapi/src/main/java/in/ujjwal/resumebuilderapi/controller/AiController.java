package in.ujjwal.resumebuilderapi.controller;

import in.ujjwal.resumebuilderapi.document.InterviewSession;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.dto.AiAllowance;
import in.ujjwal.resumebuilderapi.dto.AiJobRequest;
import in.ujjwal.resumebuilderapi.dto.ImproveRequest;
import in.ujjwal.resumebuilderapi.dto.JobMatchResult;
import in.ujjwal.resumebuilderapi.security.RateLimiter;
import in.ujjwal.resumebuilderapi.exception.BadRequestException;
import in.ujjwal.resumebuilderapi.service.AiUsageService;
import in.ujjwal.resumebuilderapi.service.ImportService;
import in.ujjwal.resumebuilderapi.service.InterviewService;
import in.ujjwal.resumebuilderapi.service.JobMatchService;
import in.ujjwal.resumebuilderapi.service.WritingService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

/** Everything that can use the AI. Each answer also says how much of today's allowance is used. */
@RestController
@RequestMapping("/api/ai")
@RequiredArgsConstructor
public class AiController {

    private final JobMatchService jobMatchService;
    private final WritingService writingService;
    private final InterviewService interviewService;
    private final ImportService importService;
    private final AiUsageService usageService;
    private final RateLimiter rateLimiter;

    public record JobMatchResponse(JobMatchResult match, AiAllowance allowance) {
    }

    public record ImproveResponse(List<WritingService.Suggestion> suggestions, AiAllowance allowance) {
    }

    public record LetterResponse(WritingService.Draft draft, AiAllowance allowance) {
    }

    public record InterviewResponse(InterviewSession session, AiAllowance allowance) {
    }

    /** notes: what the user should check, in plain words */
    public record ImportResponse(String resumeId, List<String> notes, AiAllowance allowance) {
    }

    public record AnswerRequest(
            @NotBlank(message = "Write your answer first")
            @Size(min = 20, max = 3000, message = "The answer must be 20 to 3,000 characters") String answer,
            @AssertTrue(message = "Please agree to send the text to the AI first") boolean consent) {
    }

    @GetMapping("/allowance")
    public ResponseEntity<AiAllowance> allowance(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(usageService.allowance(user));
    }

    @PostMapping("/job-match")
    public ResponseEntity<JobMatchResponse> jobMatch(@Valid @RequestBody AiJobRequest request,
                                                     @AuthenticationPrincipal User user) {
        checkRate(user);
        JobMatchResult match = jobMatchService.match(request, user);
        return ResponseEntity.ok(new JobMatchResponse(match, usageService.allowance(user)));
    }

    /** Better wording for one text. Nothing is saved. */
    @PostMapping("/improve")
    public ResponseEntity<ImproveResponse> improve(@Valid @RequestBody ImproveRequest request,
                                                   @AuthenticationPrincipal User user) {
        checkRate(user);
        List<WritingService.Suggestion> suggestions = writingService.improve(request, user);
        return ResponseEntity.ok(new ImproveResponse(suggestions, usageService.allowance(user)));
    }

    @PostMapping("/cover-letter")
    public ResponseEntity<LetterResponse> coverLetter(@Valid @RequestBody AiJobRequest request,
                                                      @AuthenticationPrincipal User user) {
        checkRate(user);
        WritingService.Draft draft = writingService.coverLetter(request, user);
        return ResponseEntity.ok(new LetterResponse(draft, usageService.allowance(user)));
    }

    /** Makes a new resume from a PDF or Word file. The file itself is not stored. */
    @PostMapping(value = "/import", consumes = "multipart/form-data")
    public ResponseEntity<ImportResponse> importFile(@RequestParam("file") MultipartFile file,
                                                     @RequestParam("consent") boolean consent,
                                                     @AuthenticationPrincipal User user) {
        if (!consent) {
            throw new BadRequestException("Please agree to send the text to the AI first");
        }
        checkRate(user);
        ImportService.Result result = importService.importFile(file, user);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(new ImportResponse(result.resumeId(), result.notes(), usageService.allowance(user)));
    }

    @GetMapping("/interviews")
    public ResponseEntity<List<InterviewSession>> interviews(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(interviewService.list(user));
    }

    @PostMapping("/interviews")
    public ResponseEntity<InterviewResponse> createInterview(@Valid @RequestBody AiJobRequest request,
                                                             @AuthenticationPrincipal User user) {
        checkRate(user);
        InterviewSession session = interviewService.create(request, user);
        return ResponseEntity.ok(new InterviewResponse(session, usageService.allowance(user)));
    }

    @PostMapping("/interviews/{id}/answers/{index}")
    public ResponseEntity<InterviewResponse> answer(@PathVariable String id, @PathVariable int index,
                                                    @Valid @RequestBody AnswerRequest request,
                                                    @AuthenticationPrincipal User user) {
        checkRate(user);
        InterviewSession session = interviewService.answer(id, index, request.answer(), user);
        return ResponseEntity.ok(new InterviewResponse(session, usageService.allowance(user)));
    }

    @DeleteMapping("/interviews/{id}")
    public ResponseEntity<Map<String, String>> deleteInterview(@PathVariable String id,
                                                               @AuthenticationPrincipal User user) {
        interviewService.delete(id, user);
        return ResponseEntity.ok(Map.of("message", "Practice set deleted"));
    }

    /** Failed tries are not counted in the daily limit, so this stops endless retries. */
    private void checkRate(User user) {
        rateLimiter.check("ai:" + user.getId(), 20, 3600);
    }
}
