package in.ujjwal.resumebuilderapi.util;

import in.ujjwal.resumebuilderapi.document.Resume;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * Writes a resume as a Word file. A .docx is a zip with a few XML files in it, so no library is needed.
 * One column, real headings and bullets: easy to edit, and easy to read for applicant tracking systems.
 */
public final class WordFile {

    public static final String MIME_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

    private static final String HEAD = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>\n";
    private static final String W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    private static final String R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    private static final String RELS = "http://schemas.openxmlformats.org/package/2006/relationships";
    private static final int RIGHT_EDGE = 9866; // A4 minus the side margins, in twentieths of a point
    private static final String[] MONTHS =
            {"Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"};

    private final StringBuilder body = new StringBuilder();
    private final List<String> links = new ArrayList<>();

    private WordFile() {
    }

    public static byte[] write(Resume resume) {
        WordFile file = new WordFile();
        file.addResume(resume);
        Resume.Template t = resume.getTemplate();
        String color = "14213D";
        if (t != null && t.getColorPalette() != null && t.getColorPalette().size() == 5
                && t.getColorPalette().get(3) != null && t.getColorPalette().get(3).matches("#[0-9a-fA-F]{6}")) {
            color = t.getColorPalette().get(3).substring(1).toUpperCase();
        }
        String chosen = t == null || t.getFontFamily() == null ? "serif" : t.getFontFamily();
        String font = switch (chosen) {
            case "sans" -> "Calibri";
            case "mono" -> "Consolas";
            default -> "Georgia";
        };
        return file.zip(color, font);
    }

    // ---------- content ----------

    private void addResume(Resume r) {
        Resume.ProfileInfo p = r.getProfileInfo() == null ? new Resume.ProfileInfo() : r.getProfileInfo();
        paragraph("Title", run(has(p.getFullName()) ? p.getFullName() : text(r.getTitle())));
        if (has(p.getDesignation())) {
            paragraph("Subtitle", run(p.getDesignation()));
        }
        addContact(r.getContactInfo() == null ? new Resume.ContactInfo() : r.getContactInfo());

        List<String> order = r.getSectionOrder() == null || r.getSectionOrder().isEmpty()
                ? AppConstants.SECTIONS : r.getSectionOrder();
        for (String section : order) {
            switch (section) {
                case "summary" -> addSummary(p);
                case "workExperience" -> addWork(safe(r.getWorkExperience()));
                case "projects" -> addProjects(safe(r.getProjects()));
                case "education" -> addEducation(safe(r.getEducation()));
                case "certifications" -> addCertifications(safe(r.getCertifications()));
                case "skills" -> addList("Skills", safe(r.getSkills()).stream().map(Resume.Skill::getName).toList());
                case "languages" ->
                        addList("Languages", safe(r.getLanguages()).stream().map(Resume.Language::getName).toList());
                case "interests" -> addList("Interests", safe(r.getInterests()));
                default -> {
                }
            }
        }
    }

    private void addContact(Resume.ContactInfo c) {
        List<String> parts = new ArrayList<>();
        if (has(c.getLocation())) parts.add(run(c.getLocation()));
        if (has(c.getEmail())) parts.add(link(c.getEmail(), "mailto:" + c.getEmail().trim()));
        if (has(c.getPhone())) parts.add(run(c.getPhone()));
        if (has(c.getLinkedIn())) parts.add(link("LinkedIn", c.getLinkedIn()));
        if (has(c.getGithub())) parts.add(link("GitHub", c.getGithub()));
        if (has(c.getWebsite())) parts.add(link("Website", c.getWebsite()));
        if (!parts.isEmpty()) {
            paragraph("Contact", String.join(run("  |  "), parts));
        }
    }

    private void addSummary(Resume.ProfileInfo p) {
        if (has(p.getSummary())) {
            heading("Summary");
            addText(p.getSummary());
        }
    }

    private void addWork(List<Resume.WorkExperience> list) {
        boolean first = true;
        for (Resume.WorkExperience w : list) {
            if (!has(w.getRole()) && !has(w.getCompany()) && !has(w.getDescription())) continue;
            if (first) heading("Experience");
            first = false;
            itemLine(w.getRole(), w.getCompany(), dates(w.getStartDate(), w.getEndDate(), true));
            addText(w.getDescription());
        }
    }

    private void addProjects(List<Resume.Project> list) {
        boolean first = true;
        for (Resume.Project p : list) {
            if (!has(p.getTitle()) && !has(p.getDescription())) continue;
            if (first) heading("Projects");
            first = false;
            String line = bold(text(p.getTitle()));
            if (has(p.getGithub())) line += run("  |  ") + link("GitHub", p.getGithub());
            if (has(p.getLiveDemo())) line += run("  |  ") + link("Live demo", p.getLiveDemo());
            paragraph("Item", line);
            addText(p.getDescription());
        }
    }

    private void addEducation(List<Resume.Education> list) {
        boolean first = true;
        for (Resume.Education e : list) {
            if (!has(e.getDegree()) && !has(e.getInstitution())) continue;
            if (first) heading("Education");
            first = false;
            itemLine(e.getDegree(), e.getInstitution(), dates(e.getStartDate(), e.getEndDate(), false));
        }
    }

    private void addCertifications(List<Resume.Certification> list) {
        boolean first = true;
        for (Resume.Certification c : list) {
            if (!has(c.getTitle())) continue;
            if (first) heading("Certifications");
            first = false;
            itemLine(c.getTitle(), c.getIssuer(), text(c.getYear()));
        }
    }

    private void addList(String title, List<String> names) {
        List<String> filled = names.stream().filter(WordFile::has).map(String::trim).toList();
        if (!filled.isEmpty()) {
            heading(title);
            paragraph(null, run(String.join(", ", filled)));
        }
    }

    /** Lines that start with a dash become bullets, the rest are normal paragraphs. */
    private void addText(String value) {
        for (String line : text(value).split("\\R")) {
            String l = line.trim();
            if (l.isEmpty()) continue;
            boolean bullet = l.matches("^[-*•–]\\s*\\S.*");
            paragraph(bullet ? "Bullet" : null, run(bullet ? l.substring(1).trim() : l));
        }
    }

    private void itemLine(String main, String second, String dates) {
        String line = has(main) ? bold(main) : "";
        if (has(second)) {
            line += run((has(main) ? ", " : "") + second.trim());
        }
        if (!dates.isEmpty()) {
            line += "<w:r><w:tab/></w:r>" + run(dates);
        }
        paragraph("Item", line);
    }

    // ---------- XML ----------

    private void heading(String title) {
        paragraph("Heading1", run(title));
    }

    private void paragraph(String style, String runs) {
        body.append("<w:p>");
        if (style != null) {
            body.append("<w:pPr><w:pStyle w:val=\"").append(style).append("\"/></w:pPr>");
        }
        body.append(runs).append("</w:p>\n");
    }

    private static String run(String value) {
        return "<w:r><w:t xml:space=\"preserve\">" + escape(value) + "</w:t></w:r>";
    }

    private static String bold(String value) {
        return "<w:r><w:rPr><w:b/></w:rPr><w:t xml:space=\"preserve\">" + escape(value) + "</w:t></w:r>";
    }

    private String link(String label, String target) {
        links.add(target.trim());
        return "<w:hyperlink r:id=\"link" + links.size() + "\"><w:r><w:rPr><w:u w:val=\"single\"/></w:rPr>"
                + "<w:t xml:space=\"preserve\">" + escape(label) + "</w:t></w:r></w:hyperlink>";
    }

    /** Escapes text for XML and drops characters that XML does not allow, which would break the file. */
    static String escape(String value) {
        StringBuilder out = new StringBuilder();
        int i = 0;
        while (i < value.length()) {
            int c = value.codePointAt(i);
            i += Character.charCount(c);
            if (c == '&') out.append("&amp;");
            else if (c == '<') out.append("&lt;");
            else if (c == '>') out.append("&gt;");
            else if (c == '"') out.append("&quot;");
            else if (c == '\t' || c == '\n' || c == '\r') out.append(' ');
            else if (c >= 0x20 && c <= 0xD7FF || c >= 0xE000 && c <= 0xFFFD || c >= 0x10000) out.appendCodePoint(c);
        }
        return out.toString();
    }

    private byte[] zip(String color, String font) {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(bytes, StandardCharsets.UTF_8)) {
            add(zip, "[Content_Types].xml", """
                    <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\
                    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\
                    <Default Extension="xml" ContentType="application/xml"/>\
                    <Override PartName="/word/document.xml" ContentType="%s.document.main+xml"/>\
                    <Override PartName="/word/styles.xml" ContentType="%s.styles+xml"/>\
                    <Override PartName="/word/numbering.xml" ContentType="%s.numbering+xml"/></Types>"""
                    .replace("%s", "application/vnd.openxmlformats-officedocument.wordprocessingml"));
            add(zip, "_rels/.rels", "<Relationships xmlns=\"" + RELS + "\"><Relationship Id=\"doc\" Type=\"" + R
                    + "/officeDocument\" Target=\"word/document.xml\"/></Relationships>");
            add(zip, "word/document.xml", "<w:document xmlns:w=\"" + W + "\" xmlns:r=\"" + R + "\"><w:body>\n" + body
                    + "<w:sectPr><w:pgSz w:w=\"11906\" w:h=\"16838\"/><w:pgMar w:top=\"1020\" w:right=\"1020\" "
                    + "w:bottom=\"1020\" w:left=\"1020\" w:header=\"500\" w:footer=\"500\" w:gutter=\"0\"/></w:sectPr>"
                    + "</w:body></w:document>");
            StringBuilder rels = new StringBuilder("<Relationships xmlns=\"" + RELS + "\"><Relationship Id=\"styles\" Type=\""
                    + R + "/styles\" Target=\"styles.xml\"/><Relationship Id=\"numbering\" Type=\"" + R
                    + "/numbering\" Target=\"numbering.xml\"/>");
            for (int i = 0; i < links.size(); i++) {
                rels.append("<Relationship Id=\"link").append(i + 1).append("\" Type=\"").append(R)
                        .append("/hyperlink\" Target=\"").append(escape(links.get(i)))
                        .append("\" TargetMode=\"External\"/>");
            }
            add(zip, "word/_rels/document.xml.rels", rels + "</Relationships>");
            add(zip, "word/numbering.xml", "<w:numbering xmlns:w=\"" + W + "\"><w:abstractNum w:abstractNumId=\"0\">"
                    + "<w:lvl w:ilvl=\"0\"><w:start w:val=\"1\"/><w:numFmt w:val=\"bullet\"/><w:lvlText w:val=\"•\"/>"
                    + "<w:lvlJc w:val=\"left\"/><w:pPr><w:ind w:left=\"360\" w:hanging=\"260\"/></w:pPr></w:lvl>"
                    + "</w:abstractNum><w:num w:numId=\"1\"><w:abstractNumId w:val=\"0\"/></w:num></w:numbering>");
            add(zip, "word/styles.xml", styles(color, font));
        } catch (IOException e) {
            throw new UncheckedIOException(e); // can't happen: everything is in memory
        }
        return bytes.toByteArray();
    }

    private static String styles(String color, String font) {
        String colored = "<w:color w:val=\"" + color + "\"/>";
        return "<w:styles xmlns:w=\"" + W + "\"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii=\"" + font
                + "\" w:hAnsi=\"" + font + "\" w:cs=\"" + font + "\"/><w:sz w:val=\"21\"/></w:rPr></w:rPrDefault>"
                + "<w:pPrDefault><w:pPr><w:spacing w:after=\"60\" w:line=\"264\" w:lineRule=\"auto\"/></w:pPr></w:pPrDefault>"
                + "</w:docDefaults><w:style w:type=\"paragraph\" w:default=\"1\" w:styleId=\"Normal\">"
                + "<w:name w:val=\"Normal\"/></w:style>"
                + style("Title", "Title", "<w:spacing w:after=\"20\"/><w:jc w:val=\"center\"/>",
                "<w:b/>" + colored + "<w:sz w:val=\"44\"/>")
                + style("Subtitle", "Subtitle", "<w:spacing w:after=\"40\"/><w:jc w:val=\"center\"/>", "<w:sz w:val=\"24\"/>")
                + style("Contact", "Contact", "<w:spacing w:after=\"120\"/><w:jc w:val=\"center\"/>", "<w:sz w:val=\"20\"/>")
                + style("Heading1", "heading 1", "<w:keepNext/><w:pBdr><w:bottom w:val=\"single\" w:sz=\"6\" w:space=\"2\" "
                        + "w:color=\"" + color + "\"/></w:pBdr><w:spacing w:before=\"240\" w:after=\"100\"/><w:outlineLvl w:val=\"0\"/>",
                "<w:b/><w:caps/>" + colored + "<w:sz w:val=\"23\"/>")
                + style("Item", "Item", "<w:keepNext/><w:tabs><w:tab w:val=\"right\" w:pos=\"" + RIGHT_EDGE
                + "\"/></w:tabs><w:spacing w:before=\"100\" w:after=\"40\"/>", "")
                + style("Bullet", "Bullet", "<w:numPr><w:ilvl w:val=\"0\"/><w:numId w:val=\"1\"/></w:numPr>"
                + "<w:spacing w:after=\"30\"/>", "")
                + "</w:styles>";
    }

    private static String style(String id, String name, String paragraph, String text) {
        return "<w:style w:type=\"paragraph\" w:styleId=\"" + id + "\"><w:name w:val=\"" + name
                + "\"/><w:basedOn w:val=\"Normal\"/><w:qFormat/><w:pPr>" + paragraph + "</w:pPr><w:rPr>" + text
                + "</w:rPr></w:style>";
    }

    private static void add(ZipOutputStream zip, String name, String xml) throws IOException {
        zip.putNextEntry(new ZipEntry(name));
        zip.write((HEAD + xml).getBytes(StandardCharsets.UTF_8));
        zip.closeEntry();
    }

    // ---------- helpers ----------

    /** "2025-01" becomes "Jan 2025". A job without an end date is still going on. */
    private static String dates(String start, String end, boolean job) {
        String from = month(start);
        String to = has(end) ? month(end) : job && !from.isEmpty() ? "Present" : "";
        return from.isEmpty() || to.isEmpty() ? from + to : from + " – " + to;
    }

    private static String month(String value) {
        String v = text(value);
        if (!v.matches("\\d{4}-(0[1-9]|1[0-2])")) return v;
        return MONTHS[Integer.parseInt(v.substring(5)) - 1] + " " + v.substring(0, 4);
    }

    private static boolean has(String value) {
        return value != null && !value.isBlank();
    }

    private static String text(String value) {
        return value == null ? "" : value.trim();
    }

    private static <T> List<T> safe(List<T> list) {
        return list == null ? List.of() : list.stream().filter(x -> x != null).toList();
    }
}
