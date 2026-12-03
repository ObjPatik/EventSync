import React, { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar';
import EventDiscovery from './components/EventDiscovery';
import EventDetailModal from './components/EventDetailModal';
import DigitalTicketModal from './components/DigitalTicketModal';
import OrganizerDashboard from './components/OrganizerDashboard';
import AttendeeDashboard from './components/AttendeeDashboard';
import CreateEventModal from './components/CreateEventModal';
import SupabaseSettingsModal from './components/SupabaseSettingsModal';
import MyTicketsView from './components/MyTicketsView';
import AuthModal from './components/AuthModal';
import ProfileModal from './components/ProfileModal';

import { INITIAL_EVENTS, INITIAL_ORDERS } from './lib/mockData';
import { getSupabaseConfig, getSupabaseClient } from './lib/supabaseClient';

const API_BASE_URL = import.meta.env.VITE_BACKEND_API_URL || 'http://localhost:8080/api';

export default function App() {
  // Authentication & Session State (Increment 1)
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('eventsync_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('eventsync_jwt_token') || null);

  // Active Tab: 'events', 'attendee-dashboard', 'organizer-dashboard', 'my-tickets'
  const [activeTab, setActiveTab] = useState(() => {
    const saved = localStorage.getItem('eventsync_user');
    if (saved) {
      const u = JSON.parse(saved);
      return u.role === 'organizer' ? 'organizer-dashboard' : 'attendee-dashboard';
    }
    return 'events';
  });

  // Live Backend-Synced Data State (Increment 3)
  const [events, setEvents] = useState(INITIAL_EVENTS);
  const [orders, setOrders] = useState(INITIAL_ORDERS);

  // Modals
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [editingEvent, setEditingEvent] = useState(null);
  const [activeTicketOrder, setActiveTicketOrder] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showSupabaseModal, setShowSupabaseModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);

  // Status & Notification
  const [isProcessingPurchase, setIsProcessingPurchase] = useState(false);
  const [purchaseError, setPurchaseError] = useState('');
  const [isSupabaseConnected, setIsSupabaseConnected] = useState(false);
  const [notification, setNotification] = useState(null);

  const showToast = (message, type = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4500);
  };

  // Fetch live events from Backend API (FR-006)
  const refreshEvents = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/events`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setEvents(data);
        }
      }
    } catch (err) {
      console.warn('Could not sync events from backend:', err.message);
    }
  }, []);

  // Fetch live orders from Backend API based on user role (FR-007, FR-010, FR-011)
  const refreshOrders = useCallback(async (activeUser, activeToken) => {
    const u = activeUser || user;
    const t = activeToken || token;
    if (!u || !t) {
      setOrders([]);
      return;
    }

    try {
      const endpoint = u.role === 'organizer' ? '/orders/organizer' : '/orders/me';
      const res = await fetch(`${API_BASE_URL}${endpoint}`, {
        headers: { Authorization: `Bearer ${t}` }
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.orders)) {
          setOrders(data.orders);
        }
      }
    } catch (err) {
      console.warn('Could not sync orders from backend:', err.message);
    }
  }, [user, token]);

  // Load events on startup
  useEffect(() => {
    refreshEvents();
  }, [refreshEvents]);

  // Validate session token & sync orders on startup or auth change
  useEffect(() => {
    if (token) {
      fetch(`${API_BASE_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then(res => {
          if (!res.ok) throw new Error('Session expired');
          return res.json();
        })
        .then(data => {
          if (data.user) {
            setUser(data.user);
            localStorage.setItem('eventsync_user', JSON.stringify(data.user));
            refreshOrders(data.user, token);
          }
        })
        .catch(() => {
          // Keep existing state if backend briefly offline
        });
    } else {
      setOrders([]);
    }
  }, [token, refreshOrders]);

  // Check Supabase connection (optional cloud sync)
  useEffect(() => {
    const checkSupabase = async () => {
      const { isConfigured } = getSupabaseConfig();
      if (!isConfigured) return;
      const client = getSupabaseClient();
      if (!client) return;

      try {
        const { data: dbEvents, error } = await client
          .from('events')
          .select('*, ticket_types(*)')
          .eq('status', 'published')
          .order('date', { ascending: true });

        if (!error && dbEvents) {
          setEvents(dbEvents);
          setIsSupabaseConnected(true);
        }
      } catch (err) {
        setIsSupabaseConnected(false);
      }
    };
    checkSupabase();
  }, []);

  // Auth Success Handler (Increment 1)
  const handleAuthSuccess = (authenticatedUser, jwtToken) => {
    setUser(authenticatedUser);
    setToken(jwtToken);
    refreshEvents();
    refreshOrders(authenticatedUser, jwtToken);

    if (authenticatedUser.role === 'organizer') {
      setActiveTab('organizer-dashboard');
      showToast(`Welcome back, ${authenticatedUser.name}! Redirected to Organizer Dashboard.`);
    } else {
      setActiveTab('attendee-dashboard');
      showToast(`Welcome, ${authenticatedUser.name}! Redirected to Attendee Dashboard.`);
    }
  };

  // Profile Update Handler (Increment 2)
  const handleProfileUpdated = (updatedUser) => {
    setUser(updatedUser);
    localStorage.setItem('eventsync_user', JSON.stringify(updatedUser));
    showToast(`Profile updated successfully for ${updatedUser.name}!`);
  };

  // Logout Handler (Increment 1)
  const handleLogout = async () => {
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, { method: 'POST' });
    } catch (e) {
      // ignore offline
    }

    localStorage.removeItem('eventsync_jwt_token');
    localStorage.removeItem('eventsync_user');
    setUser(null);
    setToken(null);
    setOrders([]);
    setActiveTab('events');
    showToast('Session terminated. You have been successfully logged out.');
  };

  // Event Creation & Update Handler (Increment 3: FR-004 & FR-005)
  const handleSaveEvent = async (eventData, eventId = null) => {
    if (!user || user.role !== 'organizer') {
      showToast('Unauthorized: Only organizers can create or edit events.', 'error');
      return { ok: false, error: 'Unauthorized: Only organizers can manage events.' };
    }

    try {
      const url = eventId ? `${API_BASE_URL}/events/${eventId}` : `${API_BASE_URL}/events`;
      const method = eventId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(eventData)
      });

      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.error || 'Failed to save event.' };
      }

      await refreshEvents();
      await refreshOrders(user, token);
      showToast(eventId ? 'Event updated successfully!' : 'Event published successfully to live feed!');
      setShowCreateModal(false);
      setEditingEvent(null);
      if (!eventId) setActiveTab('events');
      return { ok: true };
    } catch (e) {
      return { ok: false, error: 'Unable to reach backend server. Ensure backend is running on port 8080.' };
    }
  };

  // Event Delete / Safe Cancel Handler (Increment 3: FR-004)
  const handleDeleteEvent = async (eventId) => {
    if (!user || user.role !== 'organizer') return;
    try {
      const res = await fetch(`${API_BASE_URL}/events/${eventId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Failed to delete/cancel event.', 'error');
        return;
      }
      await refreshEvents();
      await refreshOrders(user, token);
      showToast(data.message || 'Event updated.');
    } catch (e) {
      showToast('Network error while deleting event.', 'error');
    }
  };

  // Ticket Purchase Handler (Increment 3: FR-007, FR-008, FR-009, FR-012)
  const handlePurchase = async ({ event_id, ticket_id, quantity, payment_method }) => {
    if (!user || !token) {
      setShowAuthModal(true);
      showToast('Please sign in or register an account before booking tickets.', 'error');
      return;
    }

    setIsProcessingPurchase(true);
    setPurchaseError('');

    try {
      const res = await fetch(`${API_BASE_URL}/tickets/purchase`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ event_id, ticket_id, quantity, payment_method })
      });

      const result = await res.json();
      if (!res.ok) {
        const errMsg = result.error || 'Ticket purchase could not be completed.';
        setPurchaseError(errMsg);
        showToast(errMsg, 'error');
        await refreshEvents();
        return;
      }

      const newOrder = result.order;
      await refreshEvents();
      await refreshOrders(user, token);

      setSelectedEvent(null);
      setActiveTicketOrder(newOrder);
      showToast('Purchase confirmed! Digital ticket & SendGrid receipt issued.');
    } catch (e) {
      const errMsg = 'Unable to connect to EventSync ticketing server. Please try again.';
      setPurchaseError(errMsg);
      showToast(errMsg, 'error');
    } finally {
      setIsProcessingPurchase(false);
    }
  };

  // Order Cancellation Handler (Atomically Restores Ticket Capacity)
  const handleCancelOrder = async (orderId) => {
    if (!user || !token) return;
    try {
      const res = await fetch(`${API_BASE_URL}/orders/${orderId}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not cancel order.', 'error');
        return;
      }
      await refreshEvents();
      await refreshOrders(user, token);
      setActiveTicketOrder(data.order);
      showToast('Order cancelled and ticket inventory restored!');
    } catch (e) {
      showToast('Network error while cancelling order.', 'error');
    }
  };

  // Send 24-Hour Event Reminders (FR-013)
  const handleSendReminders = async (eventId) => {
    if (!user || user.role !== 'organizer') return;
    try {
      const res = await fetch(`${API_BASE_URL}/events/${eventId}/send-reminders`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Could not dispatch reminders.', 'error');
        return;
      }
      showToast(data.message);
    } catch (e) {
      showToast('Network error sending reminders.', 'error');
    }
  };

  // Published events for public discovery feed (FR-006)
  const publishedEvents = events.filter(e => e.status === 'published');

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">

      {/* Toast Notification */}
      {notification && (
        <div className="fixed bottom-6 right-6 z-50 animate-bounce">
          <div className={`px-4 py-3 rounded-2xl shadow-2xl border text-xs sm:text-sm font-semibold flex items-center gap-2 ${
            notification.type === 'error'
              ? 'bg-rose-950/90 border-rose-500/50 text-rose-200'
              : 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200'
          }`}>
            <span>{notification.message}</span>
          </div>
        </div>
      )}

      {/* Navigation Header */}
      <Navbar
        user={user}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenAuthModal={() => setShowAuthModal(true)}
        onLogout={handleLogout}
        onOpenCreateEvent={() => {
          setEditingEvent(null);
          setShowCreateModal(true);
        }}
        onOpenSupabaseModal={() => setShowSupabaseModal(true)}
        isSupabaseConnected={isSupabaseConnected}
        onOpenProfileModal={() => setShowProfileModal(true)}
      />

      {/* Main Content Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-8">

        {/* Explore Events Tab (FR-006) */}
        {activeTab === 'events' && (
          <EventDiscovery
            events={publishedEvents}
            onSelectEvent={ev => {
              setPurchaseError('');
              setSelectedEvent(ev);
            }}
            onOpenCreateEvent={() => {
              setEditingEvent(null);
              setShowCreateModal(true);
            }}
            currentRole={user ? user.role : 'attendee'}
          />
        )}

        {/* Role-Based User Dashboard - Attendee */}
        {activeTab === 'attendee-dashboard' && (
          <AttendeeDashboard
            user={user}
            orders={orders}
            onSelectOrder={ord => setActiveTicketOrder(ord)}
            onBrowseEvents={() => setActiveTab('events')}
            onOpenProfile={() => setShowProfileModal(true)}
          />
        )}

        {/* My Passes View */}
        {activeTab === 'my-tickets' && (
          <MyTicketsView
            orders={orders.filter(o => !user || o.user_id === user.user_id || o.user_email === user.email)}
            onSelectOrder={ord => setActiveTicketOrder(ord)}
          />
        )}

        {/* Role-Based User Dashboard - Organizer (FR-010, FR-011, FR-013) */}
        {activeTab === 'organizer-dashboard' && (
          <OrganizerDashboard
            user={user}
            token={token}
            apiBaseUrl={API_BASE_URL}
            events={events}
            orders={orders}
            onOpenCreateEvent={() => {
              setEditingEvent(null);
              setShowCreateModal(true);
            }}
            onEditEvent={(ev) => {
              setEditingEvent(ev);
              setShowCreateModal(true);
            }}
            onDeleteEvent={handleDeleteEvent}
            onSendReminders={handleSendReminders}
            onRefreshData={() => {
              refreshEvents();
              refreshOrders(user, token);
            }}
            onOpenProfile={() => setShowProfileModal(true)}
          />
        )}

      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950/80 py-8 text-center text-xs text-slate-500 mt-12">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <strong>EventSync</strong> — Localized Event Management & Ticketing Platform
          </div>
          <div>
            Cebu Institute of Technology - University • IT342 Increment 3 (Core System Features)
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span>Event CRUD • Real-Time Ticketing • Gate Check-In • SendGrid Receipts</span>
          </div>
        </div>
      </footer>

      {/* Modals */}
      {showProfileModal && (
        <ProfileModal
          isOpen={showProfileModal}
          onClose={() => setShowProfileModal(false)}
          currentUser={user}
          token={token}
          onProfileUpdated={handleProfileUpdated}
          apiBaseUrl={API_BASE_URL}
        />
      )}

      {showAuthModal && (
        <AuthModal
          isOpen={showAuthModal}
          onClose={() => setShowAuthModal(false)}
          onAuthSuccess={handleAuthSuccess}
          apiBaseUrl={API_BASE_URL}
        />
      )}

      {selectedEvent && (
        <EventDetailModal
          event={selectedEvent}
          onClose={() => {
            setSelectedEvent(null);
            setPurchaseError('');
          }}
          onPurchase={handlePurchase}
          isProcessing={isProcessingPurchase}
          serverError={purchaseError}
        />
      )}

      {activeTicketOrder && (
        <DigitalTicketModal
          order={activeTicketOrder}
          onClose={() => setActiveTicketOrder(null)}
          onCancelOrder={user && activeTicketOrder.user_id === user.user_id ? handleCancelOrder : null}
        />
      )}

      {showCreateModal && (
        <CreateEventModal
          initialEvent={editingEvent}
          onClose={() => {
            setShowCreateModal(false);
            setEditingEvent(null);
          }}
          onSaveEvent={handleSaveEvent}
        />
      )}

      {showSupabaseModal && (
        <SupabaseSettingsModal
          onClose={() => setShowSupabaseModal(false)}
          onConnected={() => {
            setIsSupabaseConnected(true);
            showToast('Connected to Supabase PostgreSQL!');
          }}
        />
      )}

    </div>
  );
}
