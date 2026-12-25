package in.ujjwal.resumebuilderapi;

import in.ujjwal.resumebuilderapi.document.Portfolio;
import in.ujjwal.resumebuilderapi.document.Resume;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class PortfolioTest extends IntegrationTestBase {

    private String resume(Login l, String name) {
        return resumeRepository.save(Resume.builder().userId(l.userId()).title("Private title")
                .profileInfo(Resume.ProfileInfo.builder().fullName(name).designation("Developer").summary("I build APIs.")
                        .profilePreviewUrl("https://img.test/me.png").build())
                .contactInfo(Resume.ContactInfo.builder().email("asha@private.com").phone("+91 98765 43210")
                        .location("Secretville").github("https://github.com/asha").build())
                .workExperience(List.of(Resume.WorkExperience.builder().company("Hidden Corp").build()))
                .skills(List.of(new Resume.Skill("Java", 80), new Resume.Skill("", 0)))
                .projects(List.of(new Resume.Project("Tracker", "- Live map", "", "https://tracker.dev"), new Resume.Project()))
                .build()).getId();
    }

    private ResultActions save(Login l, String resumeId, String address, boolean published, Map<String, Object> more) throws Exception {
        Map<String, Object> body = new HashMap<>(Map.of("design", "paper", "published", published, "address", address));
        body.put("resumeId", resumeId);
        body.putAll(more);
        return mvc.perform(put("/api/portfolio").header("Authorization", l.bearer())
                .contentType(MediaType.APPLICATION_JSON).content(toJson(body)));
    }

    private ResultActions visit(String address) throws Exception {
        return mvc.perform(get("/api/public/portfolios/" + address));
    }

    @Test
    void nothingIsPublicUntilItIsPublished() throws Exception {
        Login asha = newUser("asha@test.com");
        mvc.perform(get("/api/portfolio")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/portfolio").header("Authorization", asha.bearer())).andExpect(status().isOk())
                .andExpect(jsonPath("$.published").value(false)).andExpect(jsonPath("$.showEmail").value(false));
        String id = resume(asha, "Asha Rao");

        save(asha, id, "asha-rao", false, Map.of()).andExpect(status().isOk());
        visit("asha-rao").andExpect(status().isNotFound());
        save(asha, id, " Asha-Rao ", true, Map.of()).andExpect(status().isOk()).andExpect(jsonPath("$.address").value("asha-rao"));
        visit("ASHA-RAO").andExpect(status().isOk());
        save(asha, id, "asha-rao", false, Map.of()).andExpect(status().isOk());
        visit("asha-rao").andExpect(status().isNotFound());
        assertThat(mongoTemplate.findAll(Portfolio.class)).hasSize(1);
    }

    @Test
    void visitorsOnlySeeWhatTheOwnerChose() throws Exception {
        Login asha = newUser("asha@test.com");
        String id = resume(asha, "Asha Rao");
        save(asha, id, "asha", true, Map.of()).andExpect(status().isOk());
        MvcResult page = visit("asha").andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store")).andExpect(header().string("X-Robots-Tag", "noindex"))
                .andExpect(jsonPath("$.fullName").value("Asha Rao")).andExpect(jsonPath("$.skills.length()").value(1))
                .andExpect(jsonPath("$.projects.length()").value(1)).andExpect(jsonPath("$.github").value("https://github.com/asha"))
                .andReturn();
        assertThat(page.getResponse().getContentAsString()).doesNotContain("private.com", "98765", "me.png", "Secretville",
                "Hidden Corp", "Private title", asha.userId(), id);

        save(asha, id, "asha", true, Map.of("showEmail", true, "showPhone", true, "showPhoto", true)).andExpect(status().isOk());
        visit("asha").andExpect(jsonPath("$.email").value("asha@private.com"))
                .andExpect(jsonPath("$.phone").value("+91 98765 43210")).andExpect(jsonPath("$.photo").value("https://img.test/me.png"));
    }

    @Test
    void aPageCannotUseSomeoneElsesResumeOrAddress() throws Exception {
        Login asha = newUser("asha@test.com");
        Login bob = newUser("bob@test.com");
        String hers = resume(asha, "Asha Rao");
        save(asha, hers, "asha", true, Map.of()).andExpect(status().isOk());

        save(bob, hers, "bob", true, Map.of()).andExpect(status().isNotFound());
        String his = resume(bob, "Bob");
        save(bob, his, "asha", true, Map.of()).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("That address is taken. Try another one."));
        visit("asha").andExpect(jsonPath("$.fullName").value("Asha Rao"));
        // Two pages without an address don't count as the same address
        save(bob, his, "", false, Map.of()).andExpect(status().isOk());
        save(asha, hers, "", false, Map.of()).andExpect(status().isOk());
    }

    @Test
    void badSettingsAreRefused() throws Exception {
        Login asha = newUser("asha@test.com");
        String id = resume(asha, "Asha Rao");
        for (String bad : new String[]{"", "ab", "a--b", "-abc", "abc-", "a/b/c", "asha rao", "ashä", "a".repeat(31)}) {
            save(asha, id, bad, true, Map.of()).andExpect(status().isBadRequest());
        }
        save(asha, id, "asha", true, Map.of("design", "other")).andExpect(status().isBadRequest());
        save(asha, null, "asha", true, Map.of()).andExpect(status().isBadRequest());
        save(asha, resume(asha, " "), "asha", true, Map.of()).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Add your name to this resume first"));
    }

    @Test
    void thePageGoesWithTheResumeAndTheAccount() throws Exception {
        Login asha = newUser("asha@test.com");
        String first = resume(asha, "Asha Rao");
        save(asha, first, "asha", true, Map.of()).andExpect(status().isOk());
        mvc.perform(delete("/api/resumes/" + resume(asha, "Other")).header("Authorization", asha.bearer())).andExpect(status().isOk());
        visit("asha").andExpect(status().isOk());

        mvc.perform(delete("/api/resumes/" + first).header("Authorization", asha.bearer())).andExpect(status().isOk());
        visit("asha").andExpect(status().isNotFound());
        mvc.perform(get("/api/portfolio").header("Authorization", asha.bearer())).andExpect(jsonPath("$.published").value(false))
                .andExpect(jsonPath("$.address").value("asha")).andExpect(jsonPath("$.resumeId").value(org.hamcrest.Matchers.nullValue()));

        mvc.perform(delete("/api/auth/account").header("Authorization", asha.bearer()).contentType(MediaType.APPLICATION_JSON)
                .content(toJson(Map.of("password", STRONG_PASSWORD)))).andExpect(status().isOk());
        assertThat(mongoTemplate.findAll(Portfolio.class)).isEmpty();
    }
}
