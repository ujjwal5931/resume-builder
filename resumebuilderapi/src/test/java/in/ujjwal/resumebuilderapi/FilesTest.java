package in.ujjwal.resumebuilderapi;

import com.fasterxml.jackson.databind.JsonNode;
import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.exception.BadRequestException;
import in.ujjwal.resumebuilderapi.service.AiClient;
import in.ujjwal.resumebuilderapi.util.FileText;
import in.ujjwal.resumebuilderapi.util.WordFile;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDStream;
import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.pdmodel.encryption.AccessPermission;
import org.apache.pdfbox.pdmodel.encryption.StandardProtectionPolicy;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.ResultActions;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Word download, and making a resume from a PDF or Word file. */
class FilesTest extends IntegrationTestBase {

    private static final String[] LINES = {
            "Asha Rao",
            "Java Developer",
            "Pune | asha.rao@mail.com | +91 98765 43210 | linkedin.com/in/asharao | github.com/asharao",
            "Experience",
            "Finly Labs, Intern, Jan 2025 - Jun 2025",
            "- Built a refund service in Spring Boot used by 40 people",
            "Projects",
            "Shop API https://github.com/asharao/shop",
            "- REST API with Kafka events, written by Asha Rao",
            "Skills: Java, Spring Boot, C++"};

    private Login user;

    @BeforeEach
    void setUp() throws Exception {
        user = newUser("asha@test.com");
        when(aiClient.isEnabled()).thenReturn(true);
        when(aiClient.model()).thenReturn("test-model");
    }

    // ---------- making files ----------

    private static byte[] pdf(String... lines) throws Exception {
        try (PDDocument d = new PDDocument()) {
            PDPage page = new PDPage();
            d.addPage(page);
            try (PDPageContentStream s = new PDPageContentStream(d, page)) {
                s.beginText();
                s.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 10);
                s.setLeading(14);
                s.newLineAtOffset(40, 740);
                for (String line : lines) {
                    s.showText(line);
                    s.newLine();
                }
                s.endText();
            }
            return save(d);
        }
    }

    private static byte[] save(PDDocument d) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        d.save(out);
        return out.toByteArray();
    }

    private static byte[] zip(String name, byte[] content) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream z = new ZipOutputStream(out)) {
            z.putNextEntry(new ZipEntry(name));
            z.write(content);
        }
        return out.toByteArray();
    }

    private static String problem(byte[] file) {
        return assertThrows(BadRequestException.class, () -> FileText.read(file)).getMessage();
    }

    // ---------- AI ----------

    private static Map<String, Object> answer() {
        Map<String, Object> a = new HashMap<>();
        a.put("headline", "Java Developer");
        a.put("location", "Pune");
        a.put("summary", List.of());
        a.put("work", List.of(Map.of("role", "Intern", "company", "Finly Labs", "start", "2025-01", "end", "2025-06",
                "points", List.of("Built a refund service in Spring Boot used by 40 people", "Led a team of 12 engineers"))));
        a.put("projects", List.of(Map.of("title", "Shop API [link 3]", "links", List.of("[link 3]", "[link 99]"),
                "points", List.of("REST API with Kafka events"))));
        a.put("education", List.of());
        a.put("skills", List.of("Java", "Spring Boot", "C++", "Kubernetes"));
        a.put("certifications", List.of());
        a.put("languages", List.of());
        a.put("interests", List.of());
        return a;
    }

    private void aiSays(Object answer) {
        JsonNode node = answer == null ? null : json.valueToTree(answer);
        doReturn(new AiClient.Reply(node, 500)).when(aiClient)
                .askForJson(anyString(), anyString(), anyString(), any(), anyInt());
    }

    private ResultActions importFile(byte[] file, String name, boolean consent) throws Exception {
        return mvc.perform(multipart("/api/ai/import").file(new MockMultipartFile("file", name, "application/pdf", file))
                .param("consent", String.valueOf(consent)).header("Authorization", user.bearer()));
    }

    // ---------- import ----------

    @Test
    void aPdfBecomesAResumeWithOnlyWhatTheFileSays() throws Exception {
        aiSays(answer());
        String id = body(importFile(pdf(LINES), "My_CV.pdf", true).andExpect(status().isCreated())
                .andExpect(jsonPath("$.notes", hasItem(containsString("2 texts were left out"))))
                .andExpect(jsonPath("$.allowance.used").value(1)).andReturn()).get("resumeId").asText();

        Resume r = resumeRepository.findById(id).orElseThrow();
        assertEquals(user.userId(), r.getUserId());
        assertEquals("My CV", r.getTitle());
        assertEquals("Asha Rao", r.getProfileInfo().getFullName());
        assertEquals("asha.rao@mail.com", r.getContactInfo().getEmail());
        assertEquals("+91 98765 43210", r.getContactInfo().getPhone());
        assertEquals("https://linkedin.com/in/asharao", r.getContactInfo().getLinkedIn());
        assertEquals("https://github.com/asharao", r.getContactInfo().getGithub());
        assertEquals("- Built a refund service in Spring Boot used by 40 people", r.getWorkExperience().get(0).getDescription());
        assertEquals("Shop API", r.getProjects().get(0).getTitle());
        assertEquals("https://github.com/asharao/shop", r.getProjects().get(0).getGithub());
        assertEquals(List.of("Java", "Spring Boot", "C++"), r.getSkills().stream().map(Resume.Skill::getName).toList());

        ArgumentCaptor<String> sent = ArgumentCaptor.forClass(String.class);
        verify(aiClient).askForJson(anyString(), sent.capture(), anyString(), any(), anyInt());
        assertTrue(sent.getValue().contains("Finly Labs"));
        for (String secret : List.of("Asha", "asharao", "mail.com", "98765")) {
            assertFalse(sent.getValue().contains(secret), secret);
        }
    }

    @Test
    void aWordFileMadeHereCanBeReadAgain() throws Exception {
        FileText text = FileText.read(WordFile.write(sample()));
        assertTrue(text.text().contains("Asha <Rao> & Co"));
        assertTrue(text.text().contains("- Built APIs"));
        assertTrue(text.links().contains("https://github.com/a?x=1&y=2"));
    }

    @Test
    void importNeedsConsentLoginAndARealFile() throws Exception {
        mvc.perform(multipart("/api/ai/import").file("file", pdf(LINES)).param("consent", "true"))
                .andExpect(status().isUnauthorized());
        importFile(pdf(LINES), "cv.pdf", false).andExpect(status().isBadRequest());
        importFile("just text, but named like a pdf".getBytes(), "cv.pdf", true).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("PDF or a Word")));
        verify(aiClient, never()).askForJson(anyString(), anyString(), anyString(), any(), anyInt());
    }

    @Test
    void aUselessAnswerCostsNothingAndSavesNothing() throws Exception {
        aiSays(null);
        importFile(pdf(LINES), "cv.pdf", true).andExpect(status().isServiceUnavailable());
        Map<String, Object> invented = answer();
        for (String key : List.of("work", "projects", "skills")) invented.put(key, List.of());
        aiSays(invented);
        importFile(pdf(LINES), "cv.pdf", true).andExpect(status().isBadRequest());
        assertEquals(0, resumeRepository.count());
        mvc.perform(get("/api/ai/allowance").header("Authorization", user.bearer()))
                .andExpect(jsonPath("$.used").value(0));
    }

    @Test
    void badFilesAreRefusedWithAReason() throws Exception {
        assertTrue(problem(pdf("Only a few words")).contains("almost no text"));
        assertTrue(problem("%PDF-1.7 broken".getBytes()).contains("couldn't read"));
        assertTrue(problem(zip("other.txt", new byte[10])).contains("Word file"));
        assertTrue(problem(new byte[FileText.MAX_BYTES + 1]).contains("5 MB"));
        try (PDDocument d = new PDDocument()) {
            for (int i = 0; i < 11; i++) d.addPage(new PDPage());
            assertTrue(problem(save(d)).contains("10 pages"));
        }
        try (PDDocument d = new PDDocument()) {
            d.addPage(new PDPage());
            d.protect(new StandardProtectionPolicy("owner", "user", new AccessPermission()));
            assertTrue(problem(save(d)).contains("password"));
        }
    }

    @Test
    void smallFilesThatUnpackToHugeOnesAreRefused() throws Exception {
        assertTrue(problem(zip("word/media/a.bin", new byte[60_000_000])).contains("too big"));
        try (PDDocument d = new PDDocument()) {
            PDPage page = new PDPage();
            d.addPage(page);
            page.setContents(new PDStream(d, new ByteArrayInputStream(new byte[60_000_000]), COSName.FLATE_DECODE));
            assertTrue(problem(save(d)).contains("too big"));
        }
    }

    @Test
    void aWordFileCannotMakeTheServerReadOtherFiles() throws Exception {
        String xml = "<!DOCTYPE d [<!ENTITY x SYSTEM \"file:///etc/passwd\">]><w:document xmlns:w=\"w\"><w:p><w:r><w:t>"
                + "word ".repeat(40) + "&x;</w:t></w:r></w:p></w:document>";
        try {
            assertFalse(FileText.read(zip("word/document.xml", xml.getBytes())).text().contains("root:"));
        } catch (BadRequestException e) {
            assertTrue(e.getMessage().contains("couldn't read"));
        }
    }

    // ---------- Word download ----------

    private static Resume sample() {
        return Resume.builder().title("CV")
                .profileInfo(Resume.ProfileInfo.builder().fullName("Asha <Rao> & Co").summary("Hello\u0001 there").build())
                .contactInfo(Resume.ContactInfo.builder().email("a@b.com").build())
                .workExperience(List.of(Resume.WorkExperience.builder().role("Intern").company("Finly").startDate("2025-01")
                        .description("- Built APIs\nPlain line").build()))
                .projects(List.of(Resume.Project.builder().title("Shop").github("https://github.com/a?x=1&y=2").build()))
                .skills(List.of(new Resume.Skill("Java", 80), new Resume.Skill("", 0)))
                .sectionOrder(List.of("skills", "summary", "workExperience", "projects")).build();
    }

    @Test
    void theWordFileFollowsTheOrderAndIsValidXml() throws Exception {
        Map<String, String> parts = new HashMap<>();
        try (ZipInputStream z = new ZipInputStream(new ByteArrayInputStream(WordFile.write(sample())))) {
            ZipEntry e;
            while ((e = z.getNextEntry()) != null) {
                byte[] content = z.readAllBytes();
                parts.put(e.getName(), new String(content, StandardCharsets.UTF_8));
                try (InputStream in = new ByteArrayInputStream(content)) {
                    javax.xml.parsers.DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(in);
                }
            }
        }
        String doc = parts.get("word/document.xml");
        assertTrue(doc.indexOf("Skills") < doc.indexOf("Summary") && doc.indexOf("Summary") < doc.indexOf("Experience"));
        assertTrue(doc.contains("Jan 2025 – Present"));
        assertFalse(doc.contains("Education"));
    }

    @Test
    void onlyTheOwnerCanDownloadTheWordFile() throws Exception {
        Resume mine = sample();
        mine.setUserId(user.userId());
        String path = "/api/resumes/" + resumeRepository.save(mine).getId() + "/word";
        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        mvc.perform(get(path).header("Authorization", newUser("other@test.com").bearer())).andExpect(status().isNotFound());
        mvc.perform(get(path).header("Authorization", user.bearer())).andExpect(status().isOk())
                .andExpect(header().string("Content-Type", WordFile.MIME_TYPE))
                .andExpect(header().string("Content-Disposition", containsString("resume.docx")));
    }
}
