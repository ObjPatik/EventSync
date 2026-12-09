package com.citu.eventsync;

import com.citu.eventsync.model.*;
import com.citu.eventsync.repository.*;
import com.citu.eventsync.security.JwtUtil;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestTemplate;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.client.ExpectedCount.manyTimes;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CoreFeatureHardeningTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private EventRepository eventRepository;
    @Autowired private TicketTypeRepository ticketTypeRepository;
    @Autowired private OrderRepository orderRepository;
    @Autowired private OrderItemRepository orderItemRepository;
    @Autowired private EmailNotificationRepository notificationRepository;
    @Autowired private PasswordResetRepository passwordResetRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtUtil jwtUtil;

    @Autowired @Qualifier("sendGridRestTemplate") private RestTemplate sendGridRestTemplate;
    @Autowired @Qualifier("supabaseRestTemplate") private RestTemplate supabaseRestTemplate;

    private MockRestServiceServer sendGridServer;
    private MockRestServiceServer supabaseServer;

    private User organizerA;
    private User organizerB;
    private User attendeeA;
    private User attendeeB;
    private String organizerAToken;
    private String organizerBToken;
    private String attendeeAToken;
    private String attendeeBToken;

    private Event publishedEvent;
    private TicketType vipTier;

    @BeforeEach
    void setUp() {
        notificationRepository.deleteAll();
        orderItemRepository.deleteAll();
        orderRepository.deleteAll();
        ticketTypeRepository.deleteAll();
        eventRepository.deleteAll();
        passwordResetRepository.deleteAll();
        userRepository.deleteAll();

        sendGridServer = MockRestServiceServer.bindTo(sendGridRestTemplate).ignoreExpectOrder(true).build();
        supabaseServer = MockRestServiceServer.bindTo(supabaseRestTemplate).ignoreExpectOrder(true).build();

        organizerA = userRepository.save(User.builder()
                .name("Mark Organizer")
                .email("org.a@eventsync.ph")
                .passwordHash(passwordEncoder.encode("Password123!"))
                .role("organizer")
                .build());

        organizerB = userRepository.save(User.builder()
                .name("Other Organizer")
                .email("org.b@eventsync.ph")
                .passwordHash(passwordEncoder.encode("Password123!"))
                .role("organizer")
                .build());

        attendeeA = userRepository.save(User.builder()
                .name("Juan Attendee")
                .email("att.a@citu.edu.ph")
                .passwordHash(passwordEncoder.encode("Password123!"))
                .role("attendee")
                .build());

        attendeeB = userRepository.save(User.builder()
                .name("Maria Attendee")
                .email("att.b@citu.edu.ph")
                .passwordHash(passwordEncoder.encode("Password123!"))
                .role("attendee")
                .build());

        organizerAToken = jwtUtil.generateToken(organizerA.getUserId(), organizerA.getEmail(), organizerA.getRole());
        organizerBToken = jwtUtil.generateToken(organizerB.getUserId(), organizerB.getEmail(), organizerB.getRole());
        attendeeAToken = jwtUtil.generateToken(attendeeA.getUserId(), attendeeA.getEmail(), attendeeA.getRole());
        attendeeBToken = jwtUtil.generateToken(attendeeB.getUserId(), attendeeB.getEmail(), attendeeB.getRole());

        publishedEvent = eventRepository.save(Event.builder()
                .organizer(organizerA)
                .title("Cebu Tech Summit 2026")
                .description("Premier Central Visayas tech event")
                .date(ZonedDateTime.now().plusDays(15))
                .location("Waterfront Cebu City Hotel")
                .capacity(5)
                .category("Technology")
                .status("published")
                .build());

        vipTier = ticketTypeRepository.save(TicketType.builder()
                .event(publishedEvent)
                .name("VIP Pass")
                .price(new BigDecimal("500.00"))
                .availableQty(5)
                .initialQty(5)
                .build());
    }

    // =========================================================================
    // TEST 1: Valid Request — Ticket Purchase (201 Created, Atomic Deduction)
    // =========================================================================
    @Test
    @DisplayName("1. Valid ticket purchase deducts inventory, issues unique code, and dispatches SendGrid receipt")
    void validTicketPurchase_succeedsAndDeductsInventory() throws Exception {
        sendGridServer.expect(manyTimes(), requestTo("https://api.sendgrid.test/v3/mail/send"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withStatus(HttpStatus.ACCEPTED));
        supabaseServer.expect(manyTimes(), requestTo("https://test-project.supabase.test/rest/v1/events"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));

        Map<String, Object> payload = Map.of(
                "ticketId", vipTier.getTicketId(),
                "quantity", 2,
                "paymentMethod", "GCash"
        );

        mockMvc.perform(post("/api/tickets/purchase")
                        .header("Authorization", "Bearer " + attendeeAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.eventTitle").value("Cebu Tech Summit 2026"))
                .andExpect(jsonPath("$.quantity").value(2))
                .andExpect(jsonPath("$.totalAmount").value(1000.00))
                .andExpect(jsonPath("$.ticketCodes", hasSize(2)))
                .andExpect(jsonPath("$.ticketCodes[0]", startsWith("ES-2026-")))
                .andExpect(jsonPath("$.emailStatus").value("sent"))
                .andExpect(jsonPath("$.cloudSyncStatus").value("synced"));

        TicketType updated = ticketTypeRepository.findById(vipTier.getTicketId()).orElseThrow();
        assertThat(updated.getAvailableQty()).isEqualTo(3);
    }

    // =========================================================================
    // TEST 2: Valid Request — Organizer Creates Event (201 Created, Safe DTO)
    // =========================================================================
    @Test
    @DisplayName("2. Valid event creation by organizer returns 201 and never leaks passwordHash")
    void validEventCreation_byOrganizer_returns201AndSafeDto() throws Exception {
        supabaseServer.expect(manyTimes(), requestTo("https://test-project.supabase.test/rest/v1/events"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));

        Map<String, Object> payload = Map.of(
                "title", "CIT-U AI Workshop 2026",
                "description", "Hands-on systems integration workshop",
                "date", ZonedDateTime.now().plusDays(20).toString(),
                "location", "CIT-U Innovation Lab, Cebu City",
                "capacity", 40,
                "category", "Academic",
                "ticketTiers", List.of(
                        Map.of("name", "Student Pass", "price", 0, "quantity", 40)
                )
        );

        MvcResult result = mockMvc.perform(post("/api/events")
                        .header("Authorization", "Bearer " + organizerAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("CIT-U AI Workshop 2026"))
                .andExpect(jsonPath("$.ticket_types", hasSize(1)))
                .andExpect(jsonPath("$.passwordHash").doesNotExist())
                .andReturn();

        assertThat(result.getResponse().getContentAsString()).doesNotContain("passwordHash");
    }

    // =========================================================================
    // TEST 3: Invalid Request (400 Bad Request) — Bean Validation & No Stack Trace
    // =========================================================================
    @Test
    @DisplayName("3. Invalid event payload triggers Bean Validation 400 with fieldErrors and no stack trace")
    void invalidEventCreation_returns400WithFieldErrors() throws Exception {
        Map<String, Object> badPayload = Map.of(
                "title", "A",
                "location", "",
                "capacity", 0
        );

        MvcResult res = mockMvc.perform(post("/api/events")
                        .header("Authorization", "Bearer " + organizerAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(badPayload)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.fieldErrors.title").exists())
                .andExpect(jsonPath("$.fieldErrors.location").exists())
                .andExpect(jsonPath("$.fieldErrors.capacity").exists())
                .andExpect(jsonPath("$.trace").doesNotExist())
                .andReturn();

        assertThat(res.getResponse().getContentAsString()).doesNotContain("java.lang");
    }

    // =========================================================================
    // TEST 4: Invalid Request (400 Bad Request) — Ticket Quantity Bounds
    // =========================================================================
    @Test
    @DisplayName("4. Ticket purchase with quantity > 10 returns 400 Bad Request")
    void invalidTicketQuantity_returns400() throws Exception {
        Map<String, Object> payload = Map.of(
                "ticketId", vipTier.getTicketId(),
                "quantity", 25
        );

        mockMvc.perform(post("/api/tickets/purchase")
                        .header("Authorization", "Bearer " + attendeeAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.fieldErrors.quantity").exists());
    }

    // =========================================================================
    // TEST 5: Unauthenticated Request (401 Unauthorized)
    // =========================================================================
    @Test
    @DisplayName("5. Unauthenticated request to protected endpoint returns 401 Unauthorized JSON")
    void unauthenticatedPurchase_returns401() throws Exception {
        Map<String, Object> payload = Map.of(
                "ticketId", vipTier.getTicketId(),
                "quantity", 1
        );

        mockMvc.perform(post("/api/tickets/purchase")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.error").value("Unauthorized"))
                .andExpect(jsonPath("$.message").isNotEmpty());
    }

    // =========================================================================
    // TEST 6: Role-Based Access Control (403 Forbidden)
    // =========================================================================
    @Test
    @DisplayName("6. Attendee attempting to create an event is rejected with 403 Forbidden by Spring Security")
    void attendeeCannotCreateEvent_returns403() throws Exception {
        Map<String, Object> payload = Map.of(
                "title", "Unauthorized Event",
                "date", ZonedDateTime.now().plusDays(10).toString(),
                "location", "Cebu City",
                "capacity", 20
        );

        mockMvc.perform(post("/api/events")
                        .header("Authorization", "Bearer " + attendeeAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));
    }

    // =========================================================================
    // TEST 7: Access to Another User's Record (IDOR -> 403 Forbidden)
    // =========================================================================
    @Test
    @DisplayName("7. Attendee B cannot view or cancel Attendee A's order by changing order ID (403 Forbidden)")
    void attendeeBCannotAccessAttendeeAOrder_returns403() throws Exception {
        Order orderA = orderRepository.save(Order.builder()
                .user(attendeeA)
                .event(publishedEvent)
                .totalAmount(new BigDecimal("500.00"))
                .paymentMethod("GCash")
                .status("completed")
                .date(ZonedDateTime.now())
                .build());

        mockMvc.perform(get("/api/orders/" + orderA.getOrderId())
                        .header("Authorization", "Bearer " + attendeeBToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));

        mockMvc.perform(post("/api/orders/" + orderA.getOrderId() + "/cancel")
                        .header("Authorization", "Bearer " + attendeeBToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));
    }

    // =========================================================================
    // TEST 8: Organizer Ownership Guard (IDOR -> 403 Forbidden)
    // =========================================================================
    @Test
    @DisplayName("8. Organizer B cannot edit or delete Organizer A's event (403 Forbidden)")
    void organizerBCannotModifyOrganizerAEvent_returns403() throws Exception {
        Map<String, Object> updatePayload = Map.of(
                "title", "Hijacked Event Title",
                "date", ZonedDateTime.now().plusDays(15).toString(),
                "location", "Hijacked Location"
        );

        mockMvc.perform(put("/api/events/" + publishedEvent.getEventId())
                        .header("Authorization", "Bearer " + organizerBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(updatePayload)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));

        mockMvc.perform(delete("/api/events/" + publishedEvent.getEventId())
                        .header("Authorization", "Bearer " + organizerBToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));
    }

    // =========================================================================
    // TEST 9: Business Rule — Overselling Prevention (409 Conflict)
    // =========================================================================
    @Test
    @DisplayName("9. Purchasing more tickets than available returns 409 Conflict without corrupting inventory")
    void oversellingPurchase_returns409Conflict() throws Exception {
        Map<String, Object> payload = Map.of(
                "ticketId", vipTier.getTicketId(),
                "quantity", 6
        );

        mockMvc.perform(post("/api/tickets/purchase")
                        .header("Authorization", "Bearer " + attendeeAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.message", containsString("Sold Out")));

        TicketType untouched = ticketTypeRepository.findById(vipTier.getTicketId()).orElseThrow();
        assertThat(untouched.getAvailableQty()).isEqualTo(5);
    }

    // =========================================================================
    // TEST 10: External System 1 Failure — SendGrid Down / Timeout Graceful Fallback
    // =========================================================================
    @Test
    @DisplayName("10. When SendGrid times out or fails, checkout still succeeds (201) with fallback_queued notice")
    void sendGridFailure_degradesGracefullyWithoutCrashingCheckout() throws Exception {
        sendGridServer.expect(manyTimes(), requestTo("https://api.sendgrid.test/v3/mail/send"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(request -> {
                    throw new ResourceAccessException("Read timed out connecting to SendGrid");
                });
        supabaseServer.expect(manyTimes(), requestTo("https://test-project.supabase.test/rest/v1/events"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withSuccess("[]", MediaType.APPLICATION_JSON));

        Map<String, Object> payload = Map.of(
                "ticketId", vipTier.getTicketId(),
                "quantity", 1,
                "paymentMethod", "Maya"
        );

        mockMvc.perform(post("/api/tickets/purchase")
                        .header("Authorization", "Bearer " + attendeeAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.emailStatus").value("fallback_queued"))
                .andExpect(jsonPath("$.emailNotice", containsString("temporarily unreachable")))
                .andExpect(jsonPath("$.ticketCodes", hasSize(1)));

        assertThat(notificationRepository.findAll()).hasSize(1);
        assertThat(notificationRepository.findAll().get(0).getStatus()).isEqualTo("fallback_queued");
    }

    // =========================================================================
    // TEST 11: External System 2 Failure — Supabase Down / 503 Graceful Fallback
    // =========================================================================
    @Test
    @DisplayName("11. When Supabase REST API returns 503/timeout, event creation & diagnostics degrade gracefully")
    void supabaseFailure_degradesGracefullyWithoutCrashing() throws Exception {
        supabaseServer.expect(manyTimes(), requestTo("https://test-project.supabase.test/rest/v1/events"))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));

        Map<String, Object> payload = Map.of(
                "title", "Resilient Community Meetup",
                "date", ZonedDateTime.now().plusDays(12).toString(),
                "location", "IT Park Cebu",
                "capacity", 30
        );

        mockMvc.perform(post("/api/events")
                        .header("Authorization", "Bearer " + organizerAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("Resilient Community Meetup"))
                .andExpect(jsonPath("$.cloudSyncStatus").value("fallback_local"));
    }

    // =========================================================================
    // TEST 12: Pagination & Duplicate Gate Check-In Guard (409 Conflict)
    // =========================================================================
    @Test
    @DisplayName("12. Event list is paginated and duplicate gate ticket scan returns 409 Conflict")
    void paginationAndDuplicateGateCheckInGuard() throws Exception {
        // Verify paginated event discovery
        mockMvc.perform(get("/api/events?page=0&size=5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(5))
                .andExpect(jsonPath("$.totalElements").value(1));

        // Seed an order item and verify check-in + duplicate check-in rejection
        Order order = orderRepository.save(Order.builder()
                .user(attendeeA)
                .event(publishedEvent)
                .totalAmount(new BigDecimal("500.00"))
                .status("completed")
                .date(ZonedDateTime.now())
                .build());
        orderItemRepository.save(OrderItem.builder()
                .order(order)
                .ticketType(vipTier)
                .uniqueCode("ES-2026-TEST01")
                .checkedIn(false)
                .build());

        Map<String, Object> verifyReq = Map.of("code", "ES-2026-TEST01");

        mockMvc.perform(post("/api/tickets/verify")
                        .header("Authorization", "Bearer " + organizerAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(verifyReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true));

        // Second scan must return 409 Conflict
        mockMvc.perform(post("/api/tickets/verify")
                        .header("Authorization", "Bearer " + organizerAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(verifyReq)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409))
                .andExpect(jsonPath("$.message", containsString("already checked in")));
    }
}
