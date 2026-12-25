package in.ujjwal.resumebuilderapi.util;

import tools.jackson.databind.JsonNode;
import in.ujjwal.resumebuilderapi.dto.JobMatchResult;
import in.ujjwal.resumebuilderapi.dto.JobMatchResult.Advice;
import in.ujjwal.resumebuilderapi.dto.JobMatchResult.Item;
import in.ujjwal.resumebuilderapi.dto.JobMatchResult.Part;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Turns the AI's list of requirements into a result.
 *
 * The AI only lists what the job asks for and quotes the resume. This class checks that every quote is
 * really in the resume and then calculates the score, so the AI cannot invent evidence or choose a score.
 */
public final class JobMatchScorer {

    public static final String MATCH = "match";
    public static final String PARTIAL = "partial";
    public static final String NOT_FOUND = "not_found";

    private static final Set<String> KINDS = Set.of("skill", "duty", "education");
    private static final int MAX_ITEMS = 20;
    private static final int MAX_ADVICE = 4;
    private static final String[] NUMBER_WORDS =
            {"one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"};

    private JobMatchScorer() {
    }

    /** Returns null when the text had no requirements to compare with. */
    public static JobMatchResult score(JsonNode ai, ResumeText resume, String job) {
        List<Item> items = items(ai.path("requirements"), resume);
        List<Part> parts = new ArrayList<>();
        addSkills(parts, items);
        addExperience(parts, items, yearsAsked(ai.path("yearsRequired"), job), resume.months());
        addSkillsInUse(parts, items, resume);
        addEducation(parts, items);
        if (items.isEmpty() || parts.isEmpty()) {
            return null;
        }

        // A part the job says nothing about is left out, and the others count for more
        double points = 0;
        int weights = 0;
        for (Part part : parts) {
            points += part.score() * part.weight();
            weights += part.weight();
        }
        String title = ai.path("jobTitle").isString() ? cut(ai.path("jobTitle").asString(""), 120) : "";
        return new JobMatchResult(title, (int) Math.round(points / weights), parts, items,
                advice(ai.path("advice")), resume.shortened());
    }

    // ---------------- checking what the AI said ----------------

    private static List<Item> items(JsonNode list, ResumeText resume) {
        List<Item> items = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (JsonNode node : list) {
            String name = cut(node.path("name").asString(""), 100);
            String kind = node.path("kind").asString("");
            if (name.isEmpty() || !KINDS.contains(kind) || items.size() == MAX_ITEMS
                    || !seen.add(normalize(name))) {
                continue;
            }
            boolean required = node.path("required").asBoolean(true);
            String status = node.path("status").asString("");
            String evidence = cut(node.path("evidence").asString(""), 200);

            boolean claimed = MATCH.equals(status) || PARTIAL.equals(status);
            if ("skill".equals(kind) && isListed(resume.skills(), name)) {
                // The skills list has exactly this name, whatever the AI thought
                status = MATCH;
                evidence = claimed && isReal(resume, evidence) ? evidence : name;
            } else if (!claimed || !isReal(resume, evidence)) {
                status = NOT_FOUND;
                evidence = "";
            }
            items.add(new Item(name, kind, required, status, evidence));
        }
        return items;
    }

    private static boolean isReal(ResumeText resume, String quote) {
        return normalize(quote).length() < 2 ? isListed(resume.skills(), quote) : contains(resume.full(), quote);
    }

    private static boolean isListed(List<String> skills, String name) {
        String wanted = normalize(name);
        return !wanted.isEmpty() && skills.stream().anyMatch(s -> normalize(s).equals(wanted));
    }

    /** True when the words are in the text as whole words: "Java" is not in "JavaScript", "C" is not in "C++". */
    static boolean contains(String text, String words) {
        String t = normalize(text);
        String w = normalize(words);
        if (w.isEmpty()) {
            return false;
        }
        int at = t.indexOf(w);
        while (at >= 0) {
            int end = at + w.length();
            boolean startsWord = at == 0 || !isWordChar(t.charAt(at - 1)) || !isWordChar(w.charAt(0));
            boolean endsWord = end == t.length() || !isWordChar(t.charAt(end)) || !isWordChar(w.charAt(w.length() - 1));
            if (startsWord && endsWord) {
                return true;
            }
            at = t.indexOf(w, at + 1);
        }
        return false;
    }

    private static boolean isWordChar(char c) {
        return Character.isLetterOrDigit(c) || c == '+' || c == '#';
    }

    /** Same text whatever the capitals, spaces, line breaks, bullets and kind of quotes or dashes. */
    private static String normalize(String text) {
        return text.toLowerCase(Locale.ROOT)
                .replaceAll("[\\u2018\\u2019]", "'")
                .replaceAll("[\\u201C\\u201D]", "\"")
                .replaceAll("[\\u2010-\\u2015\\u2212]", "-")
                .replaceAll("(?m)^\\s*[-*\\u2022]\\s+", " ")
                .replaceAll("[\\s\\u00A0\\u202F]+", " ")
                .replaceAll("^[\\s\"'.,;:\\u2026]+|[\\s\"'.,;:\\u2026]+$", "");
    }

    /** The years the job asks for, but only if that number is really in the job description. */
    private static double yearsAsked(JsonNode node, String job) {
        double years = node.isNumber() ? node.asDouble() : 0;
        if (years <= 0 || years > 40) {
            return 0;
        }
        String number = years == Math.rint(years) ? String.valueOf((int) years) : String.valueOf(years);
        boolean asWord = years == Math.rint(years) && years <= 10 && contains(job, NUMBER_WORDS[(int) years - 1]);
        return asWord || job.matches("(?s).*(?<!\\d)" + number.replace(".", "\\.") + "(?!\\d).*") ? years : 0;
    }

    private static List<Advice> advice(JsonNode list) {
        List<Advice> advice = new ArrayList<>();
        for (JsonNode node : list) {
            String section = node.path("section").asString("");
            String text = cut(node.path("text").asString(""), 400);
            boolean known = AppConstants.SECTIONS.contains(section);
            if (known && !text.isEmpty() && advice.size() < MAX_ADVICE) {
                advice.add(new Advice(section, text));
            }
        }
        return advice;
    }

    // ---------------- the parts of the score ----------------

    private static void addSkills(List<Part> parts, List<Item> items) {
        List<Item> skills = ofKind(items, "skill");
        if (!skills.isEmpty()) {
            parts.add(new Part("skills", "Skills", percent(average(skills)), 45, found(skills)));
        }
    }

    private static void addExperience(List<Part> parts, List<Item> items, double years, int months) {
        List<Item> duties = ofKind(items, "duty");
        List<Double> scores = new ArrayList<>();
        List<String> reasons = new ArrayList<>();
        if (years > 0) {
            scores.add(Math.min(1, months / (years * 12)));
            reasons.add(duration(months) + " on the resume, " + duration((int) Math.round(years * 12)) + " asked");
        }
        if (!duties.isEmpty()) {
            scores.add(average(duties));
            reasons.add(found(duties).replace("found", "of the job's duties shown"));
        }
        if (!scores.isEmpty()) {
            double score = scores.stream().mapToDouble(Double::doubleValue).average().orElse(0);
            parts.add(new Part("experience", "Experience", percent(score), 25, String.join("; ", reasons)));
        }
    }

    /** A skill counts more when a job or project shows it in use, not only the skills list. */
    private static void addSkillsInUse(List<Part> parts, List<Item> items, ResumeText resume) {
        List<Item> skills = ofKind(items, "skill");
        List<Item> core = skills.stream().filter(Item::required).toList();
        if (core.isEmpty()) {
            core = skills;
        }
        if (core.isEmpty()) {
            return;
        }
        long used = core.stream().filter(i -> !NOT_FOUND.equals(i.status()))
                .filter(i -> contains(resume.work(), i.name()) || contains(resume.work(), i.evidence()))
                .count();
        parts.add(new Part("inUse", "Skills shown in use", percent((double) used / core.size()), 20,
                used + " of " + core.size() + " main skills appear in a job or project"));
    }

    private static void addEducation(List<Part> parts, List<Item> items) {
        List<Item> education = ofKind(items, "education");
        if (!education.isEmpty()) {
            parts.add(new Part("education", "Education", percent(average(education)), 10, found(education)));
        }
    }

    private static List<Item> ofKind(List<Item> items, String kind) {
        return items.stream().filter(i -> i.kind().equals(kind)).toList();
    }

    /** From 0 to 1. Required items count three times as much as optional ones. */
    private static double average(List<Item> items) {
        double points = 0;
        double weights = 0;
        for (Item item : items) {
            int weight = item.required() ? 3 : 1;
            weights += weight;
            if (MATCH.equals(item.status())) {
                points += weight;
            } else if (PARTIAL.equals(item.status())) {
                points += weight * 0.5;
            }
        }
        return points / weights;
    }

    private static String found(List<Item> items) {
        long match = items.stream().filter(i -> MATCH.equals(i.status())).count();
        long partial = items.stream().filter(i -> PARTIAL.equals(i.status())).count();
        return match + " of " + items.size() + " found" + (partial > 0 ? ", " + partial + " partly" : "");
    }

    private static String duration(int months) {
        if (months < 24) {
            return months == 1 ? "1 month" : months + " months";
        }
        double years = Math.round(months / 1.2) / 10.0;
        return (years == Math.rint(years) ? String.valueOf((int) years) : String.valueOf(years)) + " years";
    }

    private static int percent(double value) {
        return (int) Math.round(value * 100);
    }

    private static String cut(String text, int max) {
        String t = text.trim();
        return t.length() <= max ? t : t.substring(0, max).trim();
    }
}
