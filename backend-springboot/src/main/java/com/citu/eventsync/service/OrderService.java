package com.citu.eventsync.service;

import com.citu.eventsync.dto.IntegrationDtos;
import com.citu.eventsync.dto.OrderDtos;
import com.citu.eventsync.dto.PagedResponse;
import com.citu.eventsync.exception.*;
import com.citu.eventsync.model.*;
import com.citu.eventsync.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class OrderService {

    private final OrderRepository orderRepository;
    private final TicketTypeRepository ticketRepository;
    private final OrderItemRepository orderItemRepository;
    private final UserRepository userRepository;
    private final EventRepository eventRepository;
    private final EmailService emailService;
    private final SupabaseSyncService supabaseSyncService;

    private static final String CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    public String generateTicketCode() {
        StringBuilder sb = new StringBuilder("ES-2026-");
        for (int i = 0; i < 6; i++) {
            sb.append(CODE_CHARS.charAt(RANDOM.nextInt(CODE_CHARS.length())));
        }
        return sb.toString();
    }

    /**
     * FR-007, FR-008, FR-009, FR-012:
     * Atomic ticket purchase with pessimistic write lock, IDOR protection,
     * overselling guard (409 Conflict), and resilient external SendGrid + Supabase calls.
     */
    @Transactional(isolation = Isolation.REPEATABLE_READ)
    public OrderDtos.PurchaseResponse processPurchase(
            Integer authenticatedUserId, OrderDtos.PurchaseRequest request) {

        // Strict IDOR guard: reject forged userId in body
        if (request.getUserId() != null && !request.getUserId().equals(authenticatedUserId)) {
            throw new ForbiddenException("Forbidden: You cannot purchase tickets on behalf of another user.");
        }

        int qty = request.getQuantity();
        if (qty < 1 || qty > 10) {
            throw new BadRequestException("Quantity must be between 1 and 10 tickets per transaction.");
        }

        User user = userRepository.findById(authenticatedUserId)
                .orElseThrow(() -> new ResourceNotFoundException("User not found."));

        // Row-level pessimistic write lock to prevent overselling
        TicketType ticket = ticketRepository.findByIdWithLock(request.getTicketId())
                .orElseThrow(() -> new ResourceNotFoundException("Ticket tier not found with ID: " + request.getTicketId()));

        Event event = ticket.getEvent();
        if (!"published".equalsIgnoreCase(event.getStatus())) {
            throw new ConflictException("Tickets cannot be purchased for an event that is not published.");
        }

        if (ticket.getAvailableQty() < qty) {
            throw new ConflictException(
                    "Sold Out: Requested " + qty + " tickets, but only " + ticket.getAvailableQty() + " remaining.");
        }

        // Deduct inventory atomically
        ticket.setAvailableQty(ticket.getAvailableQty() - qty);
        ticketRepository.save(ticket);

        event.setCapacity(Math.max(0, event.getCapacity() - qty));
        eventRepository.save(event);

        BigDecimal totalAmount = ticket.getPrice().multiply(BigDecimal.valueOf(qty));
        String paymentMethod = totalAmount.compareTo(BigDecimal.ZERO) == 0
                ? "Free Admission"
                : (request.getPaymentMethod() != null && !request.getPaymentMethod().isBlank()
                ? request.getPaymentMethod().trim() : "GCash");
        String paymentRef = "PAY-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();

        Order order = Order.builder()
                .user(user)
                .event(event)
                .totalAmount(totalAmount)
                .paymentMethod(paymentMethod)
                .paymentRef(paymentRef)
                .status("completed")
                .date(ZonedDateTime.now())
                .build();
        Order savedOrder = orderRepository.save(order);

        List<String> generatedCodes = new ArrayList<>();
        for (int i = 0; i < qty; i++) {
            String code = generateUniqueCode();
            generatedCodes.add(code);
            OrderItem item = OrderItem.builder()
                    .order(savedOrder)
                    .ticketType(ticket)
                    .uniqueCode(code)
                    .checkedIn(false)
                    .build();
            orderItemRepository.save(item);
        }

        // External System 1: SendGrid Email Receipt (graceful fallback on failure)
        IntegrationDtos.ExternalDeliveryResult emailResult = emailService.sendTicketReceipt(
                user.getUserId(),
                event.getEventId(),
                user.getEmail(),
                new EmailService.TicketDetailsDTO(
                        savedOrder.getOrderId(),
                        event.getTitle(),
                        event.getDate(),
                        event.getLocation(),
                        ticket.getName(),
                        qty,
                        totalAmount,
                        generatedCodes
                )
        );

        // External System 2: Supabase Cloud Sync (graceful fallback on failure)
        IntegrationDtos.ExternalDeliveryResult syncResult =
                supabaseSyncService.syncEventRecord(event.getEventId(), event.getTitle(), event.getStatus());

        return OrderDtos.PurchaseResponse.builder()
                .orderId(savedOrder.getOrderId())
                .eventTitle(event.getTitle())
                .ticketTier(ticket.getName())
                .quantity(qty)
                .totalAmount(totalAmount)
                .paymentMethod(paymentMethod)
                .paymentRef(paymentRef)
                .ticketCodes(generatedCodes)
                .emailStatus(emailResult.getStatus())
                .emailNotice(emailResult.getUserMessage())
                .cloudSyncStatus(syncResult.getStatus())
                .message("Purchase Successful")
                .build();
    }

    @Transactional(readOnly = true)
    public OrderDtos.OrderResponse getOrderById(Integer orderId, Integer authenticatedUserId) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found with ID: " + orderId));

        boolean isBuyer = order.getUser().getUserId().equals(authenticatedUserId);
        boolean isEventOrganizer = order.getEvent().getOrganizer().getUserId().equals(authenticatedUserId);
        if (!isBuyer && !isEventOrganizer) {
            throw new ForbiddenException("Forbidden: You do not have permission to view this order.");
        }

        List<OrderItem> items = orderItemRepository.findByOrderOrderId(orderId);
        return OrderDtos.OrderResponse.fromEntity(order, items);
    }

    @Transactional(readOnly = true)
    public PagedResponse<OrderDtos.OrderResponse> getOrdersForUser(Integer userId, int page, int size) {
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 50),
                Sort.by(Sort.Direction.DESC, "date"));
        Page<Order> ordersPage = orderRepository.findByUserUserId(userId, pageable);
        Page<OrderDtos.OrderResponse> dtoPage = ordersPage.map(o ->
                OrderDtos.OrderResponse.fromEntity(o, orderItemRepository.findByOrderOrderId(o.getOrderId())));
        return PagedResponse.of(dtoPage);
    }

    @Transactional(readOnly = true)
    public PagedResponse<OrderDtos.OrderResponse> getOrdersForOrganizer(Integer orgId, int page, int size) {
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.min(Math.max(1, size), 50),
                Sort.by(Sort.Direction.DESC, "date"));
        Page<Order> ordersPage = orderRepository.findByEventOrganizerUserId(orgId, pageable);
        Page<OrderDtos.OrderResponse> dtoPage = ordersPage.map(o ->
                OrderDtos.OrderResponse.fromEntity(o, orderItemRepository.findByOrderOrderId(o.getOrderId())));
        return PagedResponse.of(dtoPage);
    }

    @Transactional
    public OrderDtos.OrderResponse cancelOrder(Integer orderId, Integer authenticatedUserId) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new ResourceNotFoundException("Order not found with ID: " + orderId));

        if (!order.getUser().getUserId().equals(authenticatedUserId)) {
            throw new ForbiddenException("Forbidden: You cannot cancel another user's order.");
        }
        if ("cancelled".equalsIgnoreCase(order.getStatus())) {
            throw new ConflictException("Order is already cancelled.");
        }

        List<OrderItem> items = orderItemRepository.findByOrderOrderId(orderId);
        boolean anyCheckedIn = items.stream().anyMatch(i -> Boolean.TRUE.equals(i.getCheckedIn()));
        if (anyCheckedIn) {
            throw new ConflictException("Cannot cancel an order with already checked-in tickets.");
        }

        order.setStatus("cancelled");
        orderRepository.save(order);

        // Atomically restore inventory
        if (!items.isEmpty()) {
            TicketType ticket = ticketRepository.findByIdWithLock(items.get(0).getTicketType().getTicketId())
                    .orElse(null);
            if (ticket != null) {
                ticket.setAvailableQty(Math.min(ticket.getInitialQty(), ticket.getAvailableQty() + items.size()));
                ticketRepository.save(ticket);
            }
            Event event = order.getEvent();
            event.setCapacity(event.getCapacity() + items.size());
            eventRepository.save(event);
        }

        return OrderDtos.OrderResponse.fromEntity(order, items);
    }

    @Transactional
    public OrderDtos.VerifyTicketResponse verifyAndCheckInTicket(Integer organizerId, String uniqueCode) {
        OrderItem item = orderItemRepository.findByUniqueCode(uniqueCode.trim())
                .orElseThrow(() -> new ResourceNotFoundException("Ticket code not found: " + uniqueCode));

        Order order = item.getOrder();
        Event event = order.getEvent();

        if (!event.getOrganizer().getUserId().equals(organizerId)) {
            throw new ForbiddenException("Forbidden: You can only verify tickets for your own events.");
        }
        if ("cancelled".equalsIgnoreCase(order.getStatus())) {
            throw new ConflictException("Ticket belongs to a cancelled order and is no longer valid.");
        }
        if (Boolean.TRUE.equals(item.getCheckedIn())) {
            throw new ConflictException("Duplicate gate scan: Ticket " + uniqueCode + " was already checked in at " + item.getCheckedInAt());
        }

        item.setCheckedIn(true);
        item.setCheckedInAt(ZonedDateTime.now());
        orderItemRepository.save(item);

        return OrderDtos.VerifyTicketResponse.builder()
                .verified(true)
                .uniqueCode(item.getUniqueCode())
                .orderId(order.getOrderId())
                .eventTitle(event.getTitle())
                .attendeeName(order.getUser().getName())
                .ticketTier(item.getTicketType().getName())
                .checkedInAt(item.getCheckedInAt())
                .message("Ticket verified and attendee checked in.")
                .build();
    }

    private String generateUniqueCode() {
        for (int attempt = 0; attempt < 10; attempt++) {
            String candidate = generateTicketCode();
            if (orderItemRepository.findByUniqueCode(candidate).isEmpty()) {
                return candidate;
            }
        }
        return "ES-2026-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
    }
}
