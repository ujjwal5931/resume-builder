package in.ujjwal.resumebuilderapi.document;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

/**
 * The settings of a user's public page. The text itself is not copied: it comes from the chosen resume,
 * so an edit to the resume shows at once.
 */
@Document(collection = "portfolios")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Portfolio {

    /** The user's id, so a user can never have two. */
    @Id
    private String userId;

    private String resumeId;
    private boolean published;

    /** The last part of the link /p/{address}. Left out of the database until it is chosen. */
    @Indexed(unique = true, sparse = true)
    private String address;

    private String design;

    // Private unless the user ticks them
    private boolean showEmail;
    private boolean showPhone;
    private boolean showPhoto;
}
