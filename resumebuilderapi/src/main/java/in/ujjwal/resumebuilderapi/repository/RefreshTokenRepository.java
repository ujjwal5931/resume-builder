package in.ujjwal.resumebuilderapi.repository;

import in.ujjwal.resumebuilderapi.document.RefreshToken;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;
import java.util.Optional;

public interface RefreshTokenRepository extends MongoRepository<RefreshToken, String> {

    Optional<RefreshToken> findByTokenHash(String tokenHash);

    List<RefreshToken> findByUserId(String userId);

    void deleteByUserId(String userId);
}
