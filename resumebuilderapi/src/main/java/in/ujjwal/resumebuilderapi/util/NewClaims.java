package in.ujjwal.resumebuilderapi.util;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Finds numbers and names in an AI text that its source does not have, because a model can invent them.
 * It is a simple comparison of words, so it warns the user and never blocks.
 */
public final class NewClaims {

    private static final Pattern NUMBER = Pattern.compile("\\d+(?:[.,]\\d+)*");
    private static final Pattern WORD = Pattern.compile("[\\p{L}\\p{N}][\\p{L}\\p{N}+#./-]*");
    private static final Pattern PLACEHOLDER = Pattern.compile("\\[(?:email|phone|link|name)]");

    private NewClaims() {
    }

    public static List<String> warnings(String text, String source) {
        List<String> warnings = new ArrayList<>();
        Set<String> numbers = new LinkedHashSet<>(numbers(text));
        numbers.removeAll(numbers(source));
        if (!numbers.isEmpty()) {
            warnings.add("Number not in your text: " + String.join(", ", numbers) + ". Remove it if it is not true.");
        }
        List<String> names = newNames(text, source);
        if (!names.isEmpty()) {
            warnings.add("Not in your text: " + String.join(", ", names) + ". Remove it if it is not true.");
        }
        if (PLACEHOLDER.matcher(text).find()) {
            warnings.add("Replace the words in [brackets] with your own details.");
        }
        return warnings;
    }

    private static List<String> numbers(String text) {
        List<String> found = new ArrayList<>();
        Matcher m = NUMBER.matcher(text);
        while (m.find()) {
            found.add(m.group().replace(",", ""));
        }
        return found;
    }

    /** Words that look like the name of a tool or company: a capital inside a sentence, or as in "gRPC". */
    private static List<String> newNames(String text, String source) {
        Set<String> known = new LinkedHashSet<>();
        Matcher s = WORD.matcher(source);
        while (s.find()) {
            known.add(plain(s.group()));
        }
        Set<String> found = new LinkedHashSet<>();
        Matcher m = WORD.matcher(text);
        while (m.find()) {
            String word = m.group().replaceAll("[./-]+$", "");
            boolean capitalInside = word.length() > 1 && !word.substring(1).equals(word.substring(1).toLowerCase(Locale.ROOT));
            boolean capital = Character.isUpperCase(word.charAt(0)) && !startsSentence(text, m.start());
            if ((capital || capitalInside) && word.length() > 1 && !known.contains(plain(word))) {
                found.add(word);
            }
        }
        return found.stream().limit(6).toList();
    }

    private static boolean startsSentence(String text, int at) {
        int i = at - 1;
        while (i >= 0 && " \t-*•\"“(".indexOf(text.charAt(i)) >= 0) {
            i--;
        }
        return i < 0 || ".!?:\n".indexOf(text.charAt(i)) >= 0;
    }

    private static String plain(String word) {
        return word.toLowerCase(Locale.ROOT).replaceAll("[./-]+$", "");
    }
}
