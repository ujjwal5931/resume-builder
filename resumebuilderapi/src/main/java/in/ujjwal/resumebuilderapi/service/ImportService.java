package in.ujjwal.resumebuilderapi.service;

import com.fasterxml.jackson.databind.JsonNode;
import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.exception.BadRequestException;
import in.ujjwal.resumebuilderapi.util.FileText;
import in.ujjwal.resumebuilderapi.util.ImportedResume;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;

/**
 * Turns a PDF or Word resume into a resume that can be edited here.
 *
 * The server reads the text and finds the name and contact details itself. The AI only sorts the rest into
 * sections, and whatever it returns that is not in the file is left out.
 */
@Service
public class ImportService {

    /** notes: what the user should check, in plain words */
    public record Result(String resumeId, List<String> notes) {
    }

    private final ResumeService resumeService;
    private final AiTaskService aiTaskService;
    private final AiTaskService.Task task;

    public ImportService(ResumeService resumeService, AiTaskService aiTaskService) {
        this.resumeService = resumeService;
        this.aiTaskService = aiTaskService;
        this.task = aiTaskService.load("import-resume-v1", 4000);
    }

    public Result importFile(MultipartFile file, User user) {
        resumeService.checkLimit(user);
        FileText content;
        try {
            if (file.getSize() > FileText.MAX_BYTES) {
                throw new BadRequestException("The file can be up to 5 MB");
            }
            content = FileText.read(file.getBytes());
        } catch (IOException e) {
            throw new BadRequestException("The upload was interrupted. Please try again.");
        }

        ImportedResume imported = new ImportedResume(content, user.getName(), user.getEmail());
        return aiTaskService.run(task, "<resume>\n" + imported.textForAi() + "\n</resume>", user, (JsonNode answer) -> {
            Resume resume = imported.build(answer, title(file.getOriginalFilename()));
            if (imported.isEmpty()) {
                throw new BadRequestException("We couldn't find a resume in that file.");
            }
            return new Result(resumeService.createImported(resume, user).getId(), imported.notes());
        });
    }

    private static String title(String fileName) {
        String name = fileName == null ? "" : fileName.replaceAll("^.*[/\\\\]", "")
                .replaceAll("(?i)\\.(pdf|docx)$", "").replaceAll("[_\\s]+", " ").trim();
        return name.isEmpty() ? "Imported resume" : name;
    }
}
