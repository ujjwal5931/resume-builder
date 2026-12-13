package in.ujjwal.resumebuilderapi.util;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Password rule: 8-64 characters with at least one uppercase letter,
 * one lowercase letter, one number and one special character.
 */
@Target(ElementType.FIELD)
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = StrongPassword.Validator.class)
public @interface StrongPassword {

    String message() default "Password must be 8-64 characters and include an uppercase letter, a lowercase letter, a number and a special character";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};

    class Validator implements ConstraintValidator<StrongPassword, String> {
        @Override
        public boolean isValid(String value, ConstraintValidatorContext context) {
            return isStrong(value);
        }

        public static boolean isStrong(String value) {
            if (value == null || value.length() < 8 || value.length() > 64) {
                return false;
            }
            boolean upper = false, lower = false, digit = false, special = false;
            int i = 0;
            while (i < value.length()) {
                char c = value.charAt(i);
                if (Character.isUpperCase(c)) upper = true;
                else if (Character.isLowerCase(c)) lower = true;
                else if (Character.isDigit(c)) digit = true;
                else if (!Character.isWhitespace(c)) special = true;
                i++;
            }
            return upper && lower && digit && special;
        }
    }

}
