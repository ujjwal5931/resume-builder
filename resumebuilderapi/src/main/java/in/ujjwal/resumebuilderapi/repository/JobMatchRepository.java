package in.ujjwal.resumebuilderapi.repository;

import in.ujjwal.resumebuilderapi.document.JobMatch;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.Optional;

public interface JobMatchRepository extends MongoRepository<JobMatch, String> {

    Optional<JobMatch> findFirstByUserIdAndInputHash(String userId, String inputHash);

    void deleteByUserId(String userId);

    void deleteByResumeId(String resumeId);
}
