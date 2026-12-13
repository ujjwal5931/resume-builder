package in.ujjwal.resumebuilderapi.controller;

import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.dto.CreateResumeRequest;
import in.ujjwal.resumebuilderapi.service.ResumeService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

// Build resume (CRUD) + duplicate + public sharing
@RestController
@RequestMapping("/api/resumes")
@RequiredArgsConstructor
public class ResumeController {

    private final ResumeService resumeService;

    @PostMapping
    public ResponseEntity<Resume> create(@Valid @RequestBody CreateResumeRequest request,
                                         @AuthenticationPrincipal User user) {
        return ResponseEntity.status(HttpStatus.CREATED).body(resumeService.createResume(request, user));
    }

    @GetMapping
    public ResponseEntity<List<Resume>> getAll(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(resumeService.getUserResumes(user));
    }

    @GetMapping("/{id}")
    public ResponseEntity<Resume> getOne(@PathVariable String id, @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(resumeService.getResumeById(id, user));
    }

    @PutMapping("/{id}")
    public ResponseEntity<Resume> update(@PathVariable String id, @RequestBody Resume resume,
                                         @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(resumeService.updateResume(id, resume, user));
    }

    @PostMapping("/{id}/duplicate")
    public ResponseEntity<Resume> duplicate(@PathVariable String id, @AuthenticationPrincipal User user) {
        return ResponseEntity.status(HttpStatus.CREATED).body(resumeService.duplicateResume(id, user));
    }

    /** Body: { "enabled": true } to turn the public link on, false to turn it off. */
    @PutMapping("/{id}/share")
    public ResponseEntity<Map<String, Object>> share(@PathVariable String id, @RequestBody Map<String, Boolean> body,
                                                     @AuthenticationPrincipal User user) {
        boolean enabled = Boolean.TRUE.equals(body.get("enabled"));
        return ResponseEntity.ok(resumeService.setSharing(id, enabled, user));
    }

    @PutMapping(value = "/{id}/upload-images", consumes = "multipart/form-data")
    public ResponseEntity<Map<String, String>> uploadImages(
            @PathVariable String id,
            @RequestParam(value = "thumbnail", required = false) MultipartFile thumbnail,
            @RequestParam(value = "profileImage", required = false) MultipartFile profileImage,
            @AuthenticationPrincipal User user) {
        return ResponseEntity.ok(resumeService.uploadResumeImages(id, thumbnail, profileImage, user));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, String>> delete(@PathVariable String id, @AuthenticationPrincipal User user) {
        resumeService.deleteResume(id, user);
        return ResponseEntity.ok(Map.of("message", "Resume deleted"));
    }
}
