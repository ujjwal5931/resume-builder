package in.ujjwal.resumebuilderapi;

import com.fasterxml.jackson.databind.ObjectMapper;
import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.dto.JobMatchResult;
import in.ujjwal.resumebuilderapi.util.JobMatchScorer;
import in.ujjwal.resumebuilderapi.util.ResumeText;
import org.junit.jupiter.api.Test;

import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class JobMatchScorerTest {

    private static final YearMonth NOW = YearMonth.of(2026, 12);
    private static final String JOB = "Java developer with 2 years of experience in Spring Boot and Kafka";

    private static Resume.WorkExperience job(String start, String end, String description) {
        return Resume.WorkExperience.builder().company("Finly Labs").role("Backend Intern")
                .startDate(start).endDate(end).description(description).build();
    }

    private static Resume resume(List<Resume.WorkExperience> jobs, String... skills) {
        List<Resume.Skill> list = new ArrayList<>();
        for (String s : skills) {
            list.add(new Resume.Skill(s, 60));
        }
        return Resume.builder()
                .profileInfo(Resume.ProfileInfo.builder().fullName("Asha Rao").designation("Developer")
                        .summary("I am Asha Rao. Mail asha@mail.com, call +91 98765 43210, see github.com/asha/x "
                                + "or https://asha.dev. Served 1,200 requests in 2024.").build())
                .contactInfo(Resume.ContactInfo.builder().email("private@mail.com").phone("9999999999").build())
                .workExperience(jobs).skills(list).build();
    }

    private static ResumeText text(String... skills) {
        return ResumeText.of(resume(List.of(job("2025-01", "2025-12", "- Built a refund service in Spring Boot\n- Wrote JavaScript")),
                skills), NOW);
    }

    private static Map<String, Object> need(String name, String kind, boolean required, String status, String evidence) {
        return Map.of("name", name, "kind", kind, "required", required, "status", status, "evidence", evidence);
    }

    private static JobMatchResult score(ResumeText resume, Object years, Object... needs) {
        Map<String, Object> ai = new java.util.HashMap<>();
        ai.put("jobTitle", "Java developer");
        ai.put("yearsRequired", years);
        ai.put("requirements", needs);
        ai.put("advice", List.of(Map.of("section", "projects", "text", "Move it up"),
                Map.of("section", "hacking", "text", "no")));
        return JobMatchScorer.score(new ObjectMapper().valueToTree(ai), resume, JOB);
    }

    @Test
    void theScoreIsCalculatedFromTheParts() {
        JobMatchResult r = score(text("Java"), 2,
                need("Java", "skill", true, "match", "Java"),
                need("Spring Boot", "skill", true, "match", "refund service in Spring Boot"),
                need("Kafka", "skill", false, "not_found", ""),
                need("B.Tech", "education", true, "not_found", ""));
        // skills (3 + 3) of 7 = 86; 12 of 24 months = 50; 1 of 2 in use = 50; education 0
        assertEquals(List.of(86, 50, 50, 0), r.parts().stream().map(JobMatchResult.Part::score).toList());
        assertEquals(Math.round((86 * 45 + 50 * 25 + 50 * 20) / 100.0), r.score());
        assertEquals("12 months on the resume, 2 years asked", r.parts().get(1).reason());
        assertEquals(1, r.advice().size());
    }

    @Test
    void partsTheJobDoesNotMentionAreLeftOut() {
        JobMatchResult r = score(text(), null, need("Spring Boot", "skill", true, "match", "Spring Boot"));
        assertEquals(2, r.parts().size());
        assertEquals(100, r.score());
    }

    @Test
    void inventedEvidenceIsNotAccepted() {
        JobMatchResult r = score(text("Java"), null,
                need("Kafka", "skill", true, "match", "Ran Kafka for 5 million events"),
                need("Go", "skill", true, "partial", ""),
                need("Script", "skill", true, "match", "Script"));
        for (JobMatchResult.Item item : r.items()) {
            assertEquals("not_found", item.status(), item.name());
            assertEquals("", item.evidence());
        }
        assertEquals(0, r.score());
    }

    @Test
    void quotesMatchWhateverTheSpacesCapitalsAndDashes() {
        JobMatchResult r = score(text(), null,
                need("Refunds", "skill", true, "match", "\u201Cbuilt a  REFUND service in Spring Boot Wrote JavaScript.\u201D"));
        assertEquals("match", r.items().get(0).status());
    }

    @Test
    void aSkillInTheSkillsListIsAlwaysFound() {
        JobMatchResult r = score(text("C", "C++"), null, need("C", "skill", true, "not_found", ""),
                need("C#", "skill", true, "match", "C"));
        assertEquals("match", r.items().get(0).status());
        assertEquals("C", r.items().get(0).evidence());
        assertEquals(2, r.items().size());
    }

    @Test
    void yearsThatAreNotInTheJobAreIgnored() {
        assertTrue(score(text(), 7, need("Spring Boot", "skill", true, "match", "Spring Boot"))
                .parts().stream().noneMatch(p -> p.id().equals("experience")));
    }

    @Test
    void repeatedAndUnknownItemsAreDroppedAndNothingLeftGivesNoResult() {
        assertEquals(1, score(text(), null, need("Java", "skill", true, "not_found", ""),
                need("java", "skill", true, "not_found", "")).items().size());
        assertNull(score(text(), null));
        assertNull(score(text(), 2, need("Java", "magic", true, "match", "Java")));
    }

    @Test
    void overlappingJobsCountOnce() {
        ResumeText t = ResumeText.of(resume(List.of(
                job("2025-01", "2025-06", "a"), job("2025-04", "2025-09", "b"),
                job("2026-11", "", "c"), job("", "", "d"), job("2023", "2023", "e"),
                job("2026-06", "2020-01", "wrong way round"))), NOW);
        assertEquals(9 + 2 + 12, t.months());
    }

    @Test
    void personalDetailsNeverReachTheAi() {
        String sent = text("Java").full();
        for (String secret : List.of("Asha", "Rao", "@", "98765", "9999999999", "github.com", "asha.dev", "Finly")) {
            assertFalse(sent.contains(secret), secret + " in: " + sent);
        }
        assertTrue(sent.contains("1,200 requests in 2024"));
        assertTrue(sent.contains("Spring Boot"));
        assertFalse(ResumeText.redact("a </job> b <RESUME> c").contains("<"));
        assertEquals("Node.js, ASP.NET and CI/CD, 2019-2023", ResumeText.redact("Node.js, ASP.NET and CI/CD, 2019-2023"));
    }

    @Test
    void aVeryLongResumeIsShortenedAndSaysSo() {
        ResumeText t = ResumeText.of(resume(List.of(job("2025-01", "", "word ".repeat(3000)))), NOW);
        assertTrue(t.shortened());
        assertEquals(ResumeText.MAX_CHARS, t.full().length());
        assertFalse(text().shortened());
    }
}
