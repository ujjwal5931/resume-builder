package in.ujjwal.resumebuilderapi.service;

import com.mongodb.client.result.UpdateResult;
import in.ujjwal.resumebuilderapi.document.AiUsage;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.dto.AiAllowance;
import in.ujjwal.resumebuilderapi.exception.TooManyRequestsException;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;

/**
 * Daily AI limits: one per user, and one for the whole site so the provider's free plan is not used up.
 * The counters live in MongoDB and change atomically, so parallel requests cannot go over a limit.
 */
@Service
@RequiredArgsConstructor
public class AiUsageService {

    private static final String EVERYONE = "all";

    private final MongoTemplate mongoTemplate;
    private final TemplatesService templatesService;
    private final AiClient aiClient;

    @Value("${ai.daily-limit.basic}")
    private long basicLimit;

    @Value("${ai.daily-limit.premium}")
    private long premiumLimit;

    @Value("${ai.daily-limit.site}")
    private long siteLimit;

    public AiAllowance allowance(User user) {
        AiUsage usage = mongoTemplate.findById(id(today(), user.getId()), AiUsage.class);
        return new AiAllowance(aiClient.isEnabled(), usage == null ? 0 : usage.getUsed(), limitOf(user));
    }

    /** Takes one request from today's allowance and returns the day it was taken from. */
    public LocalDate reserve(User user) {
        LocalDate day = today();
        long limit = limitOf(user);
        if (!take(day, user.getId(), limit)) {
            throw new TooManyRequestsException("You have used your " + limit + " AI checks for today. "
                    + "Please come back tomorrow.");
        }
        if (!take(day, EVERYONE, siteLimit)) {
            giveBack(day, user.getId());
            throw new TooManyRequestsException("The AI has reached today's limit for all users. "
                    + "Please come back tomorrow.");
        }
        return day;
    }

    /** The user got no result, so it does not count for them. */
    public void giveBackToUser(LocalDate day, User user) {
        giveBack(day, user.getId());
    }

    /** The provider did no work, so it does not count for the site either. */
    public void giveBackToSite(LocalDate day) {
        giveBack(day, EVERYONE);
    }

    public void addTokens(LocalDate day, User user, long tokens) {
        Update update = new Update().inc("tokens", tokens);
        mongoTemplate.updateFirst(byId(day, user.getId()), update, AiUsage.class);
        mongoTemplate.updateFirst(byId(day, EVERYONE), update, AiUsage.class);
    }

    public void deleteAll(String userId) {
        mongoTemplate.remove(Query.query(Criteria.where("userId").is(userId)), AiUsage.class);
    }

    private boolean take(LocalDate day, String owner, long limit) {
        if (limit <= 0) {
            return false;
        }
        Query belowLimit = byId(day, owner).addCriteria(Criteria.where("used").lt(limit));
        Update addOne = new Update().inc("used", 1)
                .setOnInsert("userId", EVERYONE.equals(owner) ? "" : owner)
                .setOnInsert("expiresAt", Instant.now().plus(Duration.ofDays(90)));
        try {
            mongoTemplate.upsert(belowLimit, addOne, AiUsage.class);
            return true;
        } catch (DuplicateKeyException e) {
            // The document exists but did not match: the limit is reached, or another request created the
            // document a moment ago. Trying once more without creating tells which.
            UpdateResult result = mongoTemplate.updateFirst(belowLimit, new Update().inc("used", 1), AiUsage.class);
            return result.getModifiedCount() == 1;
        }
    }

    private void giveBack(LocalDate day, String owner) {
        mongoTemplate.updateFirst(byId(day, owner).addCriteria(Criteria.where("used").gt(0)),
                new Update().inc("used", -1), AiUsage.class);
    }

    private long limitOf(User user) {
        return templatesService.isPremium(user) ? premiumLimit : basicLimit;
    }

    private static LocalDate today() {
        return LocalDate.now(ZoneOffset.UTC);
    }

    private static String id(LocalDate day, String owner) {
        return day + ":" + owner;
    }

    private static Query byId(LocalDate day, String owner) {
        return Query.query(Criteria.where("_id").is(id(day, owner)));
    }
}
