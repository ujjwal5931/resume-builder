package in.ujjwal.resumebuilderapi.service;

import in.ujjwal.resumebuilderapi.document.AiUsage;
import in.ujjwal.resumebuilderapi.document.CoverLetter;
import in.ujjwal.resumebuilderapi.document.InterviewSession;
import in.ujjwal.resumebuilderapi.document.JobApplication;
import in.ujjwal.resumebuilderapi.document.JobMatch;
import in.ujjwal.resumebuilderapi.document.Portfolio;
import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.document.ResumeVersion;
import lombok.RequiredArgsConstructor;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.stereotype.Service;

import java.util.List;

/** Everything that goes when an account is deleted. Add every new collection with a "userId" here. */
@Service
@RequiredArgsConstructor
public class UserDataService {

    private static final List<Class<?>> OWNED = List.of(Resume.class, ResumeVersion.class, JobMatch.class,
            JobApplication.class, CoverLetter.class, InterviewSession.class, AiUsage.class);

    private final MongoTemplate mongoTemplate;

    public void deleteAll(String userId) {
        for (Class<?> type : OWNED) {
            mongoTemplate.remove(Query.query(Criteria.where("userId").is(userId)), type);
        }
        mongoTemplate.remove(Query.query(Criteria.where("_id").is(userId)), Portfolio.class);
    }
}
