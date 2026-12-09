import React, { useState, useMemo } from 'react';
import {
  DollarSign, Ticket, Users, TrendingUp, Download, Calendar, Search, Plus,
  CheckCircle2, BarChart3, Edit3, Trash2, Bell, QrCode, ShieldCheck, AlertTriangle
} from 'lucide-react';

export default function OrganizerDashboard({
  user,
  token,
  apiBaseUrl = 'http://localhost:8080/api',
  events,
  orders,
  onOpenCreateEvent,
  onEditEvent,
  onDeleteEvent,
  onSendReminders,
  onRefreshData,
  onOpenProfile
}) {
  // Enforce Role-Based Access Control in Frontend
  if (user && user.role !== 'organizer') {
    return (
      <div className="p-12 text-center rounded-3xl border border-rose-500/30 bg-rose-950/20 max-w-xl mx-auto my-12">
        <h3 className="text-xl font-bold text-rose-300 mb-2">Access Restricted (RBAC Guard)</h3>
        <p className="text-xs text-slate-400 mb-4">
          This dashboard requires <strong>Organizer</strong> privileges. You are currently authenticated as an <strong>Attendee</strong>.
        </p>
        <span className="text-[11px] text-slate-500">
          Only event organizers can view sales dashboards, verify gate tickets, and export attendee rosters.
        </span>
      </div>
    );
  }

  const [selectedEventId, setSelectedEventId] = useState(null);
  const [attendeeSearch, setAttendeeSearch] = useState('');
  const [tierFilter, setTierFilter] = useState('All');

  // Gate Ticket Verification / Check-In State (Increment 3 Enhancement)
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyResult, setVerifyResult] = useState(null);
  const [isVerifying, setIsVerifying] = useState(false);

  // Confirm Delete Modal & Duplicate-Submission Guards (Hardening)
  const [pendingDeleteEvent, setPendingDeleteEvent] = useState(null);
  const [isDeletingEvent, setIsDeletingEvent] = useState(false);
  const [remindingEventId, setRemindingEventId] = useState(null);

  const confirmDeleteEvent = async () => {
    if (!pendingDeleteEvent || isDeletingEvent || !onDeleteEvent) return;
    setIsDeletingEvent(true);
    try {
      await onDeleteEvent(pendingDeleteEvent.event_id);
      setPendingDeleteEvent(null);
    } finally {
      setIsDeletingEvent(false);
    }
  };

  const handleTriggerReminders = async (eventId) => {
    if (remindingEventId || !onSendReminders) return;
    setRemindingEventId(eventId);
    try {
      await onSendReminders(eventId);
    } finally {
      setRemindingEventId(null);
    }
  };

  // Compute Overall KPI Metrics (excluding cancelled orders)
  const activeOrders = useMemo(() => orders.filter(o => o.status !== 'cancelled'), [orders]);
  const totalRevenue = activeOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
  const totalTicketsSold = activeOrders.reduce((sum, o) => sum + Number(o.quantity || 0), 0);
  const totalCheckedIn = activeOrders.reduce(
    (sum, o) => sum + Object.keys(o.checked_in_codes || {}).length,
    0
  );
  const totalRemaining = events.reduce(
    (sum, e) => sum + (e.ticket_types || []).reduce((s, t) => s + Number(t.available_qty || 0), 0),
    0
  );
  const totalCapacity = totalRemaining + totalTicketsSold;
  const overallOccupancy = totalCapacity > 0 ? Math.round((totalTicketsSold / totalCapacity) * 100) : 0;

  // Selected event & orders
  const currentEvent = events.find(e => e.event_id === selectedEventId);
  const eventOrders = selectedEventId ? orders.filter(o => o.event_id === selectedEventId) : orders;

  // Filter attendees
  const filteredAttendees = useMemo(() => {
    return eventOrders.flatMap(o =>
      (o.ticket_codes || ['ES-2026-N/A']).map(code => ({
        order_id: o.order_id,
        user_name: o.user_name || 'Juan Dela Cruz',
        user_email: o.user_email || 'attendee@citu.edu.ph',
        event_title: o.event_title || (currentEvent ? currentEvent.title : 'Event'),
        ticket_name: o.ticket_name || 'General Admission',
        unique_code: code,
        payment_method: o.payment_method || 'GCash',
        status: o.status || 'completed',
        checked_in_at: (o.checked_in_codes || {})[code] || null,
        date: o.date,
        total_amount: o.total_amount
      }))
    ).filter(item => {
      const q = attendeeSearch.toLowerCase();
      const matchQuery =
        item.user_name.toLowerCase().includes(q) ||
        item.user_email.toLowerCase().includes(q) ||
        item.unique_code.toLowerCase().includes(q);
      const matchTier = tierFilter === 'All' || item.ticket_name.toLowerCase().includes(tierFilter.toLowerCase());
      return matchQuery && matchTier;
    });
  }, [eventOrders, attendeeSearch, tierFilter, currentEvent]);

  // Gate Ticket Check-In Verification Handler
  const handleVerifyTicket = async (e) => {
    e.preventDefault();
    if (!verifyCode.trim()) return;
    setIsVerifying(true);
    setVerifyResult(null);

    try {
      const res = await fetch(`${apiBaseUrl}/tickets/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ code: verifyCode.trim(), mark_checked_in: true })
      });
      const data = await res.json();
      setVerifyResult({ status: res.status, ...data });
      if (res.ok && onRefreshData) {
        onRefreshData();
      }
    } catch (err) {
      setVerifyResult({ status: 500, valid: false, error: 'Unable to reach verification server.' });
    } finally {
      setIsVerifying(false);
    }
  };

  // Export Attendees as CSV (FR-011) — Uses backend CSV endpoint when single event selected, else builds live CSV
  const handleExportCSV = async (eventId) => {
    if (eventId && token) {
      try {
        const res = await fetch(`${apiBaseUrl}/events/${eventId}/attendees/export`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const csvText = await res.text();
          const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.setAttribute('href', url);
          link.setAttribute('download', `eventsync_attendees_event_${eventId}.csv`);
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          return;
        }
      } catch (e) {
        // fall through to client CSV
      }
    }

    const targetOrders = eventId ? activeOrders.filter(o => o.event_id === eventId) : activeOrders;
    const targetEvent = events.find(e => e.event_id === eventId);

    let csvContent = 'Order ID,Event Title,Attendee Name,Attendee Email,Ticket Tier,Unique Verification Code,Check-In Status,Payment Method,Total Paid (PHP),Purchase Date\n';

    targetOrders.forEach(o => {
      (o.ticket_codes || ['N/A']).forEach(code => {
        const checkedIn = Boolean((o.checked_in_codes || {})[code]) ? 'Checked In' : 'Confirmed';
        csvContent += `${o.order_id},"${o.event_title || (targetEvent ? targetEvent.title : 'Event')}","${o.user_name || 'Attendee'}","${o.user_email || 'N/A'}","${o.ticket_name || 'General'}",${code},${checkedIn},"${o.payment_method || 'GCash'}",${Number(o.total_amount || 0).toFixed(2)},"${new Date(o.date).toLocaleDateString()}"\n`;
      });
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `eventsync_attendees_${eventId ? `event_${eventId}` : 'all_events'}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-8 pb-16">

      {/* Organizer Header Profile */}
      <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-slate-800 bg-gradient-to-r from-slate-900 via-indigo-950/30 to-slate-900 relative overflow-hidden shadow-2xl">
        <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-pink-500 to-indigo-600 p-0.5 shadow-xl shadow-pink-500/20">
              <div className="w-full h-full bg-slate-900 rounded-[14px] flex items-center justify-center text-2xl font-black text-white">
                {user ? user.name.charAt(0) : 'M'}
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  {user ? user.name : 'Mark Evon (Organizer)'}
                </h1>
                <span className="text-[10px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 px-2.5 py-0.5 rounded-full border border-indigo-500/30">
                  Organizer Verified
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {user ? user.email : 'mark.organizer@eventsync.ph'} • Real-Time Sales, Event CRUD & Gate Check-In Control Center
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {onOpenProfile && (
              <button
                onClick={onOpenProfile}
                className="btn-secondary text-xs py-2.5 px-4"
                title="Edit profile information and password"
              >
                <span>Edit Profile & Security</span>
              </button>
            )}

            <button
              onClick={() => handleExportCSV(selectedEventId)}
              className="btn-secondary text-xs py-2.5 px-4"
              title="Download attendee roster as CSV"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>Export CSV (FR-011)</span>
            </button>

            <button
              onClick={onOpenCreateEvent}
              className="btn-primary text-xs py-2.5 px-5 shadow-lg shadow-indigo-500/20"
            >
              <Plus className="w-4 h-4" />
              <span>Create Event</span>
            </button>
          </div>
        </div>
      </div>

      {/* KPI Stats Cards (FR-010) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

        {/* Total Revenue */}
        <div className="glass-panel p-5 rounded-2xl border border-slate-800/80">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total Revenue</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center border border-emerald-500/20">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white">
            ₱{totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1 mt-1">
            <TrendingUp className="w-3.5 h-3.5" /> Live DB transactions
          </span>
        </div>

        {/* Tickets Sold */}
        <div className="glass-panel p-5 rounded-2xl border border-slate-800/80">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Tickets Sold</span>
            <div className="w-9 h-9 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center border border-indigo-500/20">
              <Ticket className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white">{totalTicketsSold}</div>
          <span className="text-[11px] text-slate-400 font-medium mt-1 block">
            {totalCheckedIn} checked in at gate
          </span>
        </div>

        {/* Active Events */}
        <div className="glass-panel p-5 rounded-2xl border border-slate-800/80">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Managed Events</span>
            <div className="w-9 h-9 rounded-xl bg-purple-500/10 text-purple-400 flex items-center justify-center border border-purple-500/20">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white">{events.length}</div>
          <span className="text-[11px] text-slate-400 font-medium mt-1 block">
            {events.filter(e => e.status === 'published').length} live on discovery feed
          </span>
        </div>

        {/* Overall Occupancy */}
        <div className="glass-panel p-5 rounded-2xl border border-slate-800/80">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Overall Occupancy</span>
            <div className="w-9 h-9 rounded-xl bg-pink-500/10 text-pink-400 flex items-center justify-center border border-pink-500/20">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl sm:text-3xl font-black text-white">{overallOccupancy}%</div>
          <span className="text-[11px] text-slate-400 font-medium mt-1 block">
            {totalRemaining} seats remaining
          </span>
        </div>

      </div>

      {/* On-Site Gate Ticket Verification & Check-In Panel */}
      <div className="glass-panel rounded-3xl p-6 border border-indigo-500/30 bg-gradient-to-r from-indigo-950/30 via-slate-900 to-slate-900 shadow-xl">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <QrCode className="w-5 h-5 text-indigo-400" />
              Gate Pass Verification & Attendee Check-In
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Enter or scan a unique ticket code (e.g., <code className="text-indigo-300">ES-2026-CEB-89X2</code>) to validate admission and block duplicate entry.
            </p>
          </div>

          <form onSubmit={handleVerifyTicket} className="flex w-full lg:w-auto items-center gap-2">
            <input
              type="text"
              placeholder="Enter Ticket Code (ES-2026-...)"
              value={verifyCode}
              onChange={e => setVerifyCode(e.target.value)}
              className="flex-1 lg:w-64 bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs font-mono text-white uppercase focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={isVerifying || !verifyCode.trim()}
              className="btn-primary text-xs py-2 px-4 disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{isVerifying ? 'Checking...' : 'Verify & Check-In'}</span>
            </button>
          </form>
        </div>

        {verifyResult && (
          <div className={`mt-4 p-3.5 rounded-2xl border text-xs flex items-start gap-3 ${
            verifyResult.valid
              ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
              : verifyResult.already_checked_in
              ? 'bg-amber-950/50 border-amber-500/40 text-amber-200'
              : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
          }`}>
            {verifyResult.valid ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            )}
            <div>
              <div className="font-bold">{verifyResult.message || verifyResult.error}</div>
              {verifyResult.ticket && (
                <div className="text-[11px] opacity-90 mt-1">
                  Attendee: <strong>{verifyResult.ticket.attendee_name}</strong> ({verifyResult.ticket.attendee_email}) • Tier: <strong>{verifyResult.ticket.ticket_name}</strong>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Visual Sales, Event CRUD & Reminder Table */}
      <div className="glass-panel rounded-3xl border border-slate-800 overflow-hidden shadow-xl">
        <div className="p-6 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-indigo-400" />
              Event Management, Sales & Capacity Breakdown (FR-004, FR-010, FR-013)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Click an event row to filter the attendee roster below, or edit, cancel, export CSV, and send 24h reminders.
            </p>
          </div>
          {selectedEventId && (
            <button
              onClick={() => setSelectedEventId(null)}
              className="text-xs text-indigo-400 hover:text-indigo-300 font-bold"
            >
              Show All Events
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] font-bold border-b border-slate-800">
              <tr>
                <th className="p-4">Event Details</th>
                <th className="p-4">Date & Venue</th>
                <th className="p-4 text-center">Inventory</th>
                <th className="p-4 text-right">Revenue (PHP)</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {events.map(ev => {
                const isSelected = ev.event_id === selectedEventId;
                const evOrders = activeOrders.filter(o => o.event_id === ev.event_id);
                const evRevenue = evOrders.reduce((sum, o) => sum + Number(o.total_amount || 0), 0);
                const evSold = evOrders.reduce((sum, o) => sum + Number(o.quantity || 0), 0);
                const remaining = (ev.ticket_types || []).reduce((s, t) => s + (t.available_qty || 0), 0);

                return (
                  <tr
                    key={ev.event_id}
                    onClick={() => setSelectedEventId(isSelected ? null : ev.event_id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-indigo-950/40 text-white' : 'hover:bg-slate-800/40 text-slate-300'
                    }`}
                  >
                    <td className="p-4">
                      <div className="font-bold text-white text-sm flex items-center gap-2">
                        <span>{ev.title}</span>
                        {ev.status !== 'published' && (
                          <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                            {ev.status}
                          </span>
                        )}
                      </div>
                      <span className="badge-tag mt-1">{ev.category || 'General'}</span>
                    </td>
                    <td className="p-4">
                      <div>{new Date(ev.date).toLocaleDateString()}</div>
                      <div className="text-slate-500 text-[11px]">{ev.location}</div>
                    </td>
                    <td className="p-4 text-center">
                      <span className="font-bold text-indigo-400">{remaining} left</span>
                      <span className="text-slate-500 block text-[10px]">({evSold} sold)</span>
                    </td>
                    <td className="p-4 text-right font-black text-white text-sm">
                      ₱{evRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="p-4 text-right">
                      <div className="inline-flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
                        {onEditEvent && (
                          <button
                            onClick={() => onEditEvent(ev)}
                            title="Edit Event & Tiers"
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600/40 text-slate-300 hover:text-white border border-slate-700 transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onSendReminders && (
                          <button
                            onClick={() => handleTriggerReminders(ev.event_id)}
                            disabled={remindingEventId === ev.event_id}
                            title="Send 24-Hour Event Reminders (FR-013)"
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-amber-600/30 text-amber-300 border border-slate-700 transition-colors disabled:opacity-50"
                          >
                            <Bell className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          onClick={() => handleExportCSV(ev.event_id)}
                          title="Export Event Attendees CSV (FR-011)"
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-emerald-600/30 text-emerald-400 border border-slate-700 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        {onDeleteEvent && (
                          <button
                            onClick={() => setPendingDeleteEvent(ev)}
                            disabled={isDeletingEvent}
                            title="Delete / Cancel Event"
                            className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-600/40 text-rose-400 border border-slate-700 transition-colors disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Attendee Roster with Real-time Search & Filter (FR-011) */}
      <div className="glass-panel rounded-3xl border border-slate-800 overflow-hidden shadow-xl">
        <div className="p-6 border-b border-slate-800 space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Users className="w-5 h-5 text-indigo-400" />
                Verified Registered Attendees (FR-011)
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {currentEvent ? `Showing attendees for: ${currentEvent.title}` : 'Showing all registered attendees across your events'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search name, email, or code..."
                  value={attendeeSearch}
                  onChange={e => setAttendeeSearch(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <select
                value={tierFilter}
                onChange={e => setTierFilter(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
              >
                <option value="All">All Tiers</option>
                <option value="Early Bird">Early Bird</option>
                <option value="General">General</option>
                <option value="VIP">VIP</option>
                <option value="Student">Student</option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] font-bold border-b border-slate-800">
              <tr>
                <th className="p-4">Attendee</th>
                <th className="p-4">Event & Tier</th>
                <th className="p-4">Ticket Code</th>
                <th className="p-4">Payment</th>
                <th className="p-4 text-center">Gate Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {filteredAttendees.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-500">
                    No registered attendees match your filter criteria.
                  </td>
                </tr>
              ) : (
                filteredAttendees.map((item, idx) => (
                  <tr key={`${item.order_id}-${item.unique_code}-${idx}`} className="hover:bg-slate-800/40 text-slate-300">
                    <td className="p-4">
                      <div className="font-bold text-white">{item.user_name}</div>
                      <div className="text-[11px] text-slate-500">{item.user_email}</div>
                    </td>
                    <td className="p-4">
                      <div className="font-semibold text-slate-200">{item.event_title}</div>
                      <span className="text-[11px] text-indigo-400">{item.ticket_name}</span>
                    </td>
                    <td className="p-4 font-mono text-indigo-300 font-bold">
                      {item.unique_code}
                    </td>
                    <td className="p-4">
                      <div className="font-semibold text-white">₱{Number(item.total_amount || 0).toFixed(2)}</div>
                      <div className="text-[10px] text-slate-500">{item.payment_method}</div>
                    </td>
                    <td className="p-4 text-center">
                      {item.status === 'cancelled' ? (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30">
                          Cancelled
                        </span>
                      ) : item.checked_in_at ? (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                          Checked In
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                          Confirmed
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirm Delete / Safe-Cancel Modal */}
      {pendingDeleteEvent && (
        <div className="modal-overlay">
          <div className="modal-content bg-slate-900 border border-rose-500/40 rounded-3xl w-full max-w-md p-6 shadow-2xl">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-500/30 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-rose-400" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Confirm Delete / Cancel</h3>
                <p className="text-xs text-slate-400">This action cannot be undone.</p>
              </div>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed mb-5">
              Are you sure you want to remove <strong className="text-white">{pendingDeleteEvent.title}</strong>?
              If attendees already hold active tickets, the event will be safely marked as <strong>cancelled</strong> to preserve their digital passes.
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingDeleteEvent(null)}
                disabled={isDeletingEvent}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 disabled:opacity-50"
              >
                Keep Event
              </button>
              <button
                type="button"
                onClick={confirmDeleteEvent}
                disabled={isDeletingEvent}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50"
              >
                {isDeletingEvent ? 'Processing...' : 'Confirm Delete / Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
