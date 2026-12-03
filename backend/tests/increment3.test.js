/**
 * EventSync - Project Development Increment 3 Automated Integration Test Suite
 * Verifies SRS Core System Features: FR-004 through FR-013
 * - Feature 2: Event Creation, Editing, Deletion/Cancellation, Discovery (FR-004, FR-005, FR-006)
 * - Feature 3: Ticket Purchasing, Real-Time Capacity Deduction, Digital Pass Generation (FR-007, FR-008, FR-009)
 * - Feature 4: Organizer Dashboard Analytics, CSV Export, Gate Check-In (FR-010, FR-011)
 * - Feature 5: Automated SendGrid Ticket Receipts & 24h Event Reminders (FR-012, FR-013)
 */

const PORT = process.env.TEST_PORT || 8089;
const BASE_URL = `http://127.0.0.1:${PORT}/api`;

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  [PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`  [FAIL] ${name}`);
    console.error(`         -> ${err.message}`);
    failed++;
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'Assertion failed');
}

async function run() {
  console.log('\n==============================================================');
  console.log('  EventSync Increment 3 - Core System Features Test Suite');
  console.log('==============================================================\n');

  let orgToken = '';
  let attToken = '';
  let createdEventId = null;
  let vipTicketId = null;
  let regularTicketId = null;
  let purchasedOrderId = null;
  let purchasedCode = null;
  let cancelOrderId = null;
  let tempEventId = null;

  // 1. Authenticate Organizer & Attendee
  await test('Test 1: Authenticate Organizer & Attendee accounts (FR-001, FR-002)', async () => {
    const r1 = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'mark.organizer@eventsync.ph', password: 'Password123!' })
    });
    assert(r1.status === 200, `Expected 200 for organizer login, got ${r1.status}`);
    const d1 = await r1.json();
    orgToken = d1.token;
    assert(orgToken && d1.user.role === 'organizer', 'Organizer JWT missing');

    const r2 = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'cit.student@citu.edu.ph', password: 'Password123!' })
    });
    assert(r2.status === 200, `Expected 200 for attendee login, got ${r2.status}`);
    const d2 = await r2.json();
    attToken = d2.token;
    assert(attToken && d2.user.role === 'attendee', 'Attendee JWT missing');
  });

  // 2. Public Discovery Feed with Search & Category Filters
  await test('Test 2: GET /api/events supports search & category filtering (FR-006)', async () => {
    const rAll = await fetch(`${BASE_URL}/events`);
    assert(rAll.status === 200, 'Expected 200 on GET /api/events');
    const allEvents = await rAll.json();
    assert(Array.isArray(allEvents) && allEvents.length >= 2, 'Expected seeded events');

    const rFiltered = await fetch(`${BASE_URL}/events?category=Technology&search=Summit`);
    const filtered = await rFiltered.json();
    assert(filtered.length >= 1 && filtered[0].title.includes('Summit'), 'Search/category filter failed');
  });

  // 3. Input Validation on Event Creation
  await test('Test 3: POST /api/events rejects invalid title & negative price with 400 (FR-004, FR-005)', async () => {
    const r1 = await fetch(`${BASE_URL}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgToken}` },
      body: JSON.stringify({ title: 'AB', location: 'Cebu', date: '2026-12-30T09:00:00Z', ticket_tiers: [{ name: 'GA', price: 100, quantity: 10 }] })
    });
    assert(r1.status === 400, `Expected 400 for short title, got ${r1.status}`);

    const r2 = await fetch(`${BASE_URL}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgToken}` },
      body: JSON.stringify({ title: 'Valid Event Name', location: 'CIT-U Cebu', date: '2026-12-30T09:00:00Z', ticket_tiers: [{ name: 'GA', price: -50, quantity: 10 }] })
    });
    assert(r2.status === 400, `Expected 400 for negative price, got ${r2.status}`);
  });

  // 4. RBAC Guard on Event Creation
  await test('Test 4: POST /api/events rejects Attendee role with 403 Forbidden (FR-002)', async () => {
    const r = await fetch(`${BASE_URL}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${attToken}` },
      body: JSON.stringify({
        title: 'Unauthorized Event',
        location: 'Cebu City',
        date: '2026-12-30T09:00:00Z',
        ticket_tiers: [{ name: 'General', price: 100, quantity: 20 }]
      })
    });
    assert(r.status === 403, `Expected 403 Forbidden for attendee creating event, got ${r.status}`);
  });

  // 5. Create & Publish Event with Multi-Tier Pricing
  await test('Test 5: POST /api/events creates published event with multi-tier inventory (FR-004, FR-005)', async () => {
    const r = await fetch(`${BASE_URL}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgToken}` },
      body: JSON.stringify({
        title: 'Cebu Cloud & AI DevFest 2026',
        description: 'Hands-on cloud architecture and AI engineering summit in Cebu.',
        date: '2026-12-29T09:00:00+08:00',
        location: 'CIT-U Main Auditorium, Cebu City',
        category: 'Technology',
        ticket_tiers: [
          { name: 'Regular Pass', price: 200, quantity: 10 },
          { name: 'VIP Workshop Pass', price: 600, quantity: 3 }
        ]
      })
    });
    assert(r.status === 201, `Expected 201 Created, got ${r.status}`);
    const ev = await r.json();
    createdEventId = ev.event_id;
    assert(ev.capacity === 13, `Expected total capacity 13, got ${ev.capacity}`);
    assert(ev.ticket_types.length === 2, 'Expected 2 ticket tiers');
    regularTicketId = ev.ticket_types[0].ticket_id;
    vipTicketId = ev.ticket_types[1].ticket_id;
  });

  // 6. Edit Event Details
  await test('Test 6: PUT /api/events/:id updates event title & location (FR-004)', async () => {
    const r = await fetch(`${BASE_URL}/events/${createdEventId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgToken}` },
      body: JSON.stringify({
        title: 'Cebu Cloud & AI DevFest 2026 (Updated)',
        location: 'CIT-U Innovation Hall, Cebu City'
      })
    });
    assert(r.status === 200, `Expected 200 OK, got ${r.status}`);
    const data = await r.json();
    assert(data.event.title.includes('(Updated)'), 'Title did not update');
  });

  // 7. Real-Time Ticket Purchase, Capacity Deduction, Digital Pass & Email Receipt
  await test('Test 7: POST /api/tickets/purchase deducts capacity, generates code & sends receipt (FR-007, FR-008, FR-009, FR-012)', async () => {
    const r = await fetch(`${BASE_URL}/tickets/purchase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${attToken}` },
      body: JSON.stringify({
        event_id: createdEventId,
        ticket_id: vipTicketId,
        quantity: 2,
        payment_method: 'GCash'
      })
    });
    assert(r.status === 201, `Expected 201 Created, got ${r.status}`);
    const data = await r.json();
    assert(data.success === true, 'Expected success=true');
    assert(data.remaining_qty === 1, `Expected 1 VIP ticket left, got ${data.remaining_qty}`);
    assert(data.order.ticket_codes.length === 2, 'Expected 2 unique ticket codes');
    assert(data.order.payment_method === 'GCash', 'Expected GCash payment method');
    assert(data.email_receipt && data.email_receipt.status === 'delivered', 'Expected delivered SendGrid receipt');
    purchasedOrderId = data.order.order_id;
    purchasedCode = data.order.ticket_codes[0];
  });

  // 8. Overselling Prevention (Concurrency / Inventory Guard)
  await test('Test 8: POST /api/tickets/purchase prevents overselling with 409 Conflict (FR-008)', async () => {
    const r = await fetch(`${BASE_URL}/tickets/purchase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${attToken}` },
      body: JSON.stringify({
        event_id: createdEventId,
        ticket_id: vipTicketId,
        quantity: 2, // Only 1 remaining!
        payment_method: 'Maya'
      })
    });
    assert(r.status === 409, `Expected 409 Conflict for oversell, got ${r.status}`);
  });

  // 9. Invalid Quantity Validation
  await test('Test 9: POST /api/tickets/purchase rejects quantity > 10 with 400 (FR-007)', async () => {
    const r = await fetch(`${BASE_URL}/tickets/purchase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${attToken}` },
      body: JSON.stringify({ event_id: createdEventId, ticket_id: regularTicketId, quantity: 15 })
    });
    assert(r.status === 400, `Expected 400 Bad Request, got ${r.status}`);
  });

  // 10. Attendee Orders & Email Notifications History
  await test('Test 10: GET /api/orders/me & GET /api/notifications/me return live records (FR-009, FR-012)', async () => {
    const r1 = await fetch(`${BASE_URL}/orders/me`, { headers: { Authorization: `Bearer ${attToken}` } });
    assert(r1.status === 200, 'Expected 200 on /orders/me');
    const d1 = await r1.json();
    assert(d1.orders.some(o => o.order_id === purchasedOrderId), 'New order not found in /orders/me');

    const r2 = await fetch(`${BASE_URL}/notifications/me`, { headers: { Authorization: `Bearer ${attToken}` } });
    assert(r2.status === 200, 'Expected 200 on /notifications/me');
    const d2 = await r2.json();
    assert(d2.notifications.some(n => n.order_id === purchasedOrderId && n.type === 'ticket_receipt'), 'Ticket receipt not logged');
  });

  // 11. Organizer Dashboard Real-Time Analytics
  await test('Test 11: GET /api/dashboard/organizer reflects live revenue & tickets sold (FR-010)', async () => {
    const r = await fetch(`${BASE_URL}/dashboard/organizer`, { headers: { Authorization: `Bearer ${orgToken}` } });
    assert(r.status === 200, 'Expected 200 on /dashboard/organizer');
    const d = await r.json();
    assert(d.totalRevenue >= 1200, `Expected totalRevenue >= 1200, got ${d.totalRevenue}`);
    assert(d.totalTicketsSold >= 2, 'Expected totalTicketsSold >= 2');
  });

  // 12. Server-Side CSV Export of Registered Attendees
  await test('Test 12: GET /api/events/:id/attendees/export returns valid CSV with ticket code (FR-011)', async () => {
    const r = await fetch(`${BASE_URL}/events/${createdEventId}/attendees/export`, {
      headers: { Authorization: `Bearer ${orgToken}` }
    });
    assert(r.status === 200, `Expected 200 OK, got ${r.status}`);
    const csv = await r.text();
    assert(csv.includes('Order ID,Event Title,Attendee Name'), 'Missing CSV header');
    assert(csv.includes(purchasedCode), 'Purchased ticket code missing in CSV export');
  });

  // 13. Automated 24-Hour Event Reminders
  await test('Test 13: POST /api/events/:id/send-reminders dispatches 24h reminders (FR-013)', async () => {
    const r = await fetch(`${BASE_URL}/events/${createdEventId}/send-reminders`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${orgToken}` }
    });
    assert(r.status === 200, `Expected 200 OK, got ${r.status}`);
    const d = await r.json();
    assert(d.success === true && d.sent_count >= 1, 'Expected at least 1 reminder dispatched');
  });

  // 14. Gate Ticket Verification & Duplicate Entry Prevention
  await test('Test 14: POST /api/tickets/verify checks in valid pass and blocks duplicate scan (FR-009)', async () => {
    const r1 = await fetch(`${BASE_URL}/tickets/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgToken}` },
      body: JSON.stringify({ code: purchasedCode, mark_checked_in: true })
    });
    assert(r1.status === 200, `Expected 200 on first check-in, got ${r1.status}`);
    const d1 = await r1.json();
    assert(d1.valid === true && d1.checked_in === true, 'Check-in failed');

    // Duplicate scan must be blocked with 409 Conflict
    const r2 = await fetch(`${BASE_URL}/tickets/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgToken}` },
      body: JSON.stringify({ code: purchasedCode, mark_checked_in: true })
    });
    assert(r2.status === 409, `Expected 409 Conflict on duplicate check-in, got ${r2.status}`);
  });

  // 15. Cannot Cancel Already Checked-In Order
  await test('Test 15: POST /api/orders/:id/cancel blocks cancelling checked-in order (400)', async () => {
    const r = await fetch(`${BASE_URL}/orders/${purchasedOrderId}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${attToken}` }
    });
    assert(r.status === 400, `Expected 400 when cancelling checked-in order, got ${r.status}`);
  });

  // 16. Cancel Unchecked Order & Atomically Restore Capacity
  await test('Test 16: POST /api/orders/:id/cancel cancels unchecked order and restores capacity (FR-008)', async () => {
    // Purchase 2 regular tickets (10 -> 8)
    const buy = await fetch(`${BASE_URL}/tickets/purchase`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${attToken}` },
      body: JSON.stringify({ event_id: createdEventId, ticket_id: regularTicketId, quantity: 2, payment_method: 'Maya' })
    });
    const buyData = await buy.json();
    cancelOrderId = buyData.order.order_id;
    assert(buyData.remaining_qty === 8, `Expected 8 remaining after buy, got ${buyData.remaining_qty}`);

    // Cancel order (8 -> 10)
    const cancel = await fetch(`${BASE_URL}/orders/${cancelOrderId}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${attToken}` }
    });
    assert(cancel.status === 200, `Expected 200 on cancel, got ${cancel.status}`);

    // Verify capacity restored to 10
    const evRes = await fetch(`${BASE_URL}/events/${createdEventId}`);
    const ev = await evRes.json();
    const regTier = ev.ticket_types.find(t => t.ticket_id === regularTicketId);
    assert(regTier.available_qty === 10, `Expected restored qty 10, got ${regTier.available_qty}`);
  });

  // 17. Safe Event Cancellation (event with active orders) vs Permanent Delete (event with 0 orders)
  await test('Test 17: DELETE /api/events/:id safely cancels event with orders & deletes empty event (FR-004)', async () => {
    const r1 = await fetch(`${BASE_URL}/events/${createdEventId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${orgToken}` }
    });
    assert(r1.status === 200, `Expected 200 on safe cancel, got ${r1.status}`);
    const d1 = await r1.json();
    assert(d1.action === 'cancelled', `Expected action=cancelled, got ${d1.action}`);

    // Create a clean event with 0 orders and permanently delete it
    const rCreate = await fetch(`${BASE_URL}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${orgToken}` },
      body: JSON.stringify({
        title: 'Temporary Draft Event',
        location: 'Cebu IT Park',
        date: '2026-12-31T10:00:00Z',
        ticket_tiers: [{ name: 'Free Pass', price: 0, quantity: 20 }]
      })
    });
    const tempEv = await rCreate.json();
    tempEventId = tempEv.event_id;

    const rDel = await fetch(`${BASE_URL}/events/${tempEventId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${orgToken}` }
    });
    assert(rDel.status === 200, `Expected 200 on permanent delete, got ${rDel.status}`);
    const dDel = await rDel.json();
    assert(dDel.action === 'deleted', `Expected action=deleted, got ${dDel.action}`);
  });

  console.log('\n--------------------------------------------------------------');
  console.log(`  Results: ${passed} Passed, ${failed} Failed (Total: ${passed + failed})`);
  console.log('--------------------------------------------------------------\n');

  process.exit(failed > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
