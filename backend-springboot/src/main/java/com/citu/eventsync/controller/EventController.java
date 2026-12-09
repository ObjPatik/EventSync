package com.citu.eventsync.controller;

import com.citu.eventsync.dto.EventDtos;
import com.citu.eventsync.dto.PagedResponse;
import com.citu.eventsync.security.UserPrincipal;
import com.citu.eventsync.service.EventService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/events")
@RequiredArgsConstructor
public class EventController {

    private final EventService eventService;

    /**
     * FR-006: Paginated public event discovery feed with optional category and search filtering.
     */
    @GetMapping
    public ResponseEntity<PagedResponse<EventDtos.EventResponse>> getPublishedEvents(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String search,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(eventService.getPublishedEvents(category, search, page, size));
    }

    @GetMapping("/{id}")
    public ResponseEntity<EventDtos.EventResponse> getEventById(@PathVariable Integer id) {
        return ResponseEntity.ok(eventService.getEventById(id));
    }

    /**
     * FR-004 & FR-005: Create and publish event with ticket tiers (ORGANIZER role required).
     */
    @PostMapping
    @PreAuthorize("hasRole('ORGANIZER')")
    public ResponseEntity<EventDtos.EventResponse> createEvent(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody EventDtos.EventCreateRequest dto) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(eventService.createEvent(principal.getUserId(), dto));
    }

    /**
     * FR-004 & FR-005: Update event (owner-only).
     */
    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ORGANIZER')")
    public ResponseEntity<EventDtos.EventResponse> updateEvent(
            @PathVariable Integer id,
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody EventDtos.EventUpdateRequest dto) {
        return ResponseEntity.ok(eventService.updateEvent(id, principal.getUserId(), dto));
    }

    /**
     * FR-004: Safe delete or cancel event (owner-only).
     */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ORGANIZER')")
    public ResponseEntity<Map<String, Object>> deleteOrCancelEvent(
            @PathVariable Integer id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(eventService.deleteOrCancelEvent(id, principal.getUserId()));
    }

    /**
     * FR-013: Dispatch 24-hour event reminders to registered attendees (owner-only).
     */
    @PostMapping("/{id}/send-reminders")
    @PreAuthorize("hasRole('ORGANIZER')")
    public ResponseEntity<Map<String, Object>> sendReminders(
            @PathVariable Integer id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(eventService.sendEventReminders(id, principal.getUserId()));
    }
}
