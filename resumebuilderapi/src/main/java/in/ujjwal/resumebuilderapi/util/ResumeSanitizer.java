package in.ujjwal.resumebuilderapi.util;

import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.exception.BadRequestException;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Cleans everything a user sends for a resume BEFORE it is saved:
 *  - trims text and limits its length
 *  - limits how many items a list can have
 *  - only allows http(s) links (blocks "javascript:" and "data:" links that could run code)
 *  - only allows known templates, fonts, spacing and #RRGGBB colours
 * React already escapes text when showing it, so there is no HTML injection,
 * but links and sizes still need checking on the server.
 */
public final class ResumeSanitizer {

    public static final int SHORT = 120;
    public static final int MEDIUM = 300;
    public static final int LONG = 3000;
    public static final int MAX_ITEMS = 30;

    private static final Pattern HEX_COLOR = Pattern.compile("^#[0-9a-fA-F]{6}$");
    private static final Pattern HAS_SCHEME = Pattern.compile("^[a-zA-Z][a-zA-Z0-9+.-]*:");
    private static final Pattern PHONE = Pattern.compile("^[0-9+()\\-\\s]{0,25}$");
    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");

    private ResumeSanitizer() {
    }

    public static Resume sanitize(Resume in) {
        if (in == null) {
            throw new BadRequestException("Resume data is missing");
        }
        Resume out = new Resume();
        out.setTitle(requireText(in.getTitle(), "Title"));
        out.setTemplate(template(in.getTemplate()));

        Resume.ProfileInfo p = in.getProfileInfo() == null ? new Resume.ProfileInfo() : in.getProfileInfo();
        out.setProfileInfo(Resume.ProfileInfo.builder()
                .profilePreviewUrl(imageUrl(p.getProfilePreviewUrl()))
                .fullName(text(p.getFullName(), SHORT))
                .designation(text(p.getDesignation(), SHORT))
                .summary(text(p.getSummary(), LONG))
                .build());

        Resume.ContactInfo c = in.getContactInfo() == null ? new Resume.ContactInfo() : in.getContactInfo();
        String email = text(c.getEmail(), SHORT);
        if (!email.isEmpty() && !EMAIL.matcher(email).matches()) {
            throw new BadRequestException("Contact email is not valid");
        }
        String phone = text(c.getPhone(), 25);
        if (!PHONE.matcher(phone).matches()) {
            throw new BadRequestException("Phone number can only contain digits, spaces and + ( ) -");
        }
        out.setContactInfo(Resume.ContactInfo.builder()
                .email(email)
                .phone(phone)
                .location(text(c.getLocation(), SHORT))
                .linkedIn(url(c.getLinkedIn()))
                .github(url(c.getGithub()))
                .website(url(c.getWebsite()))
                .build());

        List<Resume.WorkExperience> work = new ArrayList<>();
        for (Resume.WorkExperience w : limit(in.getWorkExperience())) {
            if (w == null) continue;
            work.add(Resume.WorkExperience.builder()
                    .company(text(w.getCompany(), SHORT)).role(text(w.getRole(), SHORT))
                    .startDate(date(w.getStartDate())).endDate(date(w.getEndDate()))
                    .description(text(w.getDescription(), LONG)).build());
        }
        out.setWorkExperience(work);

        List<Resume.Education> edu = new ArrayList<>();
        for (Resume.Education e : limit(in.getEducation())) {
            if (e == null) continue;
            edu.add(Resume.Education.builder()
                    .degree(text(e.getDegree(), SHORT)).institution(text(e.getInstitution(), SHORT))
                    .startDate(date(e.getStartDate())).endDate(date(e.getEndDate())).build());
        }
        out.setEducation(edu);

        List<Resume.Skill> skills = new ArrayList<>();
        for (Resume.Skill s : limit(in.getSkills())) {
            if (s == null) continue;
            skills.add(new Resume.Skill(text(s.getName(), 60), progress(s.getProgress())));
        }
        out.setSkills(skills);

        List<Resume.Project> projects = new ArrayList<>();
        for (Resume.Project pr : limit(in.getProjects())) {
            if (pr == null) continue;
            projects.add(Resume.Project.builder()
                    .title(text(pr.getTitle(), SHORT)).description(text(pr.getDescription(), LONG))
                    .github(url(pr.getGithub())).liveDemo(url(pr.getLiveDemo())).build());
        }
        out.setProjects(projects);

        List<Resume.Certification> certs = new ArrayList<>();
        for (Resume.Certification ce : limit(in.getCertifications())) {
            if (ce == null) continue;
            certs.add(Resume.Certification.builder()
                    .title(text(ce.getTitle(), SHORT)).issuer(text(ce.getIssuer(), SHORT))
                    .year(text(ce.getYear(), 10)).build());
        }
        out.setCertifications(certs);

        List<Resume.Language> langs = new ArrayList<>();
        for (Resume.Language l : limit(in.getLanguages())) {
            if (l == null) continue;
            langs.add(new Resume.Language(text(l.getName(), 60), progress(l.getProgress())));
        }
        out.setLanguages(langs);

        List<String> interests = new ArrayList<>();
        for (String i : limit(in.getInterests())) {
            interests.add(text(i, 60));
        }
        out.setInterests(interests);

        out.setSectionOrder(sectionOrder(in.getSectionOrder()));
        return out;
    }

    // ---------------- field helpers ----------------

    public static String text(String value, int max) {
        if (value == null) return "";
        String v = value.replace("\u0000", "").trim();
        return v.length() > max ? v.substring(0, max) : v;
    }

    private static String requireText(String value, String field) {
        String v = text(value, SHORT);
        if (v.isEmpty()) {
            throw new BadRequestException(field + " is required");
        }
        return v;
    }

    /** "github.com/me" becomes "https://github.com/me". Anything with another scheme is rejected. */
    public static String url(String value) {
        return url(value, MEDIUM);
    }

    public static String url(String value, int max) {
        String v = text(value, max);
        if (v.isEmpty()) return "";
        String lower = v.toLowerCase();
        if (lower.startsWith("https://") || lower.startsWith("http://")) {
            return v;
        }
        if (HAS_SCHEME.matcher(v).find() && !lower.matches("^[a-z0-9.-]+:\\d+.*")) {
            throw new BadRequestException("Links must start with http:// or https://");
        }
        return "https://" + v;
    }

    private static String imageUrl(String value) {
        String v = text(value, MEDIUM);
        if (v.isEmpty()) return "";
        if (!v.toLowerCase().startsWith("https://") && !v.toLowerCase().startsWith("http://")) {
            return ""; // temporary "blob:" previews etc. are dropped
        }
        return v;
    }

    private static String date(String value) {
        String v = text(value, 10);
        if (v.isEmpty() || v.matches("^\\d{4}(-\\d{2})?$")) return v;
        throw new BadRequestException("Dates must look like 2024-05");
    }

    private static Integer progress(Integer value) {
        if (value == null) return 0;
        return Math.max(0, Math.min(100, value));
    }

    private static <T> List<T> limit(List<T> list) {
        if (list == null) return new ArrayList<>();
        if (list.size() > MAX_ITEMS) {
            throw new BadRequestException("Too many items in one section (max " + MAX_ITEMS + ")");
        }
        return list;
    }

    private static Resume.Template template(Resume.Template t) {
        Resume.Template in = t == null ? new Resume.Template() : t;
        String theme = in.getTheme() != null && AppConstants.ALL_TEMPLATES.contains(in.getTheme()) ? in.getTheme() : AppConstants.DEFAULT_THEME;

        List<String> colors = new ArrayList<>();
        if (in.getColorPalette() != null && in.getColorPalette().size() == 5) {
            for (String color : in.getColorPalette()) {
                if (color == null || !HEX_COLOR.matcher(color).matches()) {
                    colors = new ArrayList<>(AppConstants.DEFAULT_COLORS);
                    break;
                }
                colors.add(color);
            }
        } else {
            colors = new ArrayList<>(AppConstants.DEFAULT_COLORS);
        }

        String font = in.getFontFamily() != null && AppConstants.FONT_FAMILIES.contains(in.getFontFamily()) ? in.getFontFamily() : "serif";
        String density = in.getDensity() != null && AppConstants.DENSITIES.contains(in.getDensity()) ? in.getDensity() : "normal";
        return Resume.Template.builder().theme(theme).colorPalette(colors).fontFamily(font).density(density).build();
    }

    /** Keeps only known section names, no duplicates, and adds any missing ones at the end. */
    private static List<String> sectionOrder(List<String> order) {
        List<String> result = new ArrayList<>();
        if (order != null) {
            for (String s : order) {
                if (s != null && AppConstants.SECTIONS.contains(s) && !result.contains(s)) {
                    result.add(s);
                }
            }
        }
        for (String s : AppConstants.SECTIONS) {
            if (!result.contains(s)) {
                result.add(s);
            }
        }
        return result;
    }
}
