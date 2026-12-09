package com.citu.eventsync.controller;

import com.citu.eventsync.dto.PagedResponse;
import com.citu.eventsync.model.EmailNotification;
import com.citu.eventsync.repository.EmailNotificationRepository;
import com.citu.eventsync.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.ZonedDateTime;
import java.util.Map;

@RestController
@RequestMapping("/api/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final EmailNotificationRepository notificationRepository;

    @GetMapping("/me")
    public ResponseEntity<PagedResponse<NotificationDto>> getMyNotifications(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {

        Page<EmailNotification> rawPage = notificationRepository.findByUserIdOrderBySentAtDesc(
                principal.getUserId(),
                PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 50))
        );

        Page<NotificationDto> dtoPage = rawPage.map(n -> new NotificationDto(
                n.getNotificationId(),
                n.getType(),
                n.getOrderId(),
                n.getEventId(),
                n.getRecipientEmail(),
                n.getSubject(),
                n.getProvider(),
                n.getStatus(),
                n.getSentAt()
        ));

        return ResponseEntity.ok(PagedResponse.of(dtoPage));
    }

    public record NotificationDto(
            Integer notificationId,
            String type,
            Integer orderId,
            Integer eventId,
            String recipientEmail,
            String subject,
            String provider,
            String status,
            ZonedDateTime sentAt
    ) {}
}
