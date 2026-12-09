package com.citu.eventsync.controller;

import com.citu.eventsync.dto.OrderDtos;
import com.citu.eventsync.dto.PagedResponse;
import com.citu.eventsync.security.UserPrincipal;
import com.citu.eventsync.service.OrderService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class OrderController {

    private final OrderService orderService;

    /**
     * FR-007, FR-008, FR-009, FR-012: Purchase tickets atomically with overselling lock and email receipt.
     */
    @PostMapping("/tickets/purchase")
    public ResponseEntity<OrderDtos.PurchaseResponse> purchaseTickets(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody OrderDtos.PurchaseRequest request) {
        OrderDtos.PurchaseResponse response = orderService.processPurchase(principal.getUserId(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    /**
     * Gate Pass Verification & Check-In Scanner (ORGANIZER role & event ownership enforced).
     */
    @PostMapping("/tickets/verify")
    @PreAuthorize("hasRole('ORGANIZER')")
    public ResponseEntity<OrderDtos.VerifyTicketResponse> verifyTicket(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody OrderDtos.VerifyTicketRequest request) {
        return ResponseEntity.ok(orderService.verifyAndCheckInTicket(principal.getUserId(), request.getCode()));
    }

    /**
     * Paginated list of authenticated attendee's own orders.
     */
    @GetMapping("/orders/me")
    public ResponseEntity<PagedResponse<OrderDtos.OrderResponse>> getMyOrders(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(orderService.getOrdersForUser(principal.getUserId(), page, size));
    }

    /**
     * Paginated list of orders for organizer's own events.
     */
    @GetMapping("/orders/organizer")
    @PreAuthorize("hasRole('ORGANIZER')")
    public ResponseEntity<PagedResponse<OrderDtos.OrderResponse>> getOrganizerOrders(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok(orderService.getOrdersForOrganizer(principal.getUserId(), page, size));
    }

    /**
     * Single order lookup with strict ownership check (403 Forbidden if not buyer or event organizer).
     */
    @GetMapping("/orders/{id}")
    public ResponseEntity<OrderDtos.OrderResponse> getOrderById(
            @PathVariable Integer id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(orderService.getOrderById(id, principal.getUserId()));
    }

    /**
     * Attendee order cancellation with ownership check and atomic inventory restoration.
     */
    @PostMapping("/orders/{id}/cancel")
    public ResponseEntity<OrderDtos.OrderResponse> cancelOrder(
            @PathVariable Integer id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(orderService.cancelOrder(id, principal.getUserId()));
    }
}
