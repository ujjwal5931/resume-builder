package in.ujjwal.resumebuilderapi.util;

import in.ujjwal.resumebuilderapi.document.Resume;

import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * The part of a resume that the AI may see, as plain text.
 *
 * Left out on purpose: name, contact details, photo, links, and the names of companies and colleges.
 * Emails, phone numbers, links and the person's name are also removed from the free text.
 *
 * @param full     everything that is sent
 * @param work     only jobs and projects: shows a skill was used, not just listed
 * @param skills   the skills list
 * @param months   months of work, counting overlapping jobs once
 * @param shortened true when the resume was too long and the end was left out
 */
public record ResumeText(String full, String work, List<String> skills, int months, boolean shortened) {

    public static final int MAX_CHARS = 8000;

    private static final Pattern EMAIL = Pattern.compile("[^\\s@<>()]+@[^\\s@<>()]+\\.[^\\s@<>()]+");
    private static final Pattern LINK = Pattern.compile(
            "(?i)\\b(?:https?://|www\\.)\\S+|\\b[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.[a-z]{2,}/\\S+");
    private static final Pattern PHONE = Pattern.compile("(?<![\\w.])\\+?\\(?\\d(?:[\\s()-]{0,2}\\d){9,14}(?!\\w)");
    private static final Pattern OUR_TAGS = Pattern.compile("(?i)</?\\s*(?:resume|job|text|answer)\\s*>");

    public static ResumeText of(Resume resume, YearMonth now) {
        String name = resume.getProfileInfo() == null ? "" : clean(resume.getProfileInfo().getFullName());
        List<String> skills = new ArrayList<>();
        for (Resume.Skill s : safe(resume.getSkills())) {
            addIfText(skills, redact(s.getName(), name));
        }

        StringBuilder jobs = new StringBuilder();
        for (Resume.WorkExperience w : safe(resume.getWorkExperience())) {
            addBlock(jobs, redact(w.getRole(), name), dates(w.getStartDate(), w.getEndDate()),
                    redact(w.getDescription(), name));
        }
        StringBuilder projects = new StringBuilder();
        for (Resume.Project p : safe(resume.getProjects())) {
            addBlock(projects, redact(p.getTitle(), name), "", redact(p.getDescription(), name));
        }
        StringBuilder education = new StringBuilder();
        for (Resume.Education e : safe(resume.getEducation())) {
            addBlock(education, redact(e.getDegree(), name), dates(e.getStartDate(), e.getEndDate()), "");
        }
        List<String> certificates = new ArrayList<>();
        for (Resume.Certification c : safe(resume.getCertifications())) {
            addIfText(certificates, redact(c.getTitle(), name));
        }
        List<String> languages = new ArrayList<>();
        for (Resume.Language l : safe(resume.getLanguages())) {
            addIfText(languages, redact(l.getName(), name));
        }

        StringBuilder all = new StringBuilder();
        if (resume.getProfileInfo() != null) {
            addSection(all, "ROLE WANTED", redact(resume.getProfileInfo().getDesignation(), name));
            addSection(all, "SUMMARY", redact(resume.getProfileInfo().getSummary(), name));
        }
        addSection(all, "SKILLS", String.join("\n", skills));
        addSection(all, "EDUCATION", education.toString());
        addSection(all, "CERTIFICATIONS", String.join("\n", certificates));
        addSection(all, "LANGUAGES", String.join("\n", languages));
        addSection(all, "EXPERIENCE", jobs.toString());
        addSection(all, "PROJECTS", projects.toString());

        String full = all.toString().trim();
        boolean shortened = full.length() > MAX_CHARS;
        return new ResumeText(shortened ? full.substring(0, MAX_CHARS) : full,
                jobs + "\n" + projects, skills, months(resume, now), shortened);
    }

    /** Removes emails, phone numbers, links and our own tags from text that goes to the AI. */
    public static String redact(String text) {
        String t = clean(text);
        t = EMAIL.matcher(t).replaceAll("[email]");
        t = LINK.matcher(t).replaceAll("[link]");
        t = PHONE.matcher(t).replaceAll("[phone]");
        return OUR_TAGS.matcher(t).replaceAll("");
    }

    /** The same, and also removes the person's name. */
    public static String redact(String text, String name) {
        String t = redact(text);
        if (name == null || name.length() < 3) {
            return t;
        }
        return Pattern.compile("(?<!\\p{L})" + Pattern.quote(name) + "(?!\\p{L})",
                Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE).matcher(t).replaceAll("[name]");
    }

    private static int months(Resume resume, YearMonth now) {
        Set<YearMonth> worked = new HashSet<>();
        for (Resume.WorkExperience w : safe(resume.getWorkExperience())) {
            YearMonth start = month(w.getStartDate(), 1);
            boolean stillThere = clean(w.getEndDate()).isEmpty();
            YearMonth end = stillThere ? now : month(w.getEndDate(), 12);
            if (start == null || end == null) {
                continue;
            }
            if (end.isAfter(now)) {
                end = now;
            }
            if (start.isBefore(end.minusYears(60))) {
                continue; // a typing mistake such as the year 0204
            }
            while (!start.isAfter(end)) {
                worked.add(start);
                start = start.plusMonths(1);
            }
        }
        return worked.size();
    }

    /** "2024-05", or only a year: then the given month of that year. */
    private static YearMonth month(String value, int monthIfMissing) {
        String v = clean(value);
        try {
            return v.matches("\\d{4}") ? YearMonth.of(Integer.parseInt(v), monthIfMissing) : YearMonth.parse(v);
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    private static String dates(String start, String end) {
        String from = clean(start);
        return from.isEmpty() ? "" : " (" + from + " to " + (clean(end).isEmpty() ? "now" : clean(end)) + ")";
    }

    private static void addBlock(StringBuilder out, String heading, String dates, String text) {
        if (heading.isEmpty() && text.isEmpty()) {
            return;
        }
        out.append(heading).append(dates).append('\n');
        if (!text.isEmpty()) {
            out.append(text).append('\n');
        }
    }

    private static void addSection(StringBuilder out, String title, String text) {
        if (!text.isBlank()) {
            out.append(title).append('\n').append(text.trim()).append("\n\n");
        }
    }

    private static void addIfText(List<String> list, String text) {
        if (!text.isEmpty()) {
            list.add(text);
        }
    }

    private static <T> List<T> safe(List<T> list) {
        return list == null ? List.of() : list.stream().filter(Objects::nonNull).toList();
    }

    private static String clean(String text) {
        return text == null ? "" : text.trim();
    }
}
