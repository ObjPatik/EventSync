package com.citu.eventsync.dto;

import com.citu.eventsync.model.User;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.ZonedDateTime;

public final class AuthDtos {

    private AuthDtos() {}

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class RegisterRequest {
        @NotBlank(message = "Full name is required.")
        @Size(min = 2, max = 100, message = "Full name must be between 2 and 100 characters.")
        private String name;

        @NotBlank(message = "Email is required.")
        @Email(message = "Please provide a valid email address.")
        @Size(max = 255, message = "Email must not exceed 255 characters.")
        private String email;

        @NotBlank(message = "Password is required.")
        @Size(min = 6, max = 100, message = "Password must be between 6 and 100 characters.")
        private String password;

        @Pattern(regexp = "^(attendee|organizer)$", flags = Pattern.Flag.CASE_INSENSITIVE,
                message = "Role must be either 'attendee' or 'organizer'.")
        private String role = "attendee";
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class LoginRequest {
        @NotBlank(message = "Email is required.")
        @Email(message = "Please provide a valid email address.")
        private String email;

        @NotBlank(message = "Password is required.")
        private String password;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ChangePasswordRequest {
        @NotBlank(message = "Current password is required.")
        private String currentPassword;

        @NotBlank(message = "New password is required.")
        @Size(min = 6, max = 100, message = "New password must be between 6 and 100 characters.")
        private String newPassword;

        @NotBlank(message = "Confirm password is required.")
        private String confirmPassword;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ForgotPasswordRequest {
        @NotBlank(message = "Email is required.")
        @Email(message = "Please provide a valid email address.")
        private String email;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VerifyResetTokenRequest {
        @NotBlank(message = "Reset token is required.")
        private String token;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ResetPasswordRequest {
        @NotBlank(message = "Reset token is required.")
        private String token;

        @NotBlank(message = "New password is required.")
        @Size(min = 6, max = 100, message = "Password must be between 6 and 100 characters.")
        private String newPassword;

        @NotBlank(message = "Confirm password is required.")
        private String confirmPassword;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UserResponse {
        @JsonProperty("user_id")
        private Integer userId;
        private String name;
        private String email;
        private String role;
        private String phone;
        private String bio;
        @JsonProperty("avatar_url")
        private String avatarUrl;
        @JsonProperty("created_at")
        private ZonedDateTime createdAt;

        public static UserResponse fromEntity(User user) {
            return UserResponse.builder()
                    .userId(user.getUserId())
                    .name(user.getName())
                    .email(user.getEmail())
                    .role(user.getRole())
                    .phone(user.getPhone())
                    .bio(user.getBio())
                    .avatarUrl(user.getAvatarUrl())
                    .createdAt(user.getCreatedAt())
                    .build();
        }
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class AuthResponse {
        private String message;
        private String token;
        private long expiresInMs;
        private UserResponse user;
    }
}
