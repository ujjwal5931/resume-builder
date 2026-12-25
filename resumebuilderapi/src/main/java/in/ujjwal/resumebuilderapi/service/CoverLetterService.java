package in.ujjwal.resumebuilderapi.service;

import in.ujjwal.resumebuilderapi.document.CoverLetter;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.exception.BadRequestException;
import in.ujjwal.resumebuilderapi.exception.NotFoundException;
import in.ujjwal.resumebuilderapi.repository.CoverLetterRepository;
import in.ujjwal.resumebuilderapi.util.ResumeSanitizer;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;

@Service
@RequiredArgsConstructor
public class CoverLetterService {

    public static final int MAX_LETTERS = 50;
    public static final int MAX_CHARS = 6000;

    private final CoverLetterRepository repository;

    public List<CoverLetter> list(User user) {
        return repository.findByUserIdOrderByUpdatedAtDesc(user.getId());
    }

    public CoverLetter create(String title, String body, User user) {
        checkLimit(user);
        Instant now = Instant.now();
        CoverLetter letter = CoverLetter.builder().userId(user.getId()).createdAt(now).build();
        return save(letter, title, body);
    }

    public CoverLetter update(String id, String title, String body, User user) {
        return save(get(id, user), title, body);
    }

    public void delete(String id, User user) {
        repository.delete(get(id, user));
    }

    public void checkLimit(User user) {
        if (repository.countByUserId(user.getId()) >= MAX_LETTERS) {
            throw new BadRequestException("You can have up to " + MAX_LETTERS + " cover letters. Delete one first.");
        }
    }

    private CoverLetter save(CoverLetter letter, String title, String body) {
        String cleanTitle = ResumeSanitizer.text(title, ResumeSanitizer.SHORT);
        letter.setTitle(cleanTitle.isEmpty() ? "Cover letter" : cleanTitle);
        letter.setBody(ResumeSanitizer.text(body, MAX_CHARS));
        letter.setUpdatedAt(Instant.now());
        return repository.save(letter);
    }

    /** Someone else's id gives 404, not 403. */
    private CoverLetter get(String id, User user) {
        return repository.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new NotFoundException("Cover letter not found"));
    }
}
