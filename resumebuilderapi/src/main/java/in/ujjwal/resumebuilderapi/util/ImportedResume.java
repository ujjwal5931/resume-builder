package in.ujjwal.resumebuilderapi.util;

import tools.jackson.databind.JsonNode;
import in.ujjwal.resumebuilderapi.document.Resume;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * One file on its way to becoming a resume. Finds the name and contact details, prepares the text for the AI
 * without them, and builds the resume from the AI's answer. Only text that is really in the file is used.
 */
public class ImportedResume {

    private static final Pattern LINK_MARK = Pattern.compile("\\[link (\\d{1,3})]");
    private static final Pattern EMAIL = Pattern.compile("[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\\.[A-Za-z0-9-]+)+");
    private static final Pattern NOT_A_NAME = Pattern.compile(
            "(?i).*\\b(resume|résumé|curriculum|vitae|cv|profile|summary|developer|engineer|student|intern|manager|analyst|designer|experience|education|skills|contact)\\b.*");

    private final String source;   // letters and digits of the whole file, to look things up in
    private final String forAi;
    private final boolean shortened;
    private final List<String> visibleLinks = new ArrayList<>();
    private final Resume.ContactInfo contact;
    private final String name;
    private final boolean nameFound;
    private int leftOut;
    private boolean empty = true;

    public ImportedResume(FileText file, String accountName, String accountEmail) {
        String text = file.text().replace("\u0000", "").replaceAll("\\R", "\n")
                .replaceAll("[^\\S\\n]+|[\\u00A0\\u200B]+", " ").replaceAll(" ?\n[ \n]*", "\n")
                .replaceAll("\\S{300}", "$0 ").trim(); // the patterns below are slow on endless words
        source = letters(text);

        Matcher m = ResumeText.LINK.matcher(text);
        StringBuilder marked = new StringBuilder();
        while (m.find()) {
            visibleLinks.add(m.group().replaceAll("[.,;)]+$", ""));
            m.appendReplacement(marked, "[link " + visibleLinks.size() + "]");
        }
        m.appendTail(marked);

        List<String> all = new ArrayList<>(visibleLinks);
        all.addAll(file.links());
        String email = first(EMAIL, text);
        contact = Resume.ContactInfo.builder()
                .email(email.isEmpty() ? accountEmail : email)
                .phone(phone(text))
                .linkedIn(link(all, "(?i)^(https?://)?([a-z]+\\.)?linkedin\\.com/.+"))
                .github(link(all, "(?i)^(https?://)?(www\\.)?github\\.com/[^/]+/?$"))
                .build();

        String found = findName(text);
        nameFound = !found.isEmpty();
        name = nameFound ? found : accountName;

        String clean = ResumeText.redact(ResumeText.redact(marked.toString(), name), accountName);
        shortened = clean.length() > ResumeText.MAX_CHARS;
        forAi = shortened ? clean.substring(0, ResumeText.MAX_CHARS) : clean;
    }

    public String textForAi() {
        return forAi;
    }

    /** True when the answer held no job, project, course or skill from the file. */
    public boolean isEmpty() {
        return empty;
    }

    public List<String> notes() {
        List<String> notes = new ArrayList<>();
        if (!nameFound) {
            notes.add("We couldn't find your name in the file, so we used the name of your account.");
        }
        if (shortened) {
            notes.add("The file is long, so the end of it was not imported.");
        }
        if (leftOut > 0) {
            notes.add((leftOut == 1 ? "1 text was" : leftOut + " texts were")
                    + " left out because we couldn't find the same words in your file.");
        }
        notes.add("Compare each section with your file: something may be missing or in the wrong place.");
        return notes;
    }

    public Resume build(JsonNode answer, String title) {
        Resume r = new Resume();
        r.setTitle(title);
        r.setContactInfo(contact);
        contact.setLocation(known(answer.path("location"), false));
        r.setProfileInfo(Resume.ProfileInfo.builder().fullName(name)
                .designation(known(answer.path("headline"), false))
                .summary(lines(answer.path("summary"), " ")).build());

        List<Resume.WorkExperience> work = new ArrayList<>();
        for (JsonNode n : items(answer, "work")) {
            Resume.WorkExperience w = new Resume.WorkExperience(known(n.path("company"), true), known(n.path("role"), true),
                    date(n.path("start")), date(n.path("end")), lines(n.path("points"), "\n"));
            if (any(w.getCompany(), w.getRole(), w.getDescription())) work.add(w);
        }
        List<Resume.Project> projects = new ArrayList<>();
        for (JsonNode n : items(answer, "projects")) {
            Resume.Project p = Resume.Project.builder().title(known(n.path("title"), true))
                    .description(lines(n.path("points"), "\n")).github("").liveDemo("").build();
            for (JsonNode mark : n.path("links")) {
                String url = visibleLink(mark.asString(""));
                if (url.toLowerCase().contains("github.com/")) p.setGithub(url);
                else if (!url.isEmpty()) p.setLiveDemo(url);
            }
            if (any(p.getTitle(), p.getDescription())) projects.add(p);
        }
        List<Resume.Education> education = new ArrayList<>();
        for (JsonNode n : items(answer, "education")) {
            Resume.Education e = new Resume.Education(known(n.path("degree"), true), known(n.path("institution"), true),
                    date(n.path("start")), date(n.path("end")));
            if (any(e.getDegree(), e.getInstitution())) education.add(e);
        }
        List<Resume.Certification> certificates = new ArrayList<>();
        for (JsonNode n : items(answer, "certifications")) {
            String year = date(n.path("year"));
            Resume.Certification c = new Resume.Certification(known(n.path("title"), true), known(n.path("issuer"), true),
                    year.length() > 4 ? year.substring(0, 4) : year);
            if (any(c.getTitle())) certificates.add(c);
        }
        List<Resume.Skill> skills = new ArrayList<>();
        for (JsonNode n : items(answer, "skills")) {
            String skill = known(n, true);
            if (!skill.isEmpty()) skills.add(new Resume.Skill(skill, 0));
        }
        List<Resume.Language> languages = new ArrayList<>();
        for (JsonNode n : items(answer, "languages")) {
            String language = known(n, true);
            if (!language.isEmpty()) languages.add(new Resume.Language(language, 0));
        }
        List<String> interests = new ArrayList<>();
        for (JsonNode n : items(answer, "interests")) {
            String interest = known(n, true);
            if (!interest.isEmpty()) interests.add(interest);
        }

        empty = work.isEmpty() && projects.isEmpty() && education.isEmpty() && skills.isEmpty();
        // An empty form in each section, the same as in a new resume
        if (work.isEmpty()) work.add(new Resume.WorkExperience());
        if (projects.isEmpty()) projects.add(new Resume.Project());
        if (education.isEmpty()) education.add(new Resume.Education());
        if (certificates.isEmpty()) certificates.add(new Resume.Certification());
        if (skills.isEmpty()) skills.add(new Resume.Skill(null, 0));
        if (languages.isEmpty()) languages.add(new Resume.Language(null, 0));
        if (interests.isEmpty()) interests.add("");
        r.setWorkExperience(work);
        r.setProjects(projects);
        r.setEducation(education);
        r.setCertifications(certificates);
        r.setSkills(skills);
        r.setLanguages(languages);
        r.setInterests(interests);
        return r;
    }

    // ---------- checking the answer ----------

    private static List<JsonNode> items(JsonNode answer, String field) {
        List<JsonNode> out = new ArrayList<>();
        for (JsonNode n : answer.path(field)) {
            if (out.size() < ResumeSanitizer.MAX_ITEMS) out.add(n);
        }
        return out;
    }

    /** The text if the file has the same letters and digits in the same order, otherwise "". */
    private String known(JsonNode node, boolean count) {
        String value = LINK_MARK.matcher(node.asString("")).replaceAll("").replaceAll("\\[(?:email|phone|name|link)]", "").trim();
        String key = letters(value);
        if (key.isEmpty()) {
            // "C++" and "C#" are still letters; what is left here is only punctuation
            return "";
        }
        if (!source.contains(key)) {
            if (count) leftOut++;
            return "";
        }
        return value;
    }

    private String lines(JsonNode list, String between) {
        List<String> out = new ArrayList<>();
        for (JsonNode n : list) {
            String line = known(n, true).replaceAll("\\s+", " ").replaceFirst("^[-*•–▪●◦]\\s*", "");
            if (!line.isEmpty()) out.add(between.equals("\n") ? "- " + line : line);
        }
        return String.join(between, out);
    }

    /** "2024-05" or "2024". The year must be in the file, also when it is written there as '24. */
    private String date(JsonNode node) {
        String v = node.asString("").trim();
        if (!v.matches("(19|20)\\d{2}(-(0[1-9]|1[0-2]))?") || !source.contains(v.substring(2, 4))) return "";
        return v;
    }

    private String visibleLink(String mark) {
        Matcher m = LINK_MARK.matcher(mark);
        if (!m.find()) return "";
        int number = Integer.parseInt(m.group(1));
        return number < 1 || number > visibleLinks.size() ? "" : visibleLinks.get(number - 1);
    }

    private static boolean any(String... values) {
        for (String v : values) {
            if (!v.isEmpty()) return true;
        }
        return false;
    }

    /** Only letters and digits, so line breaks, hyphens and bullets make no difference. */
    private static String letters(String value) {
        return value.toLowerCase().replaceAll("[^\\p{L}\\p{N}]", "");
    }

    // ---------- name and contact ----------

    /** One of the first lines, when it looks like a name: 2 to 4 words of letters. */
    private static String findName(String text) {
        String[] lines = text.split("\n");
        for (int i = 0; i < Math.min(3, lines.length); i++) {
            String line = lines[i].trim();
            if (line.length() <= 50 && line.matches("[\\p{L}\\p{M}.'’-]+( [\\p{L}\\p{M}.'’-]+){1,3}")
                    && !NOT_A_NAME.matcher(line).matches()) {
                return line;
            }
        }
        return "";
    }

    private static String first(Pattern pattern, String text) {
        Matcher m = pattern.matcher(text);
        return m.find() ? m.group() : "";
    }

    private static String phone(String text) {
        String found = first(ResumeText.PHONE, text).replaceAll("[^0-9+() -]", " ").trim();
        return found.length() > 25 ? "" : found;
    }

    private static String link(List<String> links, String pattern) {
        for (String link : links) {
            if (link.matches(pattern) && link.length() <= ResumeSanitizer.MEDIUM) return link;
        }
        return "";
    }
}
