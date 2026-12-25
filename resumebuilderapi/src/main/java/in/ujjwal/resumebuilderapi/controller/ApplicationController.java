package in.ujjwal.resumebuilderapi.controller;

import in.ujjwal.resumebuilderapi.document.JobApplication;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.dto.ApplicationRequest;
import in.ujjwal.resumebuilderapi.service.ApplicationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/applications")
@RequiredArgsConstructor
public class ApplicationController {

    private final ApplicationService service;

    @GetMapping
    public ResponseEntity<List<JobApplication>> list(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(service.list(user));
    }

    @PostMapping
    public ResponseEntity<JobApplication> create(@Valid @RequestBody ApplicationRequest request,
                                                 @AuthenticationPrincipal User user) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(request, user));
    }

    @PutMapping("/{id}")
    public ResponseEntity<JobApplication> update(@PathVariable String id, @Valid @RequestBody ApplicationRequest request,
                                                 @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(service.update(id, request, user));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, String>> delete(@PathVariable String id, @AuthenticationPrincipal User user) {
        service.delete(id, user);
        return ResponseEntity.ok(Map.of("message", "Application deleted"));
    }
}
