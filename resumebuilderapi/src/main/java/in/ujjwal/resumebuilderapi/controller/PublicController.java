package in.ujjwal.resumebuilderapi.controller;

import in.ujjwal.resumebuilderapi.dto.PublicPortfolioResponse;
import in.ujjwal.resumebuilderapi.dto.PublicResumeResponse;
import in.ujjwal.resumebuilderapi.service.PortfolioService;
import in.ujjwal.resumebuilderapi.service.ResumeService;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Endpoints anyone can open without logging in. */
@RestController
@RequestMapping("/api/public")
@RequiredArgsConstructor
public class PublicController {

    private final ResumeService resumeService;
    private final PortfolioService portfolioService;

    /** Used by Render's health check and by the frontend to wake the server up. */
    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "ok");
    }

    @GetMapping("/resumes/{shareId}")
    public ResponseEntity<PublicResumeResponse> getSharedResume(@PathVariable String shareId) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header("X-Robots-Tag", "noindex")
                .body(resumeService.getPublicResume(shareId));
    }

    @GetMapping("/portfolios/{address}")
    public ResponseEntity<PublicPortfolioResponse> getPortfolio(@PathVariable String address) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .header("X-Robots-Tag", "noindex")
                .body(portfolioService.getPublic(address));
    }
}
