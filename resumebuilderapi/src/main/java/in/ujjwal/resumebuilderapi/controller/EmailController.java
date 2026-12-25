package in.ujjwal.resumebuilderapi.controller;

import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.exception.BadRequestException;
import in.ujjwal.resumebuilderapi.service.EmailService;
import in.ujjwal.resumebuilderapi.security.RateLimiter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Map;

// Send the resume PDF by email
@RestController
@RequestMapping("/api/email")
@RequiredArgsConstructor
public class EmailController {

    private final EmailService emailService;
    private final RateLimiter rateLimiter;

    @PostMapping(value = "/send-resume", consumes = "multipart/form-data")
    public ResponseEntity<Map<String, String>> sendResume(
            @RequestParam("recipientEmail") String recipientEmail,
            @RequestParam("subject") String subject,
            @RequestParam(value = "message", required = false) String message,
            @RequestParam("pdfFile") MultipartFile pdfFile,
            @AuthenticationPrincipal User user) throws IOException {

        rateLimiter.check("send-resume:" + user.getId(), 10, 3600);
        if (pdfFile.getSize() > 10L * 1024 * 1024) {
            throw new BadRequestException("PDF is too large");
        }
        if (subject == null || subject.isBlank() || subject.length() > 150) {
            throw new BadRequestException("Subject must be 1-150 characters");
        }
        if (message != null && message.length() > 3000) {
            throw new BadRequestException("Message is too long");
        }
        if (pdfFile.isEmpty()) {
            throw new BadRequestException("PDF file is missing");
        }
        if (recipientEmail == null || !recipientEmail.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            throw new BadRequestException("Please enter a valid recipient email");
        }

        String body = (message == null || message.isBlank())
                ? "Please find my resume attached.\n\nRegards,\n" + user.getName()
                : message;

        byte[] pdf = pdfFile.getBytes();
        if (pdf.length < 5 || pdf[0] != '%' || pdf[1] != 'P' || pdf[2] != 'D' || pdf[3] != 'F') {
            throw new BadRequestException("Only PDF files can be sent");
        }
        String fileName = (pdfFile.getOriginalFilename() == null ? "resume" : pdfFile.getOriginalFilename())
                .replaceAll("[^A-Za-z0-9 ._-]", "_");
        if (!fileName.toLowerCase().endsWith(".pdf")) {
            fileName = fileName + ".pdf";
        }
        emailService.sendEmailWithAttachment(recipientEmail, subject, body, pdf, fileName, user.getName());
        return ResponseEntity.ok(Map.of("message", "Resume sent to " + recipientEmail));
    }
}
