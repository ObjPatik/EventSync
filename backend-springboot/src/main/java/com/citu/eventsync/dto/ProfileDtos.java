package com.citu.eventsync.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

public final class ProfileDtos {

    private ProfileDtos() {}

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class UpdateProfileRequest {
        @JsonProperty("user_id")
        private Integer userId;

        @NotBlank(message = "Full name is required.")
        @Size(min = 2, max = 100, message = "Full name must be between 2 and 100 characters.")
        private String name;

        @Pattern(regexp = "^$|^[\\d\\s\\+\\-\\(\\)]{7,30}$",
                message = "Phone number must be 7-30 characters and contain only digits, spaces, +, -, or parentheses.")
        private String phone;

        @Size(max = 500, message = "Bio must not exceed 500 characters.")
        private String bio;

        @JsonProperty("avatar_url")
        @Size(max = 500, message = "Avatar URL must not exceed 500 characters.")
        private String avatarUrl;
    }
}
