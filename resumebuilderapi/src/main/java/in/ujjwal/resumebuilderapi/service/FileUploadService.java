package in.ujjwal.resumebuilderapi.service;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import in.ujjwal.resumebuilderapi.exception.BadRequestException;
import in.ujjwal.resumebuilderapi.exception.ServiceUnavailableException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Map;

@Service
@RequiredArgsConstructor
@Slf4j
public class FileUploadService {

    public static final long MAX_IMAGE_BYTES = 5L * 1024 * 1024; // 5 MB

    private final Cloudinary cloudinary;

    /** Uploads one image to Cloudinary and returns its public https URL. */
    public String uploadImage(MultipartFile file) {
        byte[] bytes = validateImage(file);

        if (cloudinary.config.apiKey == null || cloudinary.config.apiKey.isBlank()) {
            throw new ServiceUnavailableException("Image upload is not set up yet");
        }
        try {
            Map<?, ?> result = cloudinary.uploader().upload(
                    bytes,
                    ObjectUtils.asMap("resource_type", "image", "folder", "resume-builder"));
            String url = (String) result.get("secure_url");
            log.info("Image uploaded to Cloudinary: {}", url);
            return url;
        } catch (IOException e) {
            log.error("Image upload failed: {}", e.getMessage());
            throw new ServiceUnavailableException("Image upload failed. Please try again.");
        }
    }

    /**
     * Only PNG, JPEG and WEBP up to 5 MB. We check the real file bytes ("magic numbers"),
     * not just the name or Content-Type, so a renamed .exe / .html / .svg is rejected.
     */
    public static byte[] validateImage(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("Please select an image to upload");
        }
        if (file.getSize() > MAX_IMAGE_BYTES) {
            throw new BadRequestException("Image must be 5 MB or smaller");
        }
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException e) {
            throw new BadRequestException("Could not read the image");
        }
        if (!isPng(bytes) && !isJpeg(bytes) && !isWebp(bytes)) {
            throw new BadRequestException("Only PNG, JPG or WEBP images are allowed");
        }
        return bytes;
    }

    private static boolean isPng(byte[] b) {
        return b.length > 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G';
    }

    private static boolean isJpeg(byte[] b) {
        return b.length > 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF;
    }

    private static boolean isWebp(byte[] b) {
        return b.length > 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P';
    }
}
