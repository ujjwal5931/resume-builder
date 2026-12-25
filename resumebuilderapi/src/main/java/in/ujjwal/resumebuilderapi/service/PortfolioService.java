package in.ujjwal.resumebuilderapi.service;

import in.ujjwal.resumebuilderapi.document.Portfolio;
import in.ujjwal.resumebuilderapi.document.Resume;
import in.ujjwal.resumebuilderapi.document.User;
import in.ujjwal.resumebuilderapi.dto.PortfolioSettings;
import in.ujjwal.resumebuilderapi.dto.PublicPortfolioResponse;
import in.ujjwal.resumebuilderapi.exception.BadRequestException;
import in.ujjwal.resumebuilderapi.exception.NotFoundException;
import in.ujjwal.resumebuilderapi.exception.ResourceExistsException;
import in.ujjwal.resumebuilderapi.repository.PortfolioRepository;
import in.ujjwal.resumebuilderapi.repository.ResumeRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;

import java.util.Locale;

/** One public page per user, made from one of their resumes. Off until they publish it. */
@Service
@RequiredArgsConstructor
public class PortfolioService {

    private static final String NOT_AVAILABLE = "This portfolio is not available";

    private final PortfolioRepository repository;
    private final ResumeRepository resumeRepository;
    private final ResumeService resumeService;

    public PortfolioSettings get(User user) {
        return PortfolioSettings.from(repository.findById(user.getId())
                .orElseGet(() -> Portfolio.builder().design("paper").build()));
    }

    public PortfolioSettings save(PortfolioSettings in, User user) {
        String address = in.address() == null ? "" : in.address().trim().toLowerCase(Locale.ROOT);
        if (in.published() || !address.isEmpty()) {
            checkAddress(address);
        }
        String resumeId = in.resumeId() == null || in.resumeId().isBlank() ? null : in.resumeId();
        if (resumeId != null) {
            Resume resume = resumeService.getResumeById(resumeId, user); // 404 if it isn't theirs
            if (in.published() && (resume.getProfileInfo() == null || resume.getProfileInfo().getFullName() == null
                    || resume.getProfileInfo().getFullName().isBlank())) {
                throw new BadRequestException("Add your name to this resume first");
            }
        } else if (in.published()) {
            throw new BadRequestException("Choose a resume for your page");
        }
        try {
            return PortfolioSettings.from(repository.save(Portfolio.builder().userId(user.getId()).resumeId(resumeId)
                    .published(in.published()).address(address.isEmpty() ? null : address).design(in.design())
                    .showEmail(in.showEmail()).showPhone(in.showPhone()).showPhoto(in.showPhoto()).build()));
        } catch (DuplicateKeyException e) {
            throw new ResourceExistsException("That address is taken. Try another one.");
        }
    }

    /** Public view: works only while the page is published and its resume still exists. */
    public PublicPortfolioResponse getPublic(String address) {
        Portfolio portfolio = repository.findByAddressAndPublishedTrue(address.toLowerCase(Locale.ROOT))
                .orElseThrow(() -> new NotFoundException(NOT_AVAILABLE));
        Resume resume = resumeRepository.findByIdAndUserId(portfolio.getResumeId(), portfolio.getUserId())
                .orElseThrow(() -> new NotFoundException(NOT_AVAILABLE));
        return PublicPortfolioResponse.from(portfolio, resume);
    }

    private static void checkAddress(String address) {
        if (address.length() < 3 || address.length() > 30 || !address.matches("[a-z0-9]+(-[a-z0-9]+)*")) {
            throw new BadRequestException("The address needs 3 to 30 letters, numbers or single dashes");
        }
    }
}
