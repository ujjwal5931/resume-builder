package in.ujjwal.resumebuilderapi;

import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.dto.LoginRequest;
import in.ujjwal.resumebuilderapi.util.JobMatchScorer;
import in.ujjwal.resumebuilderapi.util.ResumeText;
import org.junit.jupiter.api.Test;

import java.time.YearMonth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

/** JSON rules the app depends on. A library upgrade can change them without any other error. */
class JsonSettingsTest extends IntegrationTestBase {

    @Test
    void fieldsStayInTheOrderOfTheClass() throws Exception {
        // Saved resume copies are compared by a hash of this text
        assertThat(json.writeValueAsString(new Resume.WorkExperience("c", "r", "2024-01", "2024-02", "d")))
                .isEqualTo("{\"company\":\"c\",\"role\":\"r\",\"startDate\":\"2024-01\",\"endDate\":\"2024-02\","
                        + "\"description\":\"d\"}");
    }

    @Test
    void nullForAYesNoFieldIsNo() throws Exception {
        assertThat(json.readValue("{\"remember\":null,\"unknown\":1}", LoginRequest.class).isRemember()).isFalse();
    }

    @Test
    void anAiAnswerOfTheWrongShapeIsNotAnError() throws Exception {
        ResumeText resume = ResumeText.of(Resume.builder().build(), YearMonth.of(2025, 12));
        for (String odd : new String[]{"{}", "[1]", "null", "7"}) {
            var answer = json.readTree("{\"jobTitle\":" + odd + ",\"advice\":[{\"section\":" + odd + ",\"text\":" + odd
                    + "}],\"requirements\":[{\"name\":" + odd + ",\"kind\":" + odd + ",\"required\":" + odd
                    + "},{\"name\":\"Java\",\"kind\":\"skill\",\"status\":" + odd + ",\"evidence\":" + odd + "}]}");
            assertThatCode(() -> JobMatchScorer.score(answer, resume, "Java developer")).doesNotThrowAnyException();
        }
    }
}
