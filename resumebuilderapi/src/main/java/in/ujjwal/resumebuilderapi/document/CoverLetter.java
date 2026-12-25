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

@Document(collection = "cover_letters")
@CompoundIndex(name = "user_updated", def = "{'userId': 1, 'updatedAt': -1}")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CoverLetter {

    @Id
    private String id;

    @JsonIgnore
    private String userId;
    private String title;
    private String body;
    private Instant createdAt;
    private Instant updatedAt;
}
