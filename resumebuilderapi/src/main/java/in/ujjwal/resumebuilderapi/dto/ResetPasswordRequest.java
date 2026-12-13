package in.ujjwal.resumebuilderapi.dto;

import in.ujjwal.resumebuilderapi.util.StrongPassword;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class ResetPasswordRequest {

    @NotBlank(message = "Reset link is invalid")
    @Size(max = 200)
    private String token;

    @NotBlank(message = "New password is required")
    @StrongPassword
    private String newPassword;
}
