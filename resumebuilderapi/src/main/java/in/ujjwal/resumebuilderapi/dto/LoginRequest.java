package in.ujjwal.resumebuilderapi.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class LoginRequest {

    @NotBlank(message = "Email is required")
    @Email(message = "Email is not valid")
    private String email;

    @NotBlank(message = "Password is required")
    @jakarta.validation.constraints.Size(max = 128)
    private String password;

    /** "Keep me logged in". When it is missing or false, the login ends after a while without activity. */
    private boolean remember;
}
