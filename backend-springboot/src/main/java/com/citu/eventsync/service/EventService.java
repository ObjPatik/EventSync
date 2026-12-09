package com.citu.eventsync.service;

import com.citu.eventsync.dto.EventDtos;
import com.citu.eventsync.dto.IntegrationDtos;
import com.citu.eventsync.dto.PagedResponse;
import com.citu.eventsync.exception.BadRequestException;
import com.citu.eventsync.exception.ForbiddenException;
import com.citu.eventsync.exception.ResourceNotFoundException;
import com.citu.eventsync.model.Event;
import com.citu.eventsync.model.Order;
import com.citu.eventsync.model.TicketType;
import com.citu.eventsync.model.User;
import com.citu.eventsync.repository.EventRepository;
import com.citu.eventsync.repository.OrderRepository;
import com.citu.eventsync.repository.TicketTypeRepository;
import com.citu.eventsync.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.*;

@Service
@RequiredArgsConstructor
public class EventService {

    private final EventRepository eventRepository;
    private final TicketTypeRepository ticketTypeRepository;
    private final UserRepository userRepository;
    private final OrderRepository orderRepository;
    private final EmailService emailService;
    private final SupabaseSyncService supabaseSyncService;

    @Transactional(readOnly = true)
    public PagedResponse<EventDtos.EventResponse> getPublishedEvents(
            String category, String search, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 50);
        Pageable pageable = PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.ASC, "date"));

        String normCat = (category != null && !category.isBlank() && !"All".equalsIgnoreCase(category))
                ? category.trim() : null;
        String normSearch = (search != null && !search.isBlank()) ? search.trim() : null;

        Page<Event> eventsPage = eventRepository.searchPublished(normCat, normSearch, pageable);
        Page<EventDtos.EventResponse> dtoPage = eventsPage.map(event -> {
            List<TicketType> tiers = ticketTypeRepository.findByEventEventId(event.getEventId());
            return EventDtos.EventResponse.fromEntity(event, tiers, null);
        });
        return PagedResponse.of(dtoPage);
    }

    @Transactional(readOnly = true)
    public EventDtos.EventResponse getEventById(Integer eventId) {
        Event event = eventRepository.findById(eventId)
                .orElseThrow(() -> new ResourceNotFoundException("Event not found with ID: " + eventId));
        List<TicketType> tiers = ticketTypeRepository.findByEventEventId(eventId);
        return EventDtos.EventResponse.fromEntity(event, tiers, null);
    }

    @Transactional
    public EventDtos.EventResponse createEvent(Integer organizerId, EventDtos.EventCreateRequest dto) {
        User organizer = userRepository.findById(organizerId)
                .orElseThrow(() -> new ResourceNotFoundException("Organizer not found."));

        if (!"organizer".equalsIgnoreCase(organizer.getRole())) {
            throw new ForbiddenException("Only organizers can create events.");
        }

        int totalCapacity = dto.getCapacity();
        if (dto.getTicketTiers() != null && !dto.getTicketTiers().isEmpty()) {
            totalCapacity = dto.getTicketTiers().stream()
                    .mapToInt(EventDtos.TicketTierRequest::getQuantity)
                    .sum();
            if (totalCapacity <= 0) {
                throw new BadRequestException("Total ticket tier quantity must be at least 1.");
            }
        }

        Event event = Event.builder()
                .organizer(organizer)
                .title(dto.getTitle().trim())
                .description(dto.getDescription() != null ? dto.getDescription().trim() : "")
                .date(dto.getDate())
                .location(dto.getLocation().trim())
                .capacity(totalCapacity)
                .category(dto.getCategory() != null && !dto.getCategory().isBlank()
                        ? dto.getCategory().trim() : "Community")
                .bannerUrl(dto.getBannerUrl() != null && !dto.getBannerUrl().isBlank()
                        ? dto.getBannerUrl().trim()
                        : "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800")
                .status("published")
                .build();

        Event savedEvent = eventRepository.save(event);

        List<TicketType> savedTiers = new ArrayList<>();
        if (dto.getTicketTiers() != null && !dto.getTicketTiers().isEmpty()) {
            for (EventDtos.TicketTierRequest tier : dto.getTicketTiers()) {
                TicketType tt = TicketType.builder()
                        .event(savedEvent)
                        .name(tier.getName().trim())
                        .price(tier.getPrice())
                        .availableQty(tier.getQuantity())
                        .initialQty(tier.getQuantity())
                        .build();
                savedTiers.add(ticketTypeRepository.save(tt));
            }
        } else {
            TicketType defaultTicket = TicketType.builder()
                    .event(savedEvent)
                    .name("General Admission")
                    .price(BigDecimal.ZERO)
                    .availableQty(totalCapacity)
                    .initialQty(totalCapacity)
                    .build();
            savedTiers.add(ticketTypeRepository.save(defaultTicket));
        }

        // Resilient cloud sync to Supabase (never fails event creation if Supabase is down)
        IntegrationDtos.ExternalDeliveryResult syncResult =
                supabaseSyncService.syncEventRecord(savedEvent.getEventId(), savedEvent.getTitle(), savedEvent.getStatus());

        return EventDtos.EventResponse.fromEntity(savedEvent, savedTiers, syncResult.getStatus());
    }

    @Transactional
    public EventDtos.EventResponse updateEvent(
            Integer eventId, Integer organizerId, EventDtos.EventUpdateRequest dto) {
        Event event = eventRepository.findById(eventId)
                .orElseThrow(() -> new ResourceNotFoundException("Event not found with ID: " + eventId));

        if (!event.getOrganizer().getUserId().equals(organizerId)) {
            throw new ForbiddenException("Forbidden: You do not have permission to edit this event.");
        }

        event.setTitle(dto.getTitle().trim());
        if (dto.getDescription() != null) event.setDescription(dto.getDescription().trim());
        event.setDate(dto.getDate());
        event.setLocation(dto.getLocation().trim());
        if (dto.getCategory() != null && !dto.getCategory().isBlank()) {
            event.setCategory(dto.getCategory().trim());
        }
        if (dto.getBannerUrl() != null && !dto.getBannerUrl().isBlank()) {
            event.setBannerUrl(dto.getBannerUrl().trim());
        }
        if (dto.getStatus() != null && !dto.getStatus().isBlank()) {
            event.setStatus(dto.getStatus().trim().toLowerCase());
        }

        List<TicketType> existingTiers = ticketTypeRepository.findByEventEventId(eventId);
        if (dto.getTicketTiers() != null && !dto.getTicketTiers().isEmpty()) {
            Map<Integer, TicketType> existingMap = new HashMap<>();
            for (TicketType tt : existingTiers) {
                existingMap.put(tt.getTicketId(), tt);
            }

            int updatedRemainingCapacity = 0;
            List<TicketType> finalTiers = new ArrayList<>();
            for (EventDtos.TicketTierRequest tierReq : dto.getTicketTiers()) {
                if (tierReq.getTicketId() != null && existingMap.containsKey(tierReq.getTicketId())) {
                    TicketType existing = existingMap.get(tierReq.getTicketId());
                    int sold = existing.getInitialQty() - existing.getAvailableQty();
                    if (tierReq.getQuantity() < sold) {
                        throw new BadRequestException(
                                "Cannot reduce capacity for tier '" + existing.getName()
                                        + "' below already-sold tickets (" + sold + ").");
                    }
                    existing.setName(tierReq.getName().trim());
                    existing.setPrice(tierReq.getPrice());
                    existing.setInitialQty(tierReq.getQuantity());
                    existing.setAvailableQty(tierReq.getQuantity() - sold);
                    updatedRemainingCapacity += existing.getAvailableQty();
                    finalTiers.add(ticketTypeRepository.save(existing));
                } else {
                    TicketType created = TicketType.builder()
                            .event(event)
                            .name(tierReq.getName().trim())
                            .price(tierReq.getPrice())
                            .availableQty(tierReq.getQuantity())
                            .initialQty(tierReq.getQuantity())
                            .build();
                    updatedRemainingCapacity += tierReq.getQuantity();
                    finalTiers.add(ticketTypeRepository.save(created));
                }
            }
            event.setCapacity(updatedRemainingCapacity);
            existingTiers = finalTiers;
        } else if (dto.getCapacity() != null) {
            event.setCapacity(dto.getCapacity());
        }

        Event saved = eventRepository.save(event);
        IntegrationDtos.ExternalDeliveryResult syncResult =
                supabaseSyncService.syncEventRecord(saved.getEventId(), saved.getTitle(), saved.getStatus());

        return EventDtos.EventResponse.fromEntity(saved, existingTiers, syncResult.getStatus());
    }

    @Transactional
    public Map<String, Object> deleteOrCancelEvent(Integer eventId, Integer organizerId) {
        Event event = eventRepository.findById(eventId)
                .orElseThrow(() -> new ResourceNotFoundException("Event not found with ID: " + eventId));

        if (!event.getOrganizer().getUserId().equals(organizerId)) {
            throw new ForbiddenException("Forbidden: You do not have permission to delete this event.");
        }

        boolean hasActiveOrders = orderRepository.existsByEventEventIdAndStatus(eventId, "completed");
        if (hasActiveOrders) {
            event.setStatus("cancelled");
            eventRepository.save(event);
            supabaseSyncService.syncEventRecord(event.getEventId(), event.getTitle(), "cancelled");
            return Map.of(
                    "action", "cancelled",
                    "event_id", eventId,
                    "message", "Event has active orders and was safely cancelled to preserve attendee records."
            );
        }

        eventRepository.delete(event);
        return Map.of(
                "action", "deleted",
                "event_id", eventId,
                "message", "Event deleted successfully."
        );
    }

    @Transactional
    public Map<String, Object> sendEventReminders(Integer eventId, Integer organizerId) {
        Event event = eventRepository.findById(eventId)
                .orElseThrow(() -> new ResourceNotFoundException("Event not found with ID: " + eventId));

        if (!event.getOrganizer().getUserId().equals(organizerId)) {
            throw new ForbiddenException("Forbidden: You do not own this event.");
        }

        List<Order> orders = orderRepository.findByEventEventId(eventId);
        Map<Integer, User> uniqueAttendees = new LinkedHashMap<>();
        for (Order order : orders) {
            if ("completed".equalsIgnoreCase(order.getStatus())) {
                uniqueAttendees.putIfAbsent(order.getUser().getUserId(), order.getUser());
            }
        }

        int deliveredCount = 0;
        int fallbackCount = 0;
        for (User attendee : uniqueAttendees.values()) {
            IntegrationDtos.ExternalDeliveryResult res = emailService.sendEventReminder(
                    attendee.getUserId(),
                    event.getEventId(),
                    attendee.getEmail(),
                    event.getTitle(),
                    event.getDate(),
                    event.getLocation()
            );
            if (res.isDelivered()) {
                deliveredCount++;
            } else {
                fallbackCount++;
            }
        }

        return Map.of(
                "event_id", eventId,
                "totalRecipients", uniqueAttendees.size(),
                "deliveredCount", deliveredCount,
                "fallbackCount", fallbackCount,
                "message", fallbackCount > 0
                        ? "Reminders processed with fallback queueing due to email service degradation."
                        : "24-hour event reminders sent successfully."
        );
    }
}
