package in.ujjwal.resumebuilderapi;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.document.User;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class ResumeAccessTest extends IntegrationTestBase {

    private String createResume(Login l, String title) throws Exception {
        MvcResult r = mvc.perform(post("/api/resumes").header("Authorization", l.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content(toJson(Map.of("title", title))))
                .andExpect(status().isCreated()).andReturn();
        return body(r).get("id").asText();
    }

    private ObjectNode loadResume(Login l, String id) throws Exception {
        MvcResult r = mvc.perform(get("/api/resumes/" + id).header("Authorization", l.bearer()))
                .andExpect(status().isOk()).andReturn();
        return (ObjectNode) body(r);
    }

    @Test
    void usersCannotSeeOrChangeEachOthersResumes() throws Exception {
        Login alice = newUser("alice@test.com");
        Login bob = newUser("bob@test.com");
        String id = createResume(alice, "Alice CV");
        ObjectNode data = loadResume(alice, id);

        mvc.perform(get("/api/resumes/" + id).header("Authorization", bob.bearer())).andExpect(status().isNotFound());
        mvc.perform(put("/api/resumes/" + id).header("Authorization", bob.bearer())
                .contentType(MediaType.APPLICATION_JSON).content(data.toString())).andExpect(status().isNotFound());
        mvc.perform(delete("/api/resumes/" + id).header("Authorization", bob.bearer())).andExpect(status().isNotFound());
        mvc.perform(post("/api/resumes/" + id + "/duplicate").header("Authorization", bob.bearer())).andExpect(status().isNotFound());
        mvc.perform(put("/api/resumes/" + id + "/share").header("Authorization", bob.bearer())
                .contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":true}")).andExpect(status().isNotFound());

        // Bob's list never contains Alice's resume
        MvcResult list = mvc.perform(get("/api/resumes").header("Authorization", bob.bearer())).andExpect(status().isOk()).andReturn();
        assertThat(body(list).size()).isZero();
        assertThat(resumeRepository.findById(id)).isPresent();
    }

    @Test
    void protectedFieldsCannotBeOverwritten() throws Exception {
        Login alice = newUser("mass@test.com");
        Login bob = newUser("mass2@test.com");
        String id = createResume(alice, "CV");
        ObjectNode data = loadResume(alice, id);
        data.put("userId", bob.userId());
        data.put("shared", true);
        data.put("shareId", "attackerChosenId");
        data.put("viewCount", 99999);

        mvc.perform(put("/api/resumes/" + id).header("Authorization", alice.bearer())
                .contentType(MediaType.APPLICATION_JSON).content(data.toString())).andExpect(status().isOk());

        Resume saved = resumeRepository.findById(id).orElseThrow();
        assertThat(saved.getUserId()).isEqualTo(alice.userId());
        assertThat(saved.getShared()).isFalse();
        assertThat(saved.getShareId()).isNull();
        assertThat(saved.getViewCount()).isZero();
    }

    @Test
    void dangerousLinksAreRejectedAndPlainDomainsAreFixed() throws Exception {
        Login l = newUser("links@test.com");
        String id = createResume(l, "CV");
        ObjectNode data = loadResume(l, id);

        ((ObjectNode) data.get("contactInfo")).put("github", "javascript:alert(document.cookie)");
        mvc.perform(put("/api/resumes/" + id).header("Authorization", l.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content(data.toString()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Links must start with http:// or https://"));

        ((ObjectNode) data.get("contactInfo")).put("github", "github.com/me");
        MvcResult ok = mvc.perform(put("/api/resumes/" + id).header("Authorization", l.bearer())
                .contentType(MediaType.APPLICATION_JSON).content(data.toString())).andExpect(status().isOk()).andReturn();
        assertThat(body(ok).get("contactInfo").get("github").asText()).isEqualTo("https://github.com/me");
    }

    @Test
    void basicUsersCannotSavePremiumTemplates() throws Exception {
        Login l = newUser("basic@test.com");
        String id = createResume(l, "CV");
        ObjectNode data = loadResume(l, id);
        ((ObjectNode) data.get("template")).put("theme", "04");
        mvc.perform(put("/api/resumes/" + id).header("Authorization", l.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content(data.toString()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("This template needs a Premium plan"));

        User u = userRepository.findById(l.userId()).orElseThrow();
        u.setSubscriptionPlan("premium");
        userRepository.save(u);
        mvc.perform(put("/api/resumes/" + id).header("Authorization", l.bearer())
                .contentType(MediaType.APPLICATION_JSON).content(data.toString())).andExpect(status().isOk());
    }

    @Test
    void publicShareLinkOnlyWorksWhileEnabledAndHidesPrivateData() throws Exception {
        Login l = newUser("share@test.com");
        String id = createResume(l, "Shared CV");

        MvcResult on = mvc.perform(put("/api/resumes/" + id + "/share").header("Authorization", l.bearer())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":true}"))
                .andExpect(status().isOk()).andReturn();
        String shareId = body(on).get("shareId").asText();
        assertThat(shareId).isNotEqualTo(id).hasSizeGreaterThanOrEqualTo(12);

        // anyone (no token) can view it
        MvcResult pub = mvc.perform(get("/api/public/resumes/" + shareId))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andReturn();
        JsonNode b = body(pub);
        assertThat(b.get("title").asText()).isEqualTo("Shared CV");
        assertThat(b.has("userId")).isFalse();
        assertThat(b.has("id")).isFalse();
        assertThat(pub.getResponse().getContentAsString()).doesNotContain(l.userId()).doesNotContain(id);

        mvc.perform(get("/api/public/resumes/" + shareId)).andExpect(jsonPath("$.viewCount").value(2));

        // turning it off makes the link disappear
        mvc.perform(put("/api/resumes/" + id + "/share").header("Authorization", l.bearer())
                .contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":false}")).andExpect(status().isOk());
        mvc.perform(get("/api/public/resumes/" + shareId)).andExpect(status().isNotFound());

        // made-up or malicious ids just 404
        mvc.perform(get("/api/public/resumes/doesnotexist123")).andExpect(status().isNotFound());
        mvc.perform(get("/api/public/resumes/" + id)).andExpect(status().isNotFound());
        mvc.perform(get("/api/public/resumes/{x}", "{\"$ne\":null}")).andExpect(status().isNotFound());
    }

    @Test
    void duplicateCreatesAPrivateCopy() throws Exception {
        Login l = newUser("dup@test.com");
        String id = createResume(l, "Original");
        mvc.perform(put("/api/resumes/" + id + "/share").header("Authorization", l.bearer())
                .contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":true}")).andExpect(status().isOk());

        MvcResult copy = mvc.perform(post("/api/resumes/" + id + "/duplicate").header("Authorization", l.bearer()))
                .andExpect(status().isCreated()).andReturn();
        JsonNode c = body(copy);
        assertThat(c.get("title").asText()).isEqualTo("Copy of Original");
        assertThat(c.get("shared").asBoolean()).isFalse();
        assertThat(c.get("shareId").isNull()).isTrue();
    }

    @Test
    void uploadsMustBeRealImages() throws Exception {
        Login l = newUser("upload@test.com");
        String id = createResume(l, "CV");
        MockMultipartFile fakePng = new MockMultipartFile("thumbnail", "evil.png", "image/png",
                "<script>alert(1)</script>".getBytes());
        mvc.perform(multipart("/api/resumes/" + id + "/upload-images").file(fakePng)
                        .with(r -> { r.setMethod("PUT"); return r; })
                        .header("Authorization", l.bearer()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Only PNG, JPG or WEBP images are allowed"));

        MockMultipartFile publicFake = new MockMultipartFile("image", "x.svg", "image/svg+xml", "<svg onload=alert(1)>".getBytes());
        mvc.perform(multipart("/api/auth/upload-image").file(publicFake)).andExpect(status().isBadRequest());
    }

    @Test
    void sectionOrderIsCleanedUp() throws Exception {
        Login l = newUser("order@test.com");
        String id = createResume(l, "CV");
        ObjectNode data = loadResume(l, id);
        data.putArray("sectionOrder").add("projects").add("hack").add("projects").add("summary");
        MvcResult ok = mvc.perform(put("/api/resumes/" + id).header("Authorization", l.bearer())
                .contentType(MediaType.APPLICATION_JSON).content(data.toString())).andExpect(status().isOk()).andReturn();
        JsonNode order = body(ok).get("sectionOrder");
        assertThat(order.get(0).asText()).isEqualTo("projects");
        assertThat(order.get(1).asText()).isEqualTo("summary");
        assertThat(order.size()).isEqualTo(8);
        assertThat(order.toString()).doesNotContain("hack");
    }

    @Test
    void timesAreSentInUtcSoEveryTimeZoneShowsTheRightAge() throws Exception {
        java.util.TimeZone original = java.util.TimeZone.getDefault();
        try {
            // Pretend the server runs in a different zone, like a cloud host on UTC
            java.util.TimeZone.setDefault(java.util.TimeZone.getTimeZone("America/New_York"));
            Login alice = newUser("tz@test.com");
            String id = createResume(alice, "CV");
            ObjectNode data = loadResume(alice, id);
            String updatedAt = data.get("updatedAt").asText();
            assertThat(updatedAt).endsWith("Z");
            long ageSeconds = java.time.Duration.between(java.time.Instant.parse(updatedAt), java.time.Instant.now()).getSeconds();
            assertThat(ageSeconds).isBetween(-5L, 60L);
        } finally {
            java.util.TimeZone.setDefault(original);
        }
    }
}
