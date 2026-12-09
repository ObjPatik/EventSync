package com.citu.eventsync.controller;

import com.citu.eventsync.exception.ForbiddenException;
import com.citu.eventsync.exception.ResourceNotFoundException;
import com.citu.eventsync.model.Event;
import com.citu.eventsync.model.Order;
import com.citu.eventsync.model.OrderItem;
import com.citu.eventsync.repository.EventRepository;
import com.citu.eventsync.repository.OrderItemRepository;
import com.citu.eventsync.repository.OrderRepository;
import com.citu.eventsync.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.*;

@RestController
@RequestMapping("/api/organizer")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ORGANIZER')")
public class OrganizerController {

    private final EventRepository eventRepository;
    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;

    /**
     * FR-010: Real-time ticket sales and revenue dashboard (strictly scoped to authenticated organizer).
     */
    @GetMapping("/dashboard/{orgId}")
    @Transactional(readOnly = true)
    public ResponseEntity<Map<String, Object>> getDashboardStats(
            @PathVariable Integer orgId,
            @AuthenticationPrincipal UserPrincipal principal) {

        if (!orgId.equals(principal.getUserId())) {
            throw new ForbiddenException("Forbidden: You can only view your own organizer dashboard.");
        }

        List<Event> events = eventRepository.findByOrganizerUserId(orgId);
        BigDecimal totalRevenue = BigDecimal.ZERO;
        int totalTicketsSold = 0;
        long totalCheckedIn = 0;
        List<Map<String, Object>> eventSummaries = new ArrayList<>();

        for (Event event : events) {
            List<Order> orders = orderRepository.findByEventEventId(event.getEventId()).stream()
                    .filter(o -> "completed".equalsIgnoreCase(o.getStatus()))
                    .toList();

            BigDecimal eventRev = orders.stream()
                    .map(Order::getTotalAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            totalRevenue = totalRevenue.add(eventRev);

            int eventSold = 0;
            long eventCheckedIn = 0;
            for (Order o : orders) {
                List<OrderItem> items = orderItemRepository.findByOrderOrderId(o.getOrderId());
                eventSold += items.size();
                eventCheckedIn += items.stream().filter(i -> Boolean.TRUE.equals(i.getCheckedIn())).count();
            }
            totalTicketsSold += eventSold;
            totalCheckedIn += eventCheckedIn;

            eventSummaries.add(Map.of(
                    "eventId", event.getEventId(),
                    "title", event.getTitle(),
                    "date", event.getDate(),
                    "location", event.getLocation(),
                    "capacity", event.getCapacity(),
                    "status", event.getStatus(),
                    "ticketsSold", eventSold,
                    "checkedIn", eventCheckedIn,
                    "revenue", eventRev
            ));
        }

        return ResponseEntity.ok(Map.of(
                "orgId", orgId,
                "totalEvents", events.size(),
                "totalRevenue", totalRevenue,
                "totalTicketsSold", totalTicketsSold,
                "totalCheckedIn", totalCheckedIn,
                "events", eventSummaries
        ));
    }

    /**
     * FR-011: Export registered attendees in RFC-4180 CSV format (event owner-only).
     */
    @GetMapping("/events/{eventId}/attendees/export-csv")
    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> exportAttendeesCsv(
            @PathVariable Integer eventId,
            @AuthenticationPrincipal UserPrincipal principal) {

        Event event = eventRepository.findById(eventId)
                .orElseThrow(() -> new ResourceNotFoundException("Event not found with ID: " + eventId));

        if (!event.getOrganizer().getUserId().equals(principal.getUserId())) {
            throw new ForbiddenException("Forbidden: You do not have permission to export attendees for this event.");
        }

        List<Order> orders = orderRepository.findByEventEventId(eventId);
        StringBuilder csv = new StringBuilder();
        csv.append("Order ID,Event Title,Attendee Name,Attendee Email,Ticket Tier,Unique Code,Checked In,Purchase Date,Amount (PHP)\n");

        for (Order order : orders) {
            if (!"completed".equalsIgnoreCase(order.getStatus())) continue;
            List<OrderItem> items = orderItemRepository.findByOrderOrderId(order.getOrderId());
            for (OrderItem item : items) {
                csv.append(order.getOrderId()).append(",")
                        .append(escapeCsv(event.getTitle())).append(",")
                        .append(escapeCsv(order.getUser().getName())).append(",")
                        .append(escapeCsv(order.getUser().getEmail())).append(",")
                        .append(escapeCsv(item.getTicketType() != null ? item.getTicketType().getName() : "General")).append(",")
                        .append(escapeCsv(item.getUniqueCode())).append(",")
                        .append(Boolean.TRUE.equals(item.getCheckedIn()) ? "Yes" : "No").append(",")
                        .append(order.getDate()).append(",")
                        .append(order.getTotalAmount()).append("\n");
            }
        }

        byte[] csvBytes = csv.toString().getBytes(StandardCharsets.UTF_8);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"attendees_event_" + eventId + ".csv\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(csvBytes);
    }

    private String escapeCsv(String value) {
        if (value == null) return "\"\"";
        return "\"" + value.replace("\"", "\"\"") + "\"";
    }
}
