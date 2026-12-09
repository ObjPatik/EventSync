package com.citu.eventsync.controller;

import com.citu.eventsync.dto.IntegrationDtos;
import com.citu.eventsync.service.EmailService;
import com.citu.eventsync.service.SupabaseSyncService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Exposes backend-only health and status for external integrations (SendGrid & Supabase)
 * without ever exposing API keys or secrets to the React frontend.
 */
@RestController
@RequestMapping("/api/integrations")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ORGANIZER')")
public class IntegrationController {

    private final EmailService emailService;
    private final SupabaseSyncService supabaseSyncService;

    @GetMapping("/status")
    public ResponseEntity<Map<String, Object>> getIntegrationStatus() {
        IntegrationDtos.IntegrationHealth sendGrid = emailService.checkHealth();
        IntegrationDtos.IntegrationHealth supabase = supabaseSyncService.checkHealth();

        return ResponseEntity.ok(Map.of(
                "checkedAt", Instant.now().toString(),
                "integrations", List.of(sendGrid, supabase)
        ));
    }
}
