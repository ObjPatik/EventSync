package com.citu.eventsync.service;

import com.citu.eventsync.dto.IntegrationDtos;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

import java.util.Map;

/**
 * External System 2: Supabase Cloud REST API (Backend-Only).
 * Keeps SUPABASE_SERVICE_ROLE_KEY strictly on the backend, enforces connect/read timeouts,
 * logs failures via SLF4J, and degrades gracefully without crashing core operations.
 */
@Slf4j
@Service
public class SupabaseSyncService {

    private final RestTemplate supabaseRestTemplate;

    @Value("${external.supabase.url:}")
    private String supabaseUrl;

    @Value("${external.supabase.service-key:}")
    private String supabaseServiceKey;

    @Value("${external.supabase.connect-timeout-ms:3000}")
    private int connectTimeoutMs;

    @Value("${external.supabase.read-timeout-ms:5000}")
    private int readTimeoutMs;

    public SupabaseSyncService(@Qualifier("supabaseRestTemplate") RestTemplate supabaseRestTemplate) {
        this.supabaseRestTemplate = supabaseRestTemplate;
    }

    public boolean isConfigured() {
        return supabaseUrl != null && !supabaseUrl.isBlank()
                && supabaseServiceKey != null && !supabaseServiceKey.isBlank();
    }

    /**
     * Mirrors a published event record to Supabase REST API if configured.
     * Never throws to callers; returns a structured status so the core transaction remains unaffected.
     */
    public IntegrationDtos.ExternalDeliveryResult syncEventRecord(Integer eventId, String title, String status) {
        if (!isConfigured()) {
            log.debug("[Supabase] Cloud REST sync skipped for event {} (credentials not configured).", eventId);
            return IntegrationDtos.ExternalDeliveryResult.builder()
                    .delivered(false)
                    .provider("Supabase")
                    .status("not_configured")
                    .userMessage("Saved locally; Supabase cloud sync is not configured.")
                    .build();
        }

        try {
            HttpHeaders headers = buildHeaders();
            headers.set("Prefer", "resolution=merge-duplicates");

            Map<String, Object> payload = Map.of(
                    "event_id", eventId,
                    "title", title,
                    "status", status
            );

            ResponseEntity<String> res = supabaseRestTemplate.exchange(
                    trimTrailingSlash(supabaseUrl) + "/rest/v1/events",
                    HttpMethod.POST,
                    new HttpEntity<>(payload, headers),
                    String.class
            );

            if (res.getStatusCode().is2xxSuccessful()) {
                log.info("[Supabase] Synced event {} to Supabase cloud (HTTP {})", eventId, res.getStatusCode().value());
                return IntegrationDtos.ExternalDeliveryResult.builder()
                        .delivered(true)
                        .provider("Supabase")
                        .status("synced")
                        .userMessage("Event synced with Supabase cloud.")
                        .build();
            }

            log.error("[Supabase] Sync returned HTTP {} for event {}", res.getStatusCode().value(), eventId);
            return IntegrationDtos.ExternalDeliveryResult.builder()
                    .delivered(false)
                    .provider("Supabase")
                    .status("fallback_local")
                    .userMessage("Event saved locally; Supabase cloud sync is temporarily unavailable.")
                    .errorDetail("HTTP " + res.getStatusCode().value())
                    .build();

        } catch (RestClientException ex) {
            log.error("[Supabase] Cloud REST sync failed for event {}: {}", eventId, ex.getMessage(), ex);
            return IntegrationDtos.ExternalDeliveryResult.builder()
                    .delivered(false)
                    .provider("Supabase")
                    .status("fallback_local")
                    .userMessage("Event saved locally; Supabase cloud sync timed out or is unreachable.")
                    .errorDetail(ex.getMessage())
                    .build();
        }
    }

    /**
     * Checks Supabase Cloud REST API reachability from the backend with configured timeouts.
     */
    public IntegrationDtos.IntegrationHealth checkHealth() {
        if (!isConfigured()) {
            return IntegrationDtos.IntegrationHealth.builder()
                    .provider("Supabase")
                    .configured(false)
                    .reachable(false)
                    .status("not_configured")
                    .message("SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY not configured; local database active.")
                    .connectTimeoutMs(connectTimeoutMs)
                    .readTimeoutMs(readTimeoutMs)
                    .build();
        }

        try {
            ResponseEntity<String> res = supabaseRestTemplate.exchange(
                    trimTrailingSlash(supabaseUrl) + "/rest/v1/events?select=event_id&limit=1",
                    HttpMethod.GET,
                    new HttpEntity<>(buildHeaders()),
                    String.class
            );
            boolean ok = res.getStatusCode().is2xxSuccessful();
            return IntegrationDtos.IntegrationHealth.builder()
                    .provider("Supabase")
                    .configured(true)
                    .reachable(ok)
                    .status(ok ? "healthy" : "degraded")
                    .message(ok ? "Supabase Cloud REST API is reachable." : "Supabase returned HTTP " + res.getStatusCode().value())
                    .connectTimeoutMs(connectTimeoutMs)
                    .readTimeoutMs(readTimeoutMs)
                    .build();
        } catch (RestClientException ex) {
            log.error("[Supabase] Health check failed: {}", ex.getMessage());
            return IntegrationDtos.IntegrationHealth.builder()
                    .provider("Supabase")
                    .configured(true)
                    .reachable(false)
                    .status("unavailable")
                    .message("Supabase Cloud REST API is currently unreachable; local persistence fallback active.")
                    .connectTimeoutMs(connectTimeoutMs)
                    .readTimeoutMs(readTimeoutMs)
                    .build();
        }
    }

    private HttpHeaders buildHeaders() {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.set("apikey", supabaseServiceKey);
        headers.setBearerAuth(supabaseServiceKey);
        return headers;
    }

    private String trimTrailingSlash(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }
}
