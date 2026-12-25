package in.ujjwal.resumebuilderapi;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import in.ujjwal.resumebuilderapi.exception.ServiceUnavailableException;
import in.ujjwal.resumebuilderapi.service.AiClient;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.Executors;

import static org.junit.jupiter.api.Assertions.*;

/** The real AI client against a small fake provider on this computer. */
class AiClientTest {

    private final ObjectMapper json = new ObjectMapper();
    private HttpServer server;

    private int status = 200;
    private String answer = "";
    private String retryAfter;
    private long delayMs = 0;
    private volatile JsonNode sent;
    private volatile String authorization;

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.setExecutor(Executors.newCachedThreadPool());
        server.createContext("/v1/chat/completions", exchange -> {
            sent = json.readTree(exchange.getRequestBody());
            authorization = exchange.getRequestHeaders().getFirst("Authorization");
            try {
                Thread.sleep(delayMs);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            if (retryAfter != null) {
                exchange.getResponseHeaders().add("retry-after", retryAfter);
            }
            byte[] bytes = answer.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(status, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        server.start();
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private AiClient client(boolean enabled, String key) {
        return new AiClient(enabled, key, "http://127.0.0.1:" + server.getAddress().getPort() + "/v1",
                "test-model", "low", 1, json);
    }

    private AiClient.Reply ask() throws Exception {
        JsonNode schema = json.readTree(new ClassPathResource("prompts/job-match-v1.schema.json").getInputStream());
        return client(true, " key-123 ").askForJson("be brief", "hello", "job_match", schema, 500);
    }

    private String failure() {
        return assertThrows(ServiceUnavailableException.class, this::ask).getMessage();
    }

    private String completion(String content, String finishReason) throws Exception {
        return json.writeValueAsString(Map.of(
                "choices", new Object[]{Map.of("finish_reason", finishReason, "message", Map.of("content", content))},
                "usage", Map.of("total_tokens", 321)));
    }

    @Test
    void sendsAStrictSchemaRequestAndReadsTheAnswer() throws Exception {
        answer = completion("{\"jobTitle\":\"Developer\"}", "stop");
        AiClient.Reply reply = ask();

        assertEquals("Developer", reply.json().get("jobTitle").asText());
        assertEquals(321, reply.tokens());
        assertEquals("Bearer key-123", authorization);
        assertEquals("test-model", sent.get("model").asText());
        assertEquals("be brief", sent.at("/messages/0/content").asText());
        assertEquals("hello", sent.at("/messages/1/content").asText());
        assertEquals(500, sent.get("max_completion_tokens").asInt());
        assertEquals("low", sent.get("reasoning_effort").asText());
        assertTrue(sent.at("/response_format/json_schema/strict").asBoolean());
        assertEquals("object", sent.at("/response_format/json_schema/schema/type").asText());
    }

    @Test
    void cutOffOrBrokenAnswersGiveNoJson() throws Exception {
        answer = completion("{\"jobTitle\":\"Dev", "length");
        assertNull(ask().json());
        answer = completion("Sure! Here it is", "stop");
        assertNull(ask().json());
        answer = completion("", "stop");
        assertNull(ask().json());
        answer = "{}";
        assertNull(ask().json());
    }

    @Test
    void errorsFromTheProviderBecomeClearMessagesWithoutDetails() {
        answer = "{\"error\":{\"message\":\"secret detail\",\"code\":\"some_code\"}}";
        status = 429;
        retryAfter = "12";
        assertTrue(failure().contains("busy"));
        retryAfter = "3000";
        assertTrue(failure().contains("limit"));
        retryAfter = null;
        status = 413;
        assertTrue(failure().contains("too much text"));
        for (int code : new int[]{400, 401, 500, 503}) {
            status = code;
            assertEquals("The AI is not available right now. Please try again later.", failure());
        }
    }

    @Test
    void aSlowProviderDoesNotBlockForever() throws Exception {
        answer = completion("{}", "stop");
        delayMs = 3000;
        assertTimeout(java.time.Duration.ofMillis(2500), this::failure);
    }

    @Test
    void isOffWithoutAKeyOrWhenSwitchedOff() {
        assertTrue(client(true, "key").isEnabled());
        assertFalse(client(true, "  ").isEnabled());
        assertFalse(client(false, "key").isEnabled());
        assertThrows(ServiceUnavailableException.class,
                () -> client(false, "key").askForJson("a", "b", "c", json.createObjectNode(), 1));
        assertNull(sent);
    }
}
