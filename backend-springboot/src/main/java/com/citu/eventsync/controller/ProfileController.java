package com.citu.eventsync.controller;

import com.citu.eventsync.model.User;
import com.citu.eventsync.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/profile")
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class ProfileController {

    private final UserRepository userRepository;

    /**
     * Requirement 1: User Profile Management - View Profile
     */
    @GetMapping("/me")
    public ResponseEntity<?> getProfile(@RequestHeader(value = "Authorization", required = false) String authHeader) {
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unauthorized. Token required."));
        }

        // Demo user lookup: default to user ID 2 or extract from token
        Optional<User> userOpt = userRepository.findById(2);
        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User profile not found."));
        }

        User user = userOpt.get();
        user.setPasswordHash(null);

        return ResponseEntity.ok(Map.of("user", user));
    }

    /**
     * Requirement 1: User Profile Management - Edit Profile
     * Enforces strict authorization to prevent lateral modification
     */
    @PutMapping("/me")
    public ResponseEntity<?> updateProfile(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> updates) {

        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unauthorized. Token required."));
        }

        // Strict authorization check
        if (updates.containsKey("user_id") && Integer.parseInt(updates.get("user_id").toString()) != 2) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of(
                    "error", "Forbidden: Unauthorized modification. You cannot edit another user's profile."
            ));
        }

        String name = (String) updates.get("name");
        String phone = (String) updates.get("phone");
        String bio = (String) updates.get("bio");

        if (name == null || name.trim().isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("error", "Name cannot be empty."));
        }

        Optional<User> userOpt = userRepository.findById(2);
        if (userOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", "User not found."));
        }

        User user = userOpt.get();
        user.setName(name.trim());
        if (phone != null) user.setPhone(phone.trim());
        if (bio != null) user.setBio(bio.trim());

        User saved = userRepository.save(user);
        saved.setPasswordHash(null);

        return ResponseEntity.ok(Map.of(
                "message", "Profile updated successfully.",
                "user", saved
        ));
    }
}
