package com.citu.eventsync.dto;

import com.citu.eventsync.model.Order;
import com.citu.eventsync.model.OrderItem;
import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.List;

public final class OrderDtos {

    private OrderDtos() {}

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PurchaseRequest {
        // Optional — if sent, backend verifies it matches the authenticated user (prevents IDOR)
        @JsonAlias("user_id")
        private Integer userId;

        @JsonAlias("ticket_id")
        @NotNull(message = "Ticket type ID is required.")
        @Min(value = 1, message = "Ticket type ID must be positive.")
        private Integer ticketId;

        @NotNull(message = "Quantity is required.")
        @Min(value = 1, message = "Quantity must be at least 1.")
        @Max(value = 10, message = "Maximum 10 tickets per transaction.")
        private Integer quantity;

        @JsonAlias("payment_method")
        @Size(max = 50, message = "Payment method must not exceed 50 characters.")
        private String paymentMethod;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class PurchaseResponse {
        private Integer orderId;
        private String eventTitle;
        private String ticketTier;
        private Integer quantity;
        private BigDecimal totalAmount;
        private String paymentMethod;
        private String paymentRef;
        private List<String> ticketCodes;
        private String emailStatus;
        private String emailNotice;
        private String cloudSyncStatus;
        private String message;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OrderResponse {
        @JsonProperty("order_id")
        private Integer orderId;
        @JsonProperty("user_id")
        private Integer userId;
        @JsonProperty("user_name")
        private String userName;
        @JsonProperty("user_email")
        private String userEmail;
        @JsonProperty("event_id")
        private Integer eventId;
        @JsonProperty("event_title")
        private String eventTitle;
        @JsonProperty("ticket_name")
        private String ticketName;
        private Integer quantity;
        @JsonProperty("total_amount")
        private BigDecimal totalAmount;
        @JsonProperty("payment_method")
        private String paymentMethod;
        @JsonProperty("payment_ref")
        private String paymentRef;
        private String status;
        private ZonedDateTime date;
        @JsonProperty("ticket_codes")
        private List<String> ticketCodes;
        @JsonProperty("checked_in_count")
        private long checkedInCount;

        public static OrderResponse fromEntity(Order order, List<OrderItem> items) {
            List<OrderItem> safeItems = items != null ? items : List.of();
            String tierName = safeItems.isEmpty() || safeItems.get(0).getTicketType() == null
                    ? "General"
                    : safeItems.get(0).getTicketType().getName();
            long checkedIn = safeItems.stream().filter(i -> Boolean.TRUE.equals(i.getCheckedIn())).count();

            return OrderResponse.builder()
                    .orderId(order.getOrderId())
                    .userId(order.getUser().getUserId())
                    .userName(order.getUser().getName())
                    .userEmail(order.getUser().getEmail())
                    .eventId(order.getEvent().getEventId())
                    .eventTitle(order.getEvent().getTitle())
                    .ticketName(tierName)
                    .quantity(safeItems.size())
                    .totalAmount(order.getTotalAmount())
                    .paymentMethod(order.getPaymentMethod())
                    .paymentRef(order.getPaymentRef())
                    .status(order.getStatus())
                    .date(order.getDate())
                    .ticketCodes(safeItems.stream().map(OrderItem::getUniqueCode).toList())
                    .checkedInCount(checkedIn)
                    .build();
        }
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VerifyTicketRequest {
        @NotBlank(message = "Ticket code is required.")
        @Size(min = 5, max = 50, message = "Ticket code must be between 5 and 50 characters.")
        private String code;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class VerifyTicketResponse {
        private boolean verified;
        private String uniqueCode;
        private Integer orderId;
        private String eventTitle;
        private String attendeeName;
        private String ticketTier;
        private ZonedDateTime checkedInAt;
        private String message;
    }
}
