package in.ujjwal.resumebuilderapi.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import in.ujjwal.resumebuilderapi.exception.ServiceUnavailableException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The only class that talks to an AI model. It uses the OpenAI-style "chat completions" API, which Groq
 * and many others offer, so changing provider means changing the ai.* settings.
 *
 * Prompts and replies hold resume text, so they are never written to the log.
 */
@Component
@Slf4j
public class AiClient {

    private static final String BUSY = "The AI is busy right now. Please try again in a minute.";
    private static final String USED_UP = "The AI has reached its limit for now. Please try again later.";
    private static final String TOO_LONG = "That is too much text for the AI. Shorten the job description and try again.";
    private static final String DOWN = "The AI is not available right now. Please try again later.";

    /** json is null when the model's answer was cut off or was not valid JSON. */
    public record Reply(JsonNode json, long tokens) {
    }

    private final boolean enabled;
    private final String apiKey;
    private final String model;
    private final String reasoningEffort;
    private final ObjectMapper mapper;
    private final RestClient restClient;

    public AiClient(@Value("${ai.enabled}") boolean enabled,
                    @Value("${ai.api-key}") String apiKey,
                    @Value("${ai.base-url}") String baseUrl,
                    @Value("${ai.model}") String model,
                    @Value("${ai.reasoning-effort}") String reasoningEffort,
                    @Value("${ai.timeout-seconds}") int timeoutSeconds,
                    ObjectMapper mapper) {
        this.enabled = enabled;
        this.apiKey = apiKey.trim();
        this.model = model.trim();
        this.reasoningEffort = reasoningEffort.trim();
        this.mapper = mapper;
        HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(Duration.ofSeconds(timeoutSeconds));
        this.restClient = RestClient.builder().baseUrl(baseUrl.trim()).requestFactory(factory).build();
    }

    public boolean isEnabled() {
        return enabled && !apiKey.isEmpty();
    }

    public String model() {
        return model;
    }

    /** Asks the model for JSON that follows the schema. */
    public Reply askForJson(String system, String user, String schemaName, JsonNode schema, int maxTokens) {
        if (!isEnabled()) {
            throw new ServiceUnavailableException(DOWN);
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model);
        body.put("messages", List.of(
                Map.of("role", "system", "content", system),
                Map.of("role", "user", "content", user)));
        body.put("temperature", 0);
        body.put("max_completion_tokens", maxTokens);
        if (!reasoningEffort.isEmpty()) {
            body.put("reasoning_effort", reasoningEffort);
        }
        body.put("response_format", Map.of("type", "json_schema",
                "json_schema", Map.of("name", schemaName, "strict", true, "schema", schema)));

        JsonNode response;
        try {
            response = restClient.post()
                    .uri("/chat/completions")
                    .header("Authorization", "Bearer " + apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(JsonNode.class);
        } catch (RestClientResponseException e) {
            throw refused(e);
        } catch (RestClientException e) {
            log.error("Could not reach the AI provider: {}", e.getClass().getSimpleName());
            throw new ServiceUnavailableException(DOWN);
        }
        return read(response);
    }

    private Reply read(JsonNode response) {
        if (response == null) {
            return new Reply(null, 0);
        }
        long tokens = response.path("usage").path("total_tokens").asLong();
        JsonNode choice = response.path("choices").path(0);
        if (!"stop".equals(choice.path("finish_reason").asText())) {
            log.warn("AI answer not complete: {}", choice.path("finish_reason").asText());
            return new Reply(null, tokens);
        }
        try {
            JsonNode json = mapper.readTree(choice.path("message").path("content").asText());
            return new Reply(json != null && json.isObject() ? json : null, tokens);
        } catch (JsonProcessingException e) {
            log.warn("AI answer was not valid JSON");
            return new Reply(null, tokens);
        }
    }

    private ServiceUnavailableException refused(RestClientResponseException e) {
        int status = e.getStatusCode().value();
        // Only the short code: the rest of the error can repeat the resume text
        log.error("AI provider refused the request: {} {}", status, errorCode(e));
        if (status == 413) {
            return new ServiceUnavailableException(TOO_LONG);
        }
        if (status == 429) {
            return new ServiceUnavailableException(retryAfterSeconds(e) > 120 ? USED_UP : BUSY);
        }
        return new ServiceUnavailableException(DOWN);
    }

    private String errorCode(RestClientResponseException e) {
        try {
            String code = mapper.readTree(e.getResponseBodyAsString()).path("error").path("code").asText();
            return code.matches("[A-Za-z0-9_.-]{1,60}") ? code : "";
        } catch (JsonProcessingException ex) {
            return "";
        }
    }

    private double retryAfterSeconds(RestClientResponseException e) {
        try {
            String value = e.getResponseHeaders() == null ? null : e.getResponseHeaders().getFirst("retry-after");
            return value == null ? 0 : Double.parseDouble(value);
        } catch (NumberFormatException ex) {
            return 0;
        }
    }
}
