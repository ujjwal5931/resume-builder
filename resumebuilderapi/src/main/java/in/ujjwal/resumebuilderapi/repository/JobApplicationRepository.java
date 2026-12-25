package in.ujjwal.resumebuilderapi.repository;

import in.ujjwal.resumebuilderapi.document.JobApplication;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;
import java.util.Optional;

public interface JobApplicationRepository extends MongoRepository<JobApplication, String> {

    List<JobApplication> findByUserIdOrderByUpdatedAtDesc(String userId);

    Optional<JobApplication> findByIdAndUserId(String id, String userId);

    long countByUserId(String userId);
}
