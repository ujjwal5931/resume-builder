package in.ujjwal.resumebuilderapi.controller;

import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.dto.PortfolioSettings;
import in.ujjwal.resumebuilderapi.service.PortfolioService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** The owner's side of the public page. Visitors use PublicController. */
@RestController
@RequestMapping("/api/portfolio")
@RequiredArgsConstructor
public class PortfolioController {

    private final PortfolioService service;

    @GetMapping
    public ResponseEntity<PortfolioSettings> get(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(service.get(user));
    }

    @PutMapping
    public ResponseEntity<PortfolioSettings> save(@Valid @RequestBody PortfolioSettings settings,
                                                  @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(service.save(settings, user));
    }
}
