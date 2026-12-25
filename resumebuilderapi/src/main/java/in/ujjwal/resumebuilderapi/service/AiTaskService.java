package in.ujjwal.resumebuilderapi.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.exception.ServiceUnavailableException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.function.Function;

/**
 * Runs one AI request for a user: takes it from the daily allowance, asks the model, and gives it back
 * when the user got no result. Every AI feature goes through here, so the limits always apply.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class AiTaskService {

    private final AiClient aiClient;
    private final AiUsageService usageService;
    private final ObjectMapper mapper;

    /** A prompt and the JSON shape of its answer, from resources/prompts. */
    public record Task(String name, String prompt, JsonNode schema, int maxAnswerTokens) {
    }

    public Task load(String name, int maxAnswerTokens) {
        try {
            return new Task(name, read("prompts/" + name + ".txt"),
                    mapper.readTree(read("prompts/" + name + ".schema.json")), maxAnswerTokens);
        } catch (IOException e) {
            throw new UncheckedIOException("Missing prompt " + name, e); // stops the app at startup
        }
    }

    /** Turns the answer into a result with "reader", which may throw when the answer is no use. */
    public <T> T run(Task task, String input, User user, Function<JsonNode, T> reader) {
        if (!aiClient.isEnabled()) {
            throw new ServiceUnavailableException("The AI is not available right now. Please try again later.");
        }
        LocalDate day = usageService.reserve(user);
        long start = System.currentTimeMillis();
        boolean answered = false;
        boolean done = false;
        try {
            AiClient.Reply reply = aiClient.askForJson(task.prompt(), input,
                    task.name().replace('-', '_'), task.schema(), task.maxAnswerTokens());
            answered = true;
            usageService.addTokens(day, user, reply.tokens());
            log.info("AI {}: user {}, model {}, {} tokens, {} ms, usable {}", task.name(), user.getId(),
                    aiClient.model(), reply.tokens(), System.currentTimeMillis() - start, reply.json() != null);
            if (reply.json() == null) {
                throw unusable();
            }
            T result = reader.apply(reply.json());
            done = true;
            return result;
        } finally {
            if (!done) {
                usageService.giveBackToUser(day, user);
            }
            if (!answered) {
                usageService.giveBackToSite(day);
            }
        }
    }

    public static ServiceUnavailableException unusable() {
        return new ServiceUnavailableException("The AI gave an answer we can't use. Please try again.");
    }

    private static String read(String path) throws IOException {
        return new ClassPathResource(path).getContentAsString(StandardCharsets.UTF_8);
    }
}
