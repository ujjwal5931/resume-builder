package in.ujjwal.resumebuilderapi.controller;

import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.dto.AiAllowance;
import in.ujjwal.resumebuilderapi.dto.JobMatchRequest;
import in.ujjwal.resumebuilderapi.dto.JobMatchResult;
import in.ujjwal.resumebuilderapi.security.RateLimiter;
import in.ujjwal.resumebuilderapi.service.AiUsageService;
import in.ujjwal.resumebuilderapi.service.JobMatchService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/ai")
@RequiredArgsConstructor
public class AiController {

    private final JobMatchService jobMatchService;
    private final AiUsageService usageService;
    private final RateLimiter rateLimiter;

    public record JobMatchResponse(JobMatchResult match, AiAllowance allowance) {
    }

    @GetMapping("/allowance")
    public ResponseEntity<AiAllowance> allowance(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(usageService.allowance(user));
    }

    @PostMapping("/job-match")
    public ResponseEntity<JobMatchResponse> jobMatch(@Valid @RequestBody JobMatchRequest request,
                                                     @AuthenticationPrincipal User user) {
        // Failed tries are not counted in the daily limit, so this stops endless retries
        rateLimiter.check("ai:" + user.getId(), 20, 3600);
        JobMatchResult match = jobMatchService.match(request, user);
        return ResponseEntity.ok(new JobMatchResponse(match, usageService.allowance(user)));
    }
}
