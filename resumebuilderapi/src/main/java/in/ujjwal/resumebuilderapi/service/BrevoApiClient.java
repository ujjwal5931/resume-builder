package in.ujjwal.resumebuilderapi.service;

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
import java.util.Map;

/** Small client for Brevo's "send transactional email" web API. */
@Component
@Slf4j
public class BrevoApiClient {

    private static final String URL = "https://api.brevo.com/v3/smtp/email";

    private final String apiKey;
    private final RestClient restClient;

    public BrevoApiClient(@Value("${app.mail.brevo-api-key:}") String apiKey) {
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(Duration.ofSeconds(15));
        this.restClient = RestClient.builder().requestFactory(factory).build();
    }

    public boolean isEnabled() {
        return !apiKey.isEmpty();
    }

    public void send(Map<String, Object> payload) {
        try {
            restClient.post()
                    .uri(URL)
                    .header("api-key", apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientResponseException e) {
            log.error("Brevo API refused the email: {} {}", e.getStatusCode(), e.getResponseBodyAsString());
            throw new ServiceUnavailableException("The email could not be sent. Please try again later.");
        } catch (RestClientException e) {
            log.error("Could not reach the Brevo API: {}", e.getMessage());
            throw new ServiceUnavailableException("The email could not be sent. Please try again later.");
        }
    }
}
