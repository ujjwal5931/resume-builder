package in.ujjwal.resumebuilderapi.repository;

import in.ujjwal.resumebuilderapi.document.ResumeVersion;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;
import java.util.Optional;

public interface ResumeVersionRepository extends MongoRepository<ResumeVersion, String> {

    List<ResumeVersion> findByResumeIdAndUserIdOrderByCreatedAtDesc(String resumeId, String userId);

    Optional<ResumeVersion> findFirstByResumeIdOrderByCreatedAtDesc(String resumeId);

    Optional<ResumeVersion> findByIdAndResumeIdAndUserId(String id, String resumeId, String userId);

    void deleteByResumeId(String resumeId);
}
