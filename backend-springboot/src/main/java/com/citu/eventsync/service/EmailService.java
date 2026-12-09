package com.citu.eventsync.service;

import com.citu.eventsync.dto.IntegrationDtos;
import com.citu.eventsync.model.EmailNotification;
import com.citu.eventsync.repository.EmailNotificationRepository;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

@Slf4j
@Service
public class EmailService {

    private final RestTemplate sendGridRestTemplate;
    private final EmailNotificationRepository notificationRepository;

    @Value("${external.sendgrid.base-url:https://api.sendgrid.com}")
    private String sendGridBaseUrl;

    @Value("${external.sendgrid.api-key:}")
    private String sendGridApiKey;

    @Value("${external.sendgrid.from-email:tickets@eventsync.ph}")
    private String fromEmail;

    @Value("${external.sendgrid.connect-timeout-ms:3000}")
    private int connectTimeoutMs;

    @Value("${external.sendgrid.read-timeout-ms:5000}")
    private int readTimeoutMs;

    public EmailService(
            @Qualifier("sendGridRestTemplate") RestTemplate sendGridRestTemplate,
            EmailNotificationRepository notificationRepository) {
        this.sendGridRestTemplate = sendGridRestTemplate;
        this.notificationRepository = notificationRepository;
    }

    /**
     * FR-012: Dispatches transactional ticket receipt via SendGrid REST API.
     * Enforces connect/read timeouts, logs backend errors, and degrades gracefully without crashing checkout.
     */
    public IntegrationDtos.ExternalDeliveryResult sendTicketReceipt(
            Integer userId, Integer eventId, String recipientEmail, TicketDetailsDTO details) {

        String subject = "Your Tickets for " + details.getEventTitle() + " [Order #" + details.getOrderId() + "]";
        String htmlBody = buildReceiptHtml(details);

        IntegrationDtos.ExternalDeliveryResult result = dispatchViaSendGrid(recipientEmail, subject, htmlBody);

        notificationRepository.save(EmailNotification.builder()
                .type("ticket_receipt")
                .orderId(details.getOrderId())
                .eventId(eventId)
                .userId(userId)
                .recipientEmail(recipientEmail)
                .subject(subject)
                .provider("SendGrid")
                .status(result.getStatus())
                .errorMessage(result.getErrorDetail())
                .sentAt(ZonedDateTime.now())
                .build());

        return result;
    }

    /**
     * FR-013: Dispatches 24-hour event reminder email via SendGrid REST API with graceful fallback.
     */
    public IntegrationDtos.ExternalDeliveryResult sendEventReminder(
            Integer userId, Integer eventId, String recipientEmail,
            String eventTitle, ZonedDateTime eventDate, String location) {

        String subject = "Reminder: " + eventTitle + " starts soon!";
        String formattedDate = eventDate != null ? eventDate.format(DateTimeFormatter.RFC_1123_DATE_TIME) : "TBA";
        String htmlBody = "<div style='font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:24px;'>"
                + "<h2>EventSync 24-Hour Event Reminder</h2>"
                + "<p>Your upcoming event <strong>" + escapeHtml(eventTitle) + "</strong> is almost here!</p>"
                + "<p><strong>Date:</strong> " + escapeHtml(formattedDate) + "</p>"
                + "<p><strong>Venue:</strong> " + escapeHtml(location) + "</p>"
                + "<p>Please bring your digital ticket code for gate verification.</p>"
                + "</div>";

        IntegrationDtos.ExternalDeliveryResult result = dispatchViaSendGrid(recipientEmail, subject, htmlBody);

        notificationRepository.save(EmailNotification.builder()
                .type("event_reminder")
                .eventId(eventId)
                .userId(userId)
                .recipientEmail(recipientEmail)
                .subject(subject)
                .provider("SendGrid")
                .status(result.getStatus())
                .errorMessage(result.getErrorDetail())
                .sentAt(ZonedDateTime.now())
                .build());

        return result;
    }

    private IntegrationDtos.ExternalDeliveryResult dispatchViaSendGrid(
            String recipientEmail, String subject, String htmlBody) {

        if (sendGridApiKey == null || sendGridApiKey.isBlank() || sendGridApiKey.startsWith("SG.mock")) {
            log.info("[SendGrid] API key not configured; recording simulated receipt for {}", recipientEmail);
            return IntegrationDtos.ExternalDeliveryResult.builder()
                    .delivered(true)
                    .provider("SendGrid")
                    .status("simulated")
                    .userMessage("Ticket receipt logged (email delivery in local simulation mode).")
                    .build();
        }

        try {
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            headers.setBearerAuth(sendGridApiKey);

            Map<String, Object> payload = Map.of(
                    "personalizations", List.of(Map.of("to", List.of(Map.of("email", recipientEmail)))),
                    "from", Map.of("email", fromEmail, "name", "EventSync Ticketing"),
                    "subject", subject,
                    "content", List.of(Map.of("type", "text/html", "value", htmlBody))
            );

            HttpEntity<Map<String, Object>> entity = new HttpEntity<>(payload, headers);
            ResponseEntity<String> response = sendGridRestTemplate.postForEntity(
                    sendGridBaseUrl + "/v3/mail/send", entity, String.class);

            if (response.getStatusCode().is2xxSuccessful()) {
                log.info("[SendGrid] Dispatched email to {} (HTTP {})", recipientEmail, response.getStatusCode().value());
                return IntegrationDtos.ExternalDeliveryResult.builder()
                        .delivered(true)
                        .provider("SendGrid")
                        .status("sent")
                        .userMessage("Confirmation email sent to " + recipientEmail + ".")
                        .build();
            }

            String err = "SendGrid returned HTTP " + response.getStatusCode().value();
            log.error("[SendGrid] Non-2xx response for {}: {}", recipientEmail, err);
            return IntegrationDtos.ExternalDeliveryResult.builder()
                    .delivered(false)
                    .provider("SendGrid")
                    .status("fallback_queued")
                    .userMessage("Your tickets are confirmed, but the email service is temporarily unavailable. You can view your digital pass in My Tickets.")
                    .errorDetail(err)
                    .build();

        } catch (RestClientException ex) {
            log.error("[SendGrid] External API call failed for {}: {}", recipientEmail, ex.getMessage(), ex);
            return IntegrationDtos.ExternalDeliveryResult.builder()
                    .delivered(false)
                    .provider("SendGrid")
                    .status("fallback_queued")
                    .userMessage("Your tickets are confirmed, but the email service is temporarily unreachable. You can view your digital pass in My Tickets.")
                    .errorDetail(truncate(ex.getMessage(), 450))
                    .build();
        }
    }

    public IntegrationDtos.IntegrationHealth checkHealth() {
        boolean configured = sendGridApiKey != null && !sendGridApiKey.isBlank() && !sendGridApiKey.startsWith("SG.mock");
        if (!configured) {
            return IntegrationDtos.IntegrationHealth.builder()
                    .provider("SendGrid")
                    .configured(false)
                    .reachable(false)
                    .status("simulation_mode")
                    .message("SENDGRID_API_KEY not configured; running in local simulation mode.")
                    .connectTimeoutMs(connectTimeoutMs)
                    .readTimeoutMs(readTimeoutMs)
                    .build();
        }
        try {
            HttpHeaders headers = new HttpHeaders();
            headers.setBearerAuth(sendGridApiKey);
            ResponseEntity<String> res = sendGridRestTemplate.exchange(
                    sendGridBaseUrl + "/v3/scopes", HttpMethod.GET, new HttpEntity<>(headers), String.class);
            boolean ok = res.getStatusCode().is2xxSuccessful();
            return IntegrationDtos.IntegrationHealth.builder()
                    .provider("SendGrid")
                    .configured(true)
                    .reachable(ok)
                    .status(ok ? "healthy" : "degraded")
                    .message(ok ? "SendGrid API reachable." : "SendGrid returned HTTP " + res.getStatusCode().value())
                    .connectTimeoutMs(connectTimeoutMs)
                    .readTimeoutMs(readTimeoutMs)
                    .build();
        } catch (RestClientException ex) {
            log.error("[SendGrid] Health check failed: {}", ex.getMessage());
            return IntegrationDtos.IntegrationHealth.builder()
                    .provider("SendGrid")
                    .configured(true)
                    .reachable(false)
                    .status("unavailable")
                    .message("SendGrid API is currently unreachable; fallback queueing is active.")
                    .connectTimeoutMs(connectTimeoutMs)
                    .readTimeoutMs(readTimeoutMs)
                    .build();
        }
    }

    private String buildReceiptHtml(TicketDetailsDTO details) {
        StringBuilder codesHtml = new StringBuilder();
        for (String code : details.getTicketCodes()) {
            codesHtml.append("<div style='background:#f3f4f6;padding:8px 12px;margin:4px 0;border-radius:6px;font-family:monospace;font-size:16px;font-weight:bold;'>")
                    .append(escapeHtml(code))
                    .append("</div>");
        }
        String formattedDate = details.getEventDate() != null
                ? details.getEventDate().format(DateTimeFormatter.RFC_1123_DATE_TIME) : "TBA";

        return "<div style='font-family:Arial,sans-serif;max-width:600px;margin:auto;border:1px solid #e5e7eb;border-radius:12px;padding:24px;'>"
                + "<h2 style='color:#1e1b4b;margin-bottom:8px;'>EventSync Ticket Confirmation</h2>"
                + "<p><strong>Event:</strong> " + escapeHtml(details.getEventTitle()) + "</p>"
                + "<p><strong>Date:</strong> " + escapeHtml(formattedDate) + "</p>"
                + "<p><strong>Venue:</strong> " + escapeHtml(details.getLocation()) + "</p>"
                + "<p><strong>Tier:</strong> " + escapeHtml(details.getTicketTier()) + " (x" + details.getQuantity() + ")</p>"
                + "<p><strong>Total:</strong> PHP " + details.getTotalAmount() + "</p>"
                + "<h3>Your Digital Ticket Codes:</h3>"
                + codesHtml
                + "</div>";
    }

    private String escapeHtml(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    private String truncate(String s, int max) {
        if (s == null) return "External call failed";
        return s.length() <= max ? s : s.substring(0, max);
    }

    @Data
    @AllArgsConstructor
    public static class TicketDetailsDTO {
        private Integer orderId;
        private String eventTitle;
        private ZonedDateTime eventDate;
        private String location;
        private String ticketTier;
        private Integer quantity;
        private BigDecimal totalAmount;
        private List<String> ticketCodes;
    }
}
