package in.ujjwal.resumebuilderapi.util;

import in.ujjwal.resumebuilderapi.exception.BadRequestException;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.contentstream.operator.Operator;
import org.apache.pdfbox.cos.COSBase;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;
import org.apache.pdfbox.pdmodel.interactive.action.PDActionURI;
import org.apache.pdfbox.pdmodel.interactive.annotation.PDAnnotation;
import org.apache.pdfbox.pdmodel.interactive.annotation.PDAnnotationLink;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.pdfbox.text.TextPosition;

import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.zip.DataFormatException;
import java.util.zip.Inflater;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * The text of a PDF or Word file, and the links behind it. The kind of file is read from its first bytes, not
 * from its name. Files come from strangers, so pages, unpacked size and text length are all limited.
 */
public record FileText(String text, List<String> links) {

    public static final int MAX_BYTES = 5 * 1024 * 1024;

    private static final int MAX_PAGES = 10;
    private static final int MAX_UNPACKED = 8 * 1024 * 1024;
    private static final int MAX_LINKS = 50;
    private static final int MAX_CHARS = 20_000;
    private static final int MAX_LETTERS = 100_000;
    private static final int MAX_DRAWING_STEPS = 500_000;
    private static final long MAX_PDF_STREAM = 48L * 1024 * 1024;
    private static final long MAX_PDF_UNPACKED = 200L * 1024 * 1024;
    private static final String TOO_MUCH = "That file holds too much to be a resume.";
    private static final String UNREADABLE = "We couldn't read that file. Save it again as a PDF or .docx and try once more.";

    public static FileText read(byte[] file) {
        if (file.length > MAX_BYTES) {
            throw new BadRequestException("The file can be up to 5 MB");
        }
        FileText result;
        if (startsWith(file, "%PDF")) {
            result = pdf(file);
        } else if (startsWith(file, "PK")) {
            result = word(file);
        } else {
            throw new BadRequestException("Choose a PDF or a Word file (.docx)");
        }
        if (result.text().replaceAll("\\s", "").length() < 100) {
            throw new BadRequestException("We found almost no text in that file. If it is a scan or a picture, it can't be imported.");
        }
        String text = result.text().length() > MAX_CHARS ? result.text().substring(0, MAX_CHARS) : result.text();
        return new FileText(text, result.links());
    }

    private static boolean startsWith(byte[] file, String mark) {
        for (int i = 0; i < mark.length(); i++) {
            if (file.length <= i || file[i] != mark.charAt(i)) return false;
        }
        return true;
    }

    private static FileText pdf(byte[] file) {
        checkUnpackedSize(file);
        try (PDDocument document = Loader.loadPDF(file)) {
            if (document.getNumberOfPages() > MAX_PAGES) {
                throw new BadRequestException("The file can have up to " + MAX_PAGES + " pages");
            }
            List<String> links = new ArrayList<>();
            for (PDPage page : document.getPages()) {
                for (PDAnnotation a : page.getAnnotations()) {
                    if (a instanceof PDAnnotationLink link && link.getAction() instanceof PDActionURI uri) {
                        addLink(links, uri.getURI());
                    }
                }
            }
            PDFTextStripper stripper = new LimitedStripper();
            stripper.setSortByPosition(false); // two columns stay two columns
            return new FileText(stripper.getText(document), links);
        } catch (InvalidPasswordException e) {
            throw new BadRequestException("That PDF has a password. Save a copy without one and try again.");
        } catch (BadRequestException e) {
            throw e;
        } catch (IOException | RuntimeException | StackOverflowError e) { // a broken file can fail in many ways
            throw new BadRequestException(UNREADABLE);
        }
    }

    /**
     * A few kilobytes in a PDF can unpack to gigabytes. PDFBox unpacks in memory, so every packed part is
     * measured first, without keeping it.
     */
    private static void checkUnpackedSize(byte[] file) {
        byte[] buffer = new byte[64 * 1024];
        long total = 0;
        for (int i = 0; i < file.length - 8; i++) {
            if (file[i] != 's' || !new String(file, i, 6, StandardCharsets.ISO_8859_1).equals("stream")) continue;
            int start = i + 6;
            while (start < file.length && (file[start] == '\r' || file[start] == '\n')) start++;
            Inflater inflater = new Inflater();
            try {
                inflater.setInput(file, start, file.length - start);
                long size = 0;
                int read;
                while ((read = inflater.inflate(buffer)) > 0) {
                    size += read;
                    if (size > MAX_PDF_STREAM || total + size > MAX_PDF_UNPACKED) {
                        throw new BadRequestException("That PDF is too big. Remove large pictures and try again.");
                    }
                }
                total += size;
            } catch (DataFormatException e) {
                // not packed this way: nothing to measure
            } finally {
                inflater.end();
            }
        }
    }

    /** Stops at a page that holds far more than a resume can, or that repeats itself without end. */
    private static final class LimitedStripper extends PDFTextStripper {
        private int letters;
        private int steps;

        @Override
        protected void processTextPosition(TextPosition text) {
            if (++letters > MAX_LETTERS) throw new BadRequestException(TOO_MUCH);
            super.processTextPosition(text);
        }

        @Override
        protected void processOperator(Operator operator, List<COSBase> operands) throws IOException {
            if (++steps > MAX_DRAWING_STEPS) throw new BadRequestException(TOO_MUCH);
            super.processOperator(operator, operands);
        }
    }

    private static FileText word(byte[] file) {
        String text = null;
        List<String> links = new ArrayList<>();
        int unpacked = 0;
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(file))) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                boolean wanted = entry.getName().equals("word/document.xml")
                        || entry.getName().equals("word/_rels/document.xml.rels");
                // Everything is counted, also what we skip: a small zip can hold a huge file
                byte[] content = zip.readNBytes(MAX_UNPACKED - unpacked + 1);
                unpacked += content.length;
                if (unpacked > MAX_UNPACKED) {
                    if (text != null) break; // only pictures and the like are left
                    throw new BadRequestException("That Word file is too big. Remove large pictures and try again.");
                }
                if (!wanted) continue;
                if (entry.getName().endsWith(".rels")) {
                    readLinks(content, links);
                } else {
                    text = readWords(content);
                }
            }
        } catch (IOException | XMLStreamException e) {
            throw new BadRequestException(UNREADABLE);
        }
        if (text == null) {
            throw new BadRequestException("Choose a PDF or a Word file (.docx)");
        }
        return new FileText(text, links);
    }

    private static XMLStreamReader open(byte[] xml) throws XMLStreamException {
        XMLInputFactory factory = XMLInputFactory.newFactory();
        // No DTDs and no other files: an XML file must not make the server read or fetch anything
        factory.setProperty(XMLInputFactory.SUPPORT_DTD, false);
        factory.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
        return factory.createXMLStreamReader(new ByteArrayInputStream(xml));
    }

    private static String readWords(byte[] xml) throws XMLStreamException {
        StringBuilder out = new StringBuilder();
        XMLStreamReader reader = open(xml);
        boolean inText = false;
        boolean bullet = false;
        boolean inRun = false;
        int paragraph = 0;
        int copies = 0; // Word stores a text box twice; the second time is inside "Fallback"
        while (reader.hasNext()) {
            int event = reader.next();
            if (event == XMLStreamConstants.START_ELEMENT && reader.getLocalName().equals("Fallback")) {
                copies++;
            } else if (event == XMLStreamConstants.END_ELEMENT && reader.getLocalName().equals("Fallback")) {
                copies--;
            } else if (copies > 0) {
                continue;
            } else if (event == XMLStreamConstants.START_ELEMENT) {
                switch (reader.getLocalName()) {
                    case "p" -> {
                        paragraph = out.length();
                        bullet = false;
                    }
                    case "numPr" -> bullet = true;
                    case "pStyle" -> bullet |= reader.getAttributeCount() > 0
                            && reader.getAttributeValue(0).toLowerCase().contains("bullet");
                    case "r" -> inRun = true;
                    case "t" -> inText = true;
                    case "tab", "br", "cr" -> {
                        // the same names are also used in the settings of a paragraph
                        if (inRun) out.append(reader.getLocalName().equals("tab") ? "  " : "\n");
                    }
                    default -> {
                    }
                }
            } else if (event == XMLStreamConstants.CHARACTERS && inText) {
                out.append(reader.getText());
            } else if (event == XMLStreamConstants.END_ELEMENT) {
                if (reader.getLocalName().equals("t")) {
                    inText = false;
                } else if (reader.getLocalName().equals("r")) {
                    inRun = false;
                } else if (reader.getLocalName().equals("p")) {
                    if (bullet && out.length() > paragraph) out.insert(paragraph, "- ");
                    out.append('\n');
                }
            }
        }
        return out.toString();
    }

    private static void readLinks(byte[] xml, List<String> links) throws XMLStreamException {
        XMLStreamReader reader = open(xml);
        while (reader.hasNext()) {
            if (reader.next() == XMLStreamConstants.START_ELEMENT && reader.getLocalName().equals("Relationship")
                    && "External".equals(reader.getAttributeValue(null, "TargetMode"))) {
                addLink(links, reader.getAttributeValue(null, "Target"));
            }
        }
    }

    private static void addLink(List<String> links, String link) {
        if (link != null && link.toLowerCase().startsWith("http") && links.size() < MAX_LINKS && !links.contains(link)) {
            links.add(link);
        }
    }
}
