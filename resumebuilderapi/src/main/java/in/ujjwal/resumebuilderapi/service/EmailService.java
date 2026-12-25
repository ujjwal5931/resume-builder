package in.ujjwal.resumebuilderapi.service;

import in.ujjwal.resumebuilderapi.exception.ServiceUnavailableException;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.AddressException;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class EmailService {

    private final JavaMailSender mailSender;
    private final BrevoApiClient brevoApi;

    @Value("${app.mail.from}")
    private String fromEmail;

    @Value("${spring.mail.username:}")
    private String mailUsername;

    @Value("${app.frontend.url}")
    private String frontendUrl;

    /** True when email can be sent: either the Brevo web API key or SMTP details are set. */
    public boolean isConfigured() {
        return brevoApi.isEnabled() || (mailUsername != null && !mailUsername.isBlank());
    }

    // ---------------------------------------------------------------
    // Ready-made emails
    // ---------------------------------------------------------------

    public void sendVerificationEmail(String to, String name, String link) {
        String html = buildTemplate(
                "Verify your email",
                "Hi " + escape(name) + ",<br><br>Thanks for signing up for Resume Builder. "
                        + "Please confirm your email address to activate your account.",
                "Verify Email", link,
                "This link expires in 24 hours. If you didn't create an account, you can ignore this email.");
        sendHtmlEmail(to, "Verify your email - Resume Builder", html);
    }

    public void sendWelcomeEmail(String to, String name) {
        String html = buildTemplate(
                "Welcome to Resume Builder!",
                "Hi " + escape(name) + ",<br><br>Your email is verified and your account is ready. "
                        + "Create your first resume, pick a template and download it as a PDF.",
                "Open Dashboard", frontendUrl + "/dashboard",
                "Happy job hunting!");
        sendHtmlEmail(to, "Welcome to Resume Builder", html);
    }

    public void sendPasswordResetEmail(String to, String name, String link, int minutesValid) {
        String html = buildTemplate(
                "Reset your password",
                "Hi " + escape(name) + ",<br><br>We received a request to reset your Resume Builder password. "
                        + "Click the button below to choose a new one.",
                "Reset Password", link,
                "This link works once and expires in " + minutesValid + " minutes. "
                        + "If you didn't ask for this, you can ignore this email - your password won't change.");
        sendHtmlEmail(to, "Reset your password - Resume Builder", html);
    }

    public void sendPasswordChangedEmail(String to, String name) {
        String html = buildTemplate(
                "Your password was changed",
                "Hi " + escape(name) + ",<br><br>The password for your Resume Builder account was just changed, "
                        + "and you were signed out on your other devices.",
                "Log in", frontendUrl + "/login",
                "If this wasn't you, reset your password right away using \"Forgot password\" on the login page.");
        sendHtmlEmail(to, "Your password was changed - Resume Builder", html);
    }

    public void sendPaymentSuccessEmail(String to, String name, String paymentId, String orderId, int amountPaise) {
        String amount = String.format("₹%.2f", amountPaise / 100.0);
        String details = "<table style='margin-top:12px;font-size:14px;color:#374151'>"
                + row("Plan", "Premium (all templates)")
                + row("Amount", amount)
                + row("Payment ID", escape(paymentId))
                + row("Order ID", escape(orderId))
                + "</table>";
        String html = buildTemplate(
                "Payment successful 🎉",
                "Hi " + escape(name) + ",<br><br>Thank you! Your payment was received and your account is now "
                        + "<b>Premium</b>. All templates are unlocked." + details,
                "Start Building", frontendUrl + "/dashboard",
                "Keep this email as your receipt.");
        sendHtmlEmail(to, "Payment receipt - Resume Builder Premium", html);
    }

    // ---------------------------------------------------------------
    // Low-level senders
    // ---------------------------------------------------------------

    /** Sends a simple HTML email. */
    public void sendHtmlEmail(String to, String subject, String htmlBody) {
        checkConfigured();
        if (brevoApi.isEnabled()) {
            sendWithBrevoApi(to, subject, htmlBody, null, null, null);
            return;
        }
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, "UTF-8");
            helper.setFrom(fromEmail);
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(htmlBody, true);
            mailSender.send(message);
            log.info("Email sent to {} with subject '{}'", to, subject);
        } catch (MessagingException | MailException e) {
            log.error("Failed to send email to {}: {}", to, e.getMessage());
            throw new ServiceUnavailableException("The email could not be sent. Please try again later.");
        }
    }

    /** Sends an email with one file attached (used for "email my resume"). */
    public void sendEmailWithAttachment(String to, String subject, String body,
                                        byte[] attachment, String fileName, String senderName) {
        checkConfigured();
        String html = buildTemplate(
                "Resume from " + escape(senderName),
                escape(body).replace("\n", "<br>"),
                null, null,
                "The resume is attached as a PDF. Sent with Resume Builder.");
        if (brevoApi.isEnabled()) {
            sendWithBrevoApi(to, subject, html, body, attachment, fileName);
            return;
        }
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(fromEmail);
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(body, html);
            helper.addAttachment(fileName, new ByteArrayResource(attachment), "application/pdf");
            mailSender.send(message);
            log.info("Email with attachment sent to {}", to);
        } catch (MessagingException | MailException e) {
            log.error("Failed to send email with attachment to {}: {}", to, e.getMessage());
            throw new ServiceUnavailableException("The email could not be sent. Please try again later.");
        }
    }

    // ---------------------------------------------------------------
    // helpers
    // ---------------------------------------------------------------

    /**
     * Sends through Brevo's web API (HTTPS, port 443).
     * Hosting providers such as Render's free plan block the SMTP ports, but normal HTTPS always works.
     */
    private void sendWithBrevoApi(String to, String subject, String html, String text,
                                  byte[] attachment, String fileName) {
        Map<String, Object> sender = new HashMap<>();
        try {
            InternetAddress from = new InternetAddress(fromEmail, true);
            sender.put("email", from.getAddress());
            if (from.getPersonal() != null) {
                sender.put("name", from.getPersonal());
            }
        } catch (AddressException e) {
            log.error("MAIL_FROM is not a valid email address");
            throw new ServiceUnavailableException("Email is not set up on the server");
        }

        Map<String, Object> payload = new HashMap<>();
        payload.put("sender", sender);
        payload.put("to", List.of(Map.of("email", to)));
        payload.put("subject", subject);
        payload.put("htmlContent", html);
        if (text != null) {
            payload.put("textContent", text);
        }
        if (attachment != null) {
            List<Map<String, String>> files = new ArrayList<>();
            files.add(Map.of("name", fileName, "content", Base64.getEncoder().encodeToString(attachment)));
            payload.put("attachment", files);
        }
        brevoApi.send(payload);
        log.info("Email sent to {} with subject '{}' (Brevo API)", to, subject);
    }

    private void checkConfigured() {
        if (!isConfigured()) {
            log.error("Email is not set up: add BREVO_API_KEY, or MAIL_USERNAME / MAIL_PASSWORD");
            throw new ServiceUnavailableException("Email is not set up on the server");
        }
    }

    private String escape(String text) {
        return text == null ? "" : HtmlUtils.htmlEscape(text);
    }

    private String row(String label, String value) {
        return "<tr><td style='padding:4px 16px 4px 0;color:#6b7280'>" + label + "</td>"
                + "<td style='padding:4px 0;font-weight:600'>" + value + "</td></tr>";
    }

    /** One simple, consistent HTML layout for every email. */
    private String buildTemplate(String heading, String bodyHtml, String buttonText, String buttonUrl, String footer) {
        String button = "";
        if (buttonText != null && buttonUrl != null) {
            button = "<p style='margin:28px 0'><a href='" + buttonUrl + "' style='background:#7c3aed;color:#ffffff;"
                    + "padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block'>"
                    + buttonText + "</a></p>"
                    + "<p style='font-size:12px;color:#6b7280'>Or open this link: <a href='" + buttonUrl + "' style='color:#7c3aed'>"
                    + buttonUrl + "</a></p>";
        }
        return "<div style='background:#f5f3ff;padding:32px 12px;font-family:Arial,Helvetica,sans-serif'>"
                + "<div style='max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;padding:32px;"
                + "border:1px solid #ede9fe'>"
                + "<p style='font-size:16px;font-weight:700;color:#7c3aed;margin:0 0 20px'>📄 Resume Builder</p>"
                + "<h2 style='margin:0 0 16px;color:#111827'>" + heading + "</h2>"
                + "<div style='font-size:15px;line-height:1.6;color:#374151'>" + bodyHtml + "</div>"
                + button
                + "<hr style='border:none;border-top:1px solid #eee;margin:24px 0'>"
                + "<p style='font-size:12px;color:#9ca3af;margin:0'>" + footer + "</p>"
                + "</div></div>";
    }
}
