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
import NotFoundPage from './components/NotFoundPage';

import { INITIAL_EVENTS, INITIAL_ORDERS } from './lib/mockData';

const API_BASE_URL = import.meta.env.VITE_BACKEND_API_URL || 'http://localhost:8080/api';

const ROUTE_TO_TAB = {
  '/': 'events',
  '/events': 'events',
  '/attendee-dashboard': 'attendee-dashboard',
  '/organizer-dashboard': 'organizer-dashboard',
  '/my-tickets': 'my-tickets'
};

const TAB_TO_ROUTE = {
  events: '/',
  'attendee-dashboard': '/attendee-dashboard',
  'organizer-dashboard': '/organizer-dashboard',
  'my-tickets': '/my-tickets'
};

export default function App() {
  const [currentPath, setCurrentPath] = useState(() => window.location.pathname || '/');
  const isUnknownRoute = !Object.prototype.hasOwnProperty.call(ROUTE_TO_TAB, currentPath);

  // Authentication & Session State
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('eventsync_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('eventsync_jwt_token') || null);

  // Active Tab
  const [activeTab, setActiveTabState] = useState(() => {
    if (ROUTE_TO_TAB[window.location.pathname]) {
      return ROUTE_TO_TAB[window.location.pathname];
    }
    try {
      const saved = localStorage.getItem('eventsync_user');
      if (saved) {
        const u = JSON.parse(saved);
        return u.role === 'organizer' ? 'organizer-dashboard' : 'attendee-dashboard';
      }
    } catch {
      // ignore malformed storage
    }
    return 'events';
  });

  const setActiveTab = useCallback((tab) => {
    setActiveTabState(tab);
    const nextPath = TAB_TO_ROUTE[tab] || '/';
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setCurrentPath(nextPath);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const path = window.location.pathname || '/';
      setCurrentPath(path);
      if (ROUTE_TO_TAB[path]) {
        setActiveTabState(ROUTE_TO_TAB[path]);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Live Backend-Synced Data State
  const [events, setEvents] = useState(INITIAL_EVENTS);
  const [orders, setOrders] = useState(INITIAL_ORDERS);

  // Loading & Error States
  const [isLoadingEvents, setIsLoadingEvents] = useState(true);
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [globalError, setGlobalError] = useState('');

  // Modals
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [editingEvent, setEditingEvent] = useState(null);
  const [activeTicketOrder, setActiveTicketOrder] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showIntegrationsModal, setShowIntegrationsModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);

  // In-flight Submission Guards & Notifications
  const [isProcessingPurchase, setIsProcessingPurchase] = useState(false);
  const [isCancellingOrder, setIsCancellingOrder] = useState(false);
  const [purchaseError, setPurchaseError] = useState('');
  const [notification, setNotification] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 5000);
  }, []);

  // Session Expiration Handler (Redirects / opens Login modal on 401)
  const handleSessionExpired = useCallback(() => {
    localStorage.removeItem('eventsync_jwt_token');
    localStorage.removeItem('eventsync_user');
    setUser(null);
    setToken(null);
    setOrders([]);
    setActiveTab('events');
    setShowAuthModal(true);
    showToast('Your session has expired. Please sign in again.', 'error');
  }, [setActiveTab, showToast]);

  // Fetch live events from Backend API (supports Spring Boot PagedResponse or legacy array)
  const refreshEvents = useCallback(async () => {
    setIsLoadingEvents(true);
    try {
      const res = await fetch(`${API_BASE_URL}/events?page=0&size=50`);
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : (Array.isArray(data.content) ? data.content : null);
        if (list) {
          setEvents(list);
          setGlobalError('');
        }
      } else {
        setGlobalError('Unable to load live events from the server. Showing cached data.');
      }
    } catch {
      setGlobalError('Backend server is currently unreachable. Some live actions may be unavailable.');
    } finally {
      setIsLoadingEvents(false);
    }
  }, []);

  // Fetch live orders from Backend API based on user role
  const refreshOrders = useCallback(async (activeUser, activeToken) => {
    const u = activeUser || user;
    const t = activeToken || token;
    if (!u || !t) {
      setOrders([]);
      return;
    }

    setIsLoadingOrders(true);
    try {
      const endpoint = u.role === 'organizer' ? '/orders/organizer?page=0&size=50' : '/orders/me?page=0&size=50';
      const res = await fetch(`${API_BASE_URL}${endpoint}`, {
        headers: { Authorization: `Bearer ${t}` }
      });
      if (res.status === 401) {
        handleSessionExpired();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data.orders)
          ? data.orders
          : (Array.isArray(data.content) ? data.content : []);
        setOrders(list);
      }
    } catch {
      console.warn('Could not sync orders from backend.');
    } finally {
      setIsLoadingOrders(false);
    }
  }, [user, token, handleSessionExpired]);

  // Load events on startup
  useEffect(() => {
    refreshEvents();
  }, [refreshEvents]);

  // Validate session token & redirect to login if expired (401)
  useEffect(() => {
    if (token) {
      fetch(`${API_BASE_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then(res => {
          if (res.status === 401) {
            handleSessionExpired();
            return null;
          }
          if (!res.ok) return null;
          return res.json();
        })
        .then(data => {
          if (data && data.user) {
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
  }, [token, refreshOrders, handleSessionExpired]);

  // Auth Success Handler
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

  // Profile Update Handler
  const handleProfileUpdated = (updatedUser) => {
    setUser(updatedUser);
    localStorage.setItem('eventsync_user', JSON.stringify(updatedUser));
    showToast(`Profile updated successfully for ${updatedUser.name}!`);
  };

  // Logout Handler
  const handleLogout = async () => {
    try {
      if (token) {
        await fetch(`${API_BASE_URL}/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` }
        });
      }
    } catch {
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

  // Event Creation & Update Handler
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

      if (res.status === 401) {
        handleSessionExpired();
        return { ok: false, error: 'Session expired. Please log in again.' };
      }

      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data.message || data.error || 'Failed to save event.' };
      }

      await refreshEvents();
      await refreshOrders(user, token);
      showToast(eventId ? 'Event updated successfully!' : 'Event published successfully to live feed!');
      setShowCreateModal(false);
      setEditingEvent(null);
      if (!eventId) setActiveTab('events');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to reach backend server. Ensure backend is running on port 8080.' };
    }
  };

  // Event Delete / Safe Cancel Handler
  const handleDeleteEvent = async (eventId) => {
    if (!user || user.role !== 'organizer') return;
    try {
      const res = await fetch(`${API_BASE_URL}/events/${eventId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        handleSessionExpired();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || data.error || 'Failed to delete/cancel event.', 'error');
        return;
      }
      await refreshEvents();
      await refreshOrders(user, token);
      showToast(data.message || 'Event updated.');
    } catch {
      showToast('Network error while deleting event.', 'error');
    }
  };

  // Ticket Purchase Handler (with duplicate-submission prevention)
  const handlePurchase = async ({ event_id, ticket_id, quantity, payment_method }) => {
    if (isProcessingPurchase) return;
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

      if (res.status === 401) {
        handleSessionExpired();
        return;
      }

      const result = await res.json();
      if (!res.ok) {
        const errMsg = result.message || result.error || 'Ticket purchase could not be completed.';
        setPurchaseError(errMsg);
        showToast(errMsg, 'error');
        await refreshEvents();
        return;
      }

      const newOrder = result.order || {
        order_id: result.orderId,
        user_id: user.user_id,
        user_name: user.name,
        user_email: user.email,
        event_title: result.eventTitle,
        ticket_name: result.ticketTier,
        quantity: result.quantity,
        total_amount: result.totalAmount,
        payment_method: result.paymentMethod,
        payment_ref: result.paymentRef,
        ticket_codes: result.ticketCodes,
        status: 'completed',
        date: new Date().toISOString()
      };

      await refreshEvents();
      await refreshOrders(user, token);

      setSelectedEvent(null);
      setActiveTicketOrder(newOrder);
      showToast(result.emailNotice || 'Purchase confirmed! Digital ticket & receipt issued.');
    } catch {
      const errMsg = 'Unable to connect to EventSync ticketing server. Please try again.';
      setPurchaseError(errMsg);
      showToast(errMsg, 'error');
    } finally {
      setIsProcessingPurchase(false);
    }
  };

  // Order Cancellation Handler (with duplicate-submission prevention)
  const handleCancelOrder = async (orderId) => {
    if (!user || !token || isCancellingOrder) return;
    setIsCancellingOrder(true);
    try {
      const res = await fetch(`${API_BASE_URL}/orders/${orderId}/cancel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        handleSessionExpired();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || data.error || 'Could not cancel order.', 'error');
        return;
      }
      await refreshEvents();
      await refreshOrders(user, token);
      setActiveTicketOrder(data.order || data);
      showToast('Order cancelled and ticket inventory restored!');
    } catch {
      showToast('Network error while cancelling order.', 'error');
    } finally {
      setIsCancellingOrder(false);
    }
  };

  // Send 24-Hour Event Reminders
  const handleSendReminders = async (eventId) => {
    if (!user || user.role !== 'organizer') return;
    try {
      const res = await fetch(`${API_BASE_URL}/events/${eventId}/send-reminders`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        handleSessionExpired();
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        showToast(data.message || data.error || 'Could not dispatch reminders.', 'error');
        return;
      }
      showToast(data.message || '24-hour reminders dispatched.');
    } catch {
      showToast('Network error sending reminders.', 'error');
    }
  };

  const publishedEvents = events.filter(e => e.status === 'published');

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">

      {/* Toast Notification */}
      {notification && (
        <div className="fixed bottom-6 right-6 z-50">
          <div className={`px-4 py-3 rounded-2xl shadow-2xl border text-xs sm:text-sm font-semibold flex items-center gap-2 ${
            notification.type === 'error'
              ? 'bg-rose-950/95 border-rose-500/50 text-rose-200'
              : 'bg-emerald-950/95 border-emerald-500/50 text-emerald-200'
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
        onOpenSupabaseModal={() => setShowIntegrationsModal(true)}
        isSupabaseConnected={false}
        onOpenProfileModal={() => setShowProfileModal(true)}
      />

      {/* Global Error Banner */}
      {globalError && (
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div className="p-3 rounded-2xl bg-amber-950/40 border border-amber-500/40 text-amber-200 text-xs flex items-center justify-between gap-3">
            <span>{globalError}</span>
            <button
              onClick={() => setGlobalError('')}
              className="text-amber-300 hover:text-white font-bold px-2"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Content Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-8">

        {isUnknownRoute ? (
          <NotFoundPage
            attemptedPath={currentPath}
            onGoHome={() => setActiveTab('events')}
          />
        ) : (
          <>
            {/* Loading Banner */}
            {(isLoadingEvents || isLoadingOrders) && (
              <div className="mb-4 px-4 py-2.5 rounded-xl bg-indigo-950/40 border border-indigo-500/30 text-indigo-200 text-xs flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-indigo-400 animate-ping"></span>
                <span>{isLoadingEvents ? 'Syncing live events...' : 'Syncing your orders...'}</span>
              </div>
            )}

            {/* Explore Events Tab */}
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

            {/* Role-Based User Dashboard - Organizer */}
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
          </>
        )}

      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950/80 py-8 text-center text-xs text-slate-500 mt-12">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <strong>EventSync</strong> — Localized Event Management &amp; Ticketing Platform
          </div>
          <div>
            Cebu Institute of Technology - University • IT342 Hardened Release
          </div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span>Spring Security • Resilient Integrations • Automated Tests</span>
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

      {showIntegrationsModal && (
        <SupabaseSettingsModal
          onClose={() => setShowIntegrationsModal(false)}
          apiBaseUrl={API_BASE_URL}
          token={token}
          user={user}
        />
      )}

    </div>
  );
}
