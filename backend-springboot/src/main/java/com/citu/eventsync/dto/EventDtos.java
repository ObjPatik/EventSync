package com.citu.eventsync.dto;

import com.citu.eventsync.model.Event;
import com.citu.eventsync.model.TicketType;
import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.List;

public final class EventDtos {

    private EventDtos() {}

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TicketTierRequest {
        @JsonAlias("ticket_id")
        private Integer ticketId;

        @NotBlank(message = "Ticket tier name is required.")
        @Size(min = 2, max = 100, message = "Ticket tier name must be between 2 and 100 characters.")
        private String name;

        @NotNull(message = "Ticket price is required.")
        @DecimalMin(value = "0.00", message = "Ticket price cannot be negative.")
        @DecimalMax(value = "999999.99", message = "Ticket price exceeds maximum allowed value.")
        private BigDecimal price;

        @NotNull(message = "Ticket quantity is required.")
        @Min(value = 1, message = "Ticket quantity must be at least 1.")
        @Max(value = 100000, message = "Ticket quantity cannot exceed 100,000.")
        private Integer quantity;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EventCreateRequest {
        @NotBlank(message = "Event title is required.")
        @Size(min = 3, max = 200, message = "Event title must be between 3 and 200 characters.")
        private String title;

        @Size(max = 4000, message = "Description must not exceed 4000 characters.")
        private String description;

        @NotNull(message = "Event date is required.")
        private ZonedDateTime date;

        @NotBlank(message = "Event location is required.")
        @Size(min = 3, max = 255, message = "Location must be between 3 and 255 characters.")
        private String location;

        @NotNull(message = "Capacity is required.")
        @Min(value = 1, message = "Capacity must be at least 1.")
        @Max(value = 100000, message = "Capacity cannot exceed 100,000.")
        private Integer capacity;

        @Size(max = 80, message = "Category must not exceed 80 characters.")
        private String category;

        @JsonAlias("banner_url")
        @Size(max = 500, message = "Banner URL must not exceed 500 characters.")
        private String bannerUrl;

        @Valid
        @JsonAlias("ticket_tiers")
        private List<TicketTierRequest> ticketTiers;
    }

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EventUpdateRequest {
        @NotBlank(message = "Event title is required.")
        @Size(min = 3, max = 200, message = "Event title must be between 3 and 200 characters.")
        private String title;

        @Size(max = 4000, message = "Description must not exceed 4000 characters.")
        private String description;

        @NotNull(message = "Event date is required.")
        private ZonedDateTime date;

        @NotBlank(message = "Event location is required.")
        @Size(min = 3, max = 255, message = "Location must be between 3 and 255 characters.")
        private String location;

        @Min(value = 1, message = "Capacity must be at least 1.")
        @Max(value = 100000, message = "Capacity cannot exceed 100,000.")
        private Integer capacity;

        @Size(max = 80, message = "Category must not exceed 80 characters.")
        private String category;

        @JsonAlias("banner_url")
        @Size(max = 500, message = "Banner URL must not exceed 500 characters.")
        private String bannerUrl;

        @Pattern(regexp = "^(draft|published|cancelled)$", message = "Status must be 'draft', 'published', or 'cancelled'.")
        private String status;

        @Valid
        @JsonAlias("ticket_tiers")
        private List<TicketTierRequest> ticketTiers;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TicketTypeResponse {
        @JsonProperty("ticket_id")
        private Integer ticketId;
        private String name;
        private BigDecimal price;
        @JsonProperty("available_qty")
        private Integer availableQty;
        @JsonProperty("initial_qty")
        private Integer initialQty;

        public static TicketTypeResponse fromEntity(TicketType tt) {
            return TicketTypeResponse.builder()
                    .ticketId(tt.getTicketId())
                    .name(tt.getName())
                    .price(tt.getPrice())
                    .availableQty(tt.getAvailableQty())
                    .initialQty(tt.getInitialQty())
                    .build();
        }
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class EventResponse {
        @JsonProperty("event_id")
        private Integer eventId;
        @JsonProperty("org_id")
        private Integer orgId;
        @JsonProperty("organizer_name")
        private String organizerName;
        private String title;
        private String description;
        private ZonedDateTime date;
        private String location;
        private Integer capacity;
        private String category;
        @JsonProperty("banner_url")
        private String bannerUrl;
        private String status;
        @JsonProperty("ticket_types")
        private List<TicketTypeResponse> ticketTypes;
        private String cloudSyncStatus;

        public static EventResponse fromEntity(Event event, List<TicketType> tiers, String cloudSyncStatus) {
            return EventResponse.builder()
                    .eventId(event.getEventId())
                    .orgId(event.getOrganizer() != null ? event.getOrganizer().getUserId() : null)
                    .organizerName(event.getOrganizer() != null ? event.getOrganizer().getName() : null)
                    .title(event.getTitle())
                    .description(event.getDescription())
                    .date(event.getDate())
                    .location(event.getLocation())
                    .capacity(event.getCapacity())
                    .category(event.getCategory())
                    .bannerUrl(event.getBannerUrl())
                    .status(event.getStatus())
                    .ticketTypes(tiers != null ? tiers.stream().map(TicketTypeResponse::fromEntity).toList() : List.of())
                    .cloudSyncStatus(cloudSyncStatus)
                    .build();
        }
    }
}
