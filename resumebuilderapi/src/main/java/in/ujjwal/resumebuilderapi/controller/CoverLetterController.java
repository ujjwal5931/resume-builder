package in.ujjwal.resumebuilderapi.controller;

import in.ujjwal.resumebuilderapi.document.CoverLetter;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.service.CoverLetterService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/cover-letters")
@RequiredArgsConstructor
public class CoverLetterController {

    private final CoverLetterService service;

    public record LetterRequest(
            @Size(max = 120, message = "The name can have up to 120 characters") String title,
            @Size(max = CoverLetterService.MAX_CHARS, message = "The letter can have up to 6,000 characters") String body) {
    }

    @GetMapping
    public ResponseEntity<List<CoverLetter>> list(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(service.list(user));
    }

    @PostMapping
    public ResponseEntity<CoverLetter> create(@Valid @RequestBody LetterRequest request,
                                              @AuthenticationPrincipal User user) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(request.title(), request.body(), user));
    }

    @PutMapping("/{id}")
    public ResponseEntity<CoverLetter> update(@PathVariable String id, @Valid @RequestBody LetterRequest request,
                                              @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(service.update(id, request.title(), request.body(), user));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, String>> delete(@PathVariable String id, @AuthenticationPrincipal User user) {
        service.delete(id, user);
        return ResponseEntity.ok(Map.of("message", "Cover letter deleted"));
    }
}
