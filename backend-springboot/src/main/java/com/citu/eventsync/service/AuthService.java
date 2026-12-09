package com.citu.eventsync.service;

import com.citu.eventsync.dto.AuthDtos;
import com.citu.eventsync.dto.ProfileDtos;
import com.citu.eventsync.exception.*;
import com.citu.eventsync.model.PasswordReset;
import com.citu.eventsync.model.User;
import com.citu.eventsync.repository.PasswordResetRepository;
import com.citu.eventsync.repository.UserRepository;
import com.citu.eventsync.security.JwtUtil;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.ZonedDateTime;
import java.util.HexFormat;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordResetRepository passwordResetRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    @Transactional
    public AuthDtos.AuthResponse register(AuthDtos.RegisterRequest request) {
        String normalizedEmail = request.getEmail().trim().toLowerCase();
        String role = (request.getRole() == null || request.getRole().isBlank())
                ? "attendee"
                : request.getRole().trim().toLowerCase();

        if (!role.equals("attendee") && !role.equals("organizer")) {
            throw new BadRequestException("Role must be either 'attendee' or 'organizer'.");
        }

        if (userRepository.findByEmail(normalizedEmail).isPresent()) {
            throw new ConflictException("Email is already registered. Please log in instead.");
        }

        User newUser = User.builder()
                .name(request.getName().trim())
                .email(normalizedEmail)
                .passwordHash(passwordEncoder.encode(request.getPassword()))
                .role(role)
                .avatarUrl("https://api.dicebear.com/7.x/initials/svg?seed=" + request.getName().trim().replace(" ", "%20"))
                .build();

        User saved = userRepository.save(newUser);
        String token = jwtUtil.generateToken(saved.getUserId(), saved.getEmail(), saved.getRole());

        return AuthDtos.AuthResponse.builder()
                .message("User account registered successfully.")
                .token(token)
                .expiresInMs(jwtUtil.getExpirationMs())
                .user(AuthDtos.UserResponse.fromEntity(saved))
                .build();
    }

    @Transactional(readOnly = true)
    public AuthDtos.AuthResponse login(AuthDtos.LoginRequest request) {
        String normalizedEmail = request.getEmail().trim().toLowerCase();
        User user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new UnauthorizedException("Invalid email or password."));

        if (!passwordEncoder.matches(request.getPassword(), user.getPasswordHash())) {
            throw new UnauthorizedException("Invalid email or password.");
        }

        String token = jwtUtil.generateToken(user.getUserId(), user.getEmail(), user.getRole());
        return AuthDtos.AuthResponse.builder()
                .message("Login successful.")
                .token(token)
                .expiresInMs(jwtUtil.getExpirationMs())
                .user(AuthDtos.UserResponse.fromEntity(user))
                .build();
    }

    @Transactional(readOnly = true)
    public AuthDtos.UserResponse getUserById(Integer userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));
        return AuthDtos.UserResponse.fromEntity(user);
    }

    @Transactional
    public AuthDtos.UserResponse updateProfile(Integer authenticatedUserId, ProfileDtos.UpdateProfileRequest request) {
        // Strict IDOR guard: reject attempts to modify another user's ID
        if (request.getUserId() != null && !request.getUserId().equals(authenticatedUserId)) {
            throw new ForbiddenException("Forbidden: You cannot modify another user's profile.");
        }

        User user = userRepository.findById(authenticatedUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));

        user.setName(request.getName().trim());
        if (request.getPhone() != null) {
            user.setPhone(request.getPhone().trim());
        }
        if (request.getBio() != null) {
            user.setBio(request.getBio().trim());
        }
        if (request.getAvatarUrl() != null && !request.getAvatarUrl().isBlank()) {
            user.setAvatarUrl(request.getAvatarUrl().trim());
        }

        return AuthDtos.UserResponse.fromEntity(userRepository.save(user));
    }

    @Transactional
    public void changePassword(Integer authenticatedUserId, AuthDtos.ChangePasswordRequest request) {
        if (!request.getNewPassword().equals(request.getConfirmPassword())) {
            throw new BadRequestException("New password and confirmation password do not match.");
        }
        if (request.getCurrentPassword().equals(request.getNewPassword())) {
            throw new BadRequestException("New password cannot be the same as your current password.");
        }

        User user = userRepository.findById(authenticatedUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));

        if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPasswordHash())) {
            throw new BadRequestException("Current password is incorrect.");
        }

        user.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        userRepository.save(user);
    }

    @Transactional
    public Map<String, Object> forgotPassword(AuthDtos.ForgotPasswordRequest request) {
        String normalizedEmail = request.getEmail().trim().toLowerCase();
        User user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new ResourceNotFoundException("No account found with this email."));

        byte[] bytes = new byte[32];
        SECURE_RANDOM.nextBytes(bytes);
        String token = HexFormat.of().formatHex(bytes);
        ZonedDateTime expiresAt = ZonedDateTime.now().plusMinutes(15);

        PasswordReset resetRecord = PasswordReset.builder()
                .user(user)
                .email(user.getEmail())
                .token(token)
                .expiresAt(expiresAt)
                .used(false)
                .build();
        passwordResetRepository.save(resetRecord);

        return Map.of(
                "success", true,
                "message", "Password recovery token generated successfully. Valid for 15 minutes.",
                "resetToken", token,
                "expires_at", expiresAt.toString()
        );
    }

    @Transactional(readOnly = true)
    public Map<String, Object> verifyResetToken(AuthDtos.VerifyResetTokenRequest request) {
        PasswordReset reset = passwordResetRepository.findByToken(request.getToken().trim())
                .orElseThrow(() -> new BadRequestException("Invalid reset token."));

        if (Boolean.TRUE.equals(reset.getUsed())) {
            throw new BadRequestException("Token has already been used.");
        }
        if (reset.getExpiresAt().isBefore(ZonedDateTime.now())) {
            throw new BadRequestException("Token has expired.");
        }

        return Map.of("valid", true, "email", reset.getEmail());
    }

    @Transactional
    public void resetPassword(AuthDtos.ResetPasswordRequest request) {
        if (!request.getNewPassword().equals(request.getConfirmPassword())) {
            throw new BadRequestException("Passwords do not match.");
        }

        PasswordReset reset = passwordResetRepository.findByToken(request.getToken().trim())
                .orElseThrow(() -> new BadRequestException("Invalid reset token."));

        if (Boolean.TRUE.equals(reset.getUsed()) || reset.getExpiresAt().isBefore(ZonedDateTime.now())) {
            throw new BadRequestException("Token is expired or already used.");
        }

        User user = reset.getUser();
        user.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        userRepository.save(user);

        reset.setUsed(true);
        passwordResetRepository.save(reset);
    }
}
