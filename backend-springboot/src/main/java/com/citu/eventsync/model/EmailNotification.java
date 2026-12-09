package com.citu.eventsync.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.ZonedDateTime;

@Entity
@Table(name = "email_notifications", indexes = {
        @Index(name = "idx_email_notifications_user_id", columnList = "user_id"),
        @Index(name = "idx_email_notifications_event_id", columnList = "event_id")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class EmailNotification {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "notification_id")
    private Integer notificationId;

    @Column(nullable = false, length = 50)
    private String type; // 'ticket_receipt', 'event_reminder'

    @Column(name = "order_id")
    private Integer orderId;

    @Column(name = "event_id")
    private Integer eventId;

    @Column(name = "user_id", nullable = false)
    private Integer userId;

    @Column(name = "recipient_email", nullable = false, length = 255)
    private String recipientEmail;

    @Column(nullable = false, length = 255)
    private String subject;

    @Column(nullable = false, length = 50)
    private String provider; // 'SendGrid'

    @Column(nullable = false, length = 40)
    private String status; // 'sent', 'fallback_queued', 'simulated'

    @Column(name = "error_message", length = 500)
    private String errorMessage;

    @Column(name = "sent_at", nullable = false)
    private ZonedDateTime sentAt;

    @PrePersist
    protected void onCreate() {
        if (sentAt == null) {
            sentAt = ZonedDateTime.now();
        }
    }
}
