package com.citu.eventsync.controller;

import com.citu.eventsync.dto.AuthDtos;
import com.citu.eventsync.dto.ProfileDtos;
import com.citu.eventsync.security.UserPrincipal;
import com.citu.eventsync.service.AuthService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/profile")
@RequiredArgsConstructor
public class ProfileController {

    private final AuthService authService;

    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> getProfile(@AuthenticationPrincipal UserPrincipal principal) {
        AuthDtos.UserResponse user = authService.getUserById(principal.getUserId());
        return ResponseEntity.ok(Map.of("user", user));
    }

    @PutMapping("/me")
    public ResponseEntity<Map<String, Object>> updateProfile(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody ProfileDtos.UpdateProfileRequest request) {
        AuthDtos.UserResponse updated = authService.updateProfile(principal.getUserId(), request);
        return ResponseEntity.ok(Map.of(
                "message", "Profile updated successfully.",
                "user", updated
        ));
    }
}
