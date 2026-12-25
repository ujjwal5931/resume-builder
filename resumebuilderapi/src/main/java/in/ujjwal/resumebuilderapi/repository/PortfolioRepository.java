package in.ujjwal.resumebuilderapi.repository;

import in.ujjwal.resumebuilderapi.document.Portfolio;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.Optional;

public interface PortfolioRepository extends MongoRepository<Portfolio, String> {

    Optional<Portfolio> findByAddressAndPublishedTrue(String address);
}
