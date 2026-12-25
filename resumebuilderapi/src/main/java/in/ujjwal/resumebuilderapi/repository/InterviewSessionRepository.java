package in.ujjwal.resumebuilderapi.repository;

import in.ujjwal.resumebuilderapi.document.InterviewSession;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;
import java.util.Optional;

public interface InterviewSessionRepository extends MongoRepository<InterviewSession, String> {

    List<InterviewSession> findByUserIdOrderByCreatedAtDesc(String userId);

    Optional<InterviewSession> findByIdAndUserId(String id, String userId);

    long countByUserId(String userId);
}
