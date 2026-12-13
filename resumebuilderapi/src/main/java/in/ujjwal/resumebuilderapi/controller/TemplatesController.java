package in.ujjwal.resumebuilderapi.controller;

import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.service.TemplatesService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

// Templates (which ones the user can use)
@RestController
@RequestMapping("/api/templates")
@RequiredArgsConstructor
public class TemplatesController {

    private final TemplatesService templatesService;

    @GetMapping
    public ResponseEntity<Map<String, Object>> getTemplates(@AuthenticationPrincipal User user) {
        return ResponseEntity.ok(templatesService.getTemplates(user));
    }
}
