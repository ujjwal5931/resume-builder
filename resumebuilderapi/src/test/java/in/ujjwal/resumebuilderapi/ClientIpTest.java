package in.ujjwal.resumebuilderapi;

import in.ujjwal.resumebuilderapi.security.ClientIp;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;

class ClientIpTest {

    private MockHttpServletRequest request(String vercelHeader) {
        MockHttpServletRequest req = new MockHttpServletRequest();
        req.setRemoteAddr("10.0.0.5");
        if (vercelHeader != null) {
            req.addHeader("X-Vercel-Forwarded-For", vercelHeader);
        }
        return req;
    }

    @Test
    void ignoresTheHeaderLocally() {
        assertThat(new ClientIp(false).of(request("1.2.3.4"))).isEqualTo("10.0.0.5");
    }

    @Test
    void usesTheVisitorIpBehindVercel() {
        assertThat(new ClientIp(true).of(request("49.36.1.2, 76.76.21.9"))).isEqualTo("49.36.1.2");
        assertThat(new ClientIp(true).of(request("2401:4900::1"))).isEqualTo("2401:4900::1");
    }

    @Test
    void rejectsJunkInTheHeader() {
        assertThat(new ClientIp(true).of(request("<script>"))).isEqualTo("10.0.0.5");
        assertThat(new ClientIp(true).of(request("x".repeat(100)))).isEqualTo("10.0.0.5");
        assertThat(new ClientIp(true).of(request(null))).isEqualTo("10.0.0.5");
    }
}
