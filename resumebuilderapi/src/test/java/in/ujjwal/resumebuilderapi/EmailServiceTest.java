package in.ujjwal.resumebuilderapi;

import in.ujjwal.resumebuilderapi.service.BrevoApiClient;
import in.ujjwal.resumebuilderapi.service.EmailService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Base64;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class EmailServiceTest {

    @SuppressWarnings("unchecked")
    private Map<String, Object> captureSend(BrevoApiClient brevo) {
        ArgumentCaptor<Map<String, Object>> captor = ArgumentCaptor.forClass(Map.class);
        verify(brevo).send(captor.capture());
        return captor.getValue();
    }

    private EmailService service(BrevoApiClient brevo, JavaMailSender smtp) {
        EmailService service = new EmailService(smtp, brevo);
        ReflectionTestUtils.setField(service, "fromEmail", "Resume Builder <hello@example.com>");
        ReflectionTestUtils.setField(service, "mailUsername", "");
        ReflectionTestUtils.setField(service, "frontendUrl", "https://app.example.com");
        return service;
    }

    @Test
    @SuppressWarnings("unchecked")
    void usesTheBrevoWebApiWhenAKeyIsSet() {
        BrevoApiClient brevo = mock(BrevoApiClient.class);
        when(brevo.isEnabled()).thenReturn(true);
        JavaMailSender smtp = mock(JavaMailSender.class);

        service(brevo, smtp).sendVerificationEmail("ana@example.com", "Ana <b>", "https://app.example.com/verify-email?token=x");

        Map<String, Object> payload = captureSend(brevo);
        assertThat((Map<String, Object>) payload.get("sender"))
                .containsEntry("email", "hello@example.com")
                .containsEntry("name", "Resume Builder");
        assertThat((List<Map<String, String>>) payload.get("to")).containsExactly(Map.of("email", "ana@example.com"));
        assertThat((String) payload.get("htmlContent")).contains("Ana &lt;b&gt;").doesNotContain("Ana <b>");
        verifyNoInteractions(smtp);
    }

    @Test
    @SuppressWarnings("unchecked")
    void sendsThePdfAsABase64Attachment() {
        BrevoApiClient brevo = mock(BrevoApiClient.class);
        when(brevo.isEnabled()).thenReturn(true);
        byte[] pdf = "%PDF-1.7 test".getBytes();

        service(brevo, mock(JavaMailSender.class))
                .sendEmailWithAttachment("hr@example.com", "My resume", "Hello", pdf, "resume.pdf", "Ana");

        List<Map<String, String>> files = (List<Map<String, String>>) captureSend(brevo).get("attachment");
        assertThat(files).hasSize(1);
        assertThat(files.get(0)).containsEntry("name", "resume.pdf");
        assertThat(Base64.getDecoder().decode(files.get(0).get("content"))).isEqualTo(pdf);
    }

    @Test
    void isNotConfiguredWithoutAKeyOrSmtpLogin() {
        BrevoApiClient brevo = mock(BrevoApiClient.class);
        when(brevo.isEnabled()).thenReturn(false);
        assertThat(service(brevo, mock(JavaMailSender.class)).isConfigured()).isFalse();
        verify(brevo, never()).send(any());
    }
}
