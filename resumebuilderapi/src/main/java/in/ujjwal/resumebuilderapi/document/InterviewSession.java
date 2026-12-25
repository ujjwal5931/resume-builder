package in.ujjwal.resumebuilderapi.document;

import com.fasterxml.jackson.annotation.JsonIgnore;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;
import java.util.List;

/** Practice questions for one job, with the answers the user typed and the feedback they got. */
@Document(collection = "interview_sessions")
@CompoundIndex(name = "user_created", def = "{'userId': 1, 'createdAt': -1}")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class InterviewSession {

    @Id
    private String id;

    @JsonIgnore
    private String userId;
    private String jobTitle;

    /** The name on the resume, only used to remove it from answers before they go to the AI. */
    @JsonIgnore
    private String nameOnResume;
    private List<Question> questions;
    private Instant createdAt;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class Question {
        private String kind;
        private String question;
        private String tip;
        private String answer;
        private Feedback feedback;
    }

    public record Feedback(List<String> good, List<String> improve) {
    }
}
