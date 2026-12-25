package in.ujjwal.resumebuilderapi.repository;

import in.ujjwal.resumebuilderapi.document.CoverLetter;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;
import java.util.Optional;

public interface CoverLetterRepository extends MongoRepository<CoverLetter, String> {

    List<CoverLetter> findByUserIdOrderByUpdatedAtDesc(String userId);

    Optional<CoverLetter> findByIdAndUserId(String id, String userId);

    long countByUserId(String userId);
}
