package in.ujjwal.resumebuilderapi.util;

import java.util.List;

public class AppConstants {

    public static final String PLAN_BASIC = "basic";
    public static final String PLAN_PREMIUM = "premium";

    // 01 Classic and 02 Sidebar are free. 03, 04, 05 need premium.
    public static final List<String> BASIC_TEMPLATES = List.of("01", "02");
    public static final List<String> ALL_TEMPLATES = List.of("01", "02", "03", "04", "05");

    public static final String DEFAULT_THEME = "01";
    public static final List<String> DEFAULT_COLORS =
            List.of("#EEF2F6", "#D9E1EA", "#B7C4D3", "#1F3A5F", "#1A2233");

    public static final List<String> FONT_FAMILIES = List.of("serif", "sans", "mono");
    public static final List<String> DENSITIES = List.of("compact", "normal", "relaxed");

    /** Sections that can be reordered by the user. */
    public static final List<String> SECTIONS = List.of(
            "summary", "workExperience", "projects", "education", "skills", "certifications", "languages", "interests");

    private AppConstants() {
    }
}
