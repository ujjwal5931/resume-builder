package in.ujjwal.resumebuilderapi;

import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.service.FileUploadService;
import in.ujjwal.resumebuilderapi.util.ResumeSanitizer;
import in.ujjwal.resumebuilderapi.util.StrongPassword;
import in.ujjwal.resumebuilderapi.util.TokenUtil;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockMultipartFile;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Fast tests that don't need Spring or a database. */
class UnitTests {

    @ParameterizedTest
    @ValueSource(strings = {"Str0ng!Pass", "Aa1!aaaa", "C0mpl3x#Passw0rd"})
    void strongPasswordsPass(String pw) {
        assertThat(StrongPassword.Validator.isStrong(pw)).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "Aa1!", "password", "PASSWORD1!", "password1!", "Password!!", "Password11", "Waaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaay1!"})
    void weakPasswordsFail(String pw) {
        assertThat(StrongPassword.Validator.isStrong(pw)).isFalse();
    }

    @Test
    void randomTokensAreUniqueAndHashIsStable() {
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < 1000; i++) {
            assertThat(seen.add(TokenUtil.randomToken())).isTrue();
        }
        assertThat(TokenUtil.sha256("abc")).isEqualTo("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
        assertThat(TokenUtil.shortId()).matches("^[A-Za-z0-9_-]{12}$");
    }

    @ParameterizedTest
    @ValueSource(strings = {"javascript:alert(1)", "JavaScript:alert(1)", "data:text/html,<script>", "vbscript:x", "file:///etc/passwd"})
    void dangerousUrlsAreRejected(String url) {
        assertThatThrownBy(() -> ResumeSanitizer.url(url)).hasMessageContaining("http");
    }

    @Test
    void safeUrlsAreKeptOrFixed() {
        assertThat(ResumeSanitizer.url("github.com/me")).isEqualTo("https://github.com/me");
        assertThat(ResumeSanitizer.url("https://linkedin.com/in/me")).isEqualTo("https://linkedin.com/in/me");
        assertThat(ResumeSanitizer.url("  ")).isEmpty();
        assertThat(ResumeSanitizer.url("localhost:3000/demo")).isEqualTo("https://localhost:3000/demo");
    }

    @Test
    void sanitizerLimitsSizesAndFixesTemplate() {
        Resume r = new Resume();
        r.setTitle("  My CV  ");
        r.setTemplate(Resume.Template.builder().theme("99").colorPalette(List.of("red")).fontFamily("comic").density("x").build());
        r.setProfileInfo(Resume.ProfileInfo.builder().summary("x".repeat(10_000)).profilePreviewUrl("blob:abc").build());
        r.setSkills(List.of(new Resume.Skill("Java", 500), new Resume.Skill("Go", -5)));

        Resume clean = ResumeSanitizer.sanitize(r);
        assertThat(clean.getTitle()).isEqualTo("My CV");
        assertThat(clean.getTemplate().getTheme()).isEqualTo("01");
        assertThat(clean.getTemplate().getColorPalette()).hasSize(5).allMatch(c -> c.matches("^#[0-9A-Fa-f]{6}$"));
        assertThat(clean.getTemplate().getFontFamily()).isEqualTo("serif");
        assertThat(clean.getTemplate().getDensity()).isEqualTo("normal");
        assertThat(clean.getProfileInfo().getSummary()).hasSize(ResumeSanitizer.LONG);
        assertThat(clean.getProfileInfo().getProfilePreviewUrl()).isEmpty();
        assertThat(clean.getSkills().get(0).getProgress()).isEqualTo(100);
        assertThat(clean.getSkills().get(1).getProgress()).isZero();
        assertThat(clean.getSectionOrder()).hasSize(8);
    }

    @Test
    void sanitizerRejectsTooManyItemsAndBadContactData() {
        Resume r = new Resume();
        r.setTitle("CV");
        List<String> many = new ArrayList<>();
        for (int i = 0; i < 31; i++) many.add("x");
        r.setInterests(many);
        assertThatThrownBy(() -> ResumeSanitizer.sanitize(r)).hasMessageContaining("Too many");

        Resume r2 = new Resume();
        r2.setTitle("CV");
        r2.setContactInfo(Resume.ContactInfo.builder().phone("<script>").build());
        assertThatThrownBy(() -> ResumeSanitizer.sanitize(r2)).hasMessageContaining("Phone");

        Resume r3 = new Resume();
        r3.setTitle("   ");
        assertThatThrownBy(() -> ResumeSanitizer.sanitize(r3)).hasMessageContaining("Title");
    }

    @Test
    void imageValidationChecksRealBytes() {
        byte[] png = new byte[]{(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A, 0, 0};
        byte[] jpg = new byte[]{(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0};
        assertThat(FileUploadService.validateImage(new MockMultipartFile("f", "a.png", "image/png", png))).isNotNull();
        assertThat(FileUploadService.validateImage(new MockMultipartFile("f", "a.jpg", "image/jpeg", jpg))).isNotNull();

        assertThatThrownBy(() -> FileUploadService.validateImage(
                new MockMultipartFile("f", "a.png", "image/png", "<html>".getBytes()))).hasMessageContaining("Only PNG");
        assertThatThrownBy(() -> FileUploadService.validateImage(
                new MockMultipartFile("f", "big.png", "image/png", new byte[6 * 1024 * 1024]))).hasMessageContaining("5 MB");
    }
}
