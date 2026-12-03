import React, { useState } from 'react';
import { X, CheckCircle2, QrCode, Mail, Printer, Calendar, Copy, Check, XCircle, Ban } from 'lucide-react';

export default function DigitalTicketModal({ order, onClose, onCancelOrder = null }) {
  if (!order) return null;

  const [activeTab, setActiveTab] = useState('ticket'); // 'ticket' or 'email-preview'
  const [copiedCode, setCopiedCode] = useState(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const isCancelled = order.status === 'cancelled';
  const checkedInMap = order.checked_in_codes || {};
  const hasAnyCheckedIn = Object.keys(checkedInMap).length > 0;

  const handlePrint = () => {
    window.print();
  };

  const handleCopyCode = (code) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const calendarUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(order.event_title)}&details=${encodeURIComponent(`EventSync Ticket #${order.order_id} - Verified Pass: ${(order.ticket_codes || [])[0]}`)}&location=${encodeURIComponent(order.event_location || 'Cebu, Philippines')}`;

  return (
    <div className="modal-overlay">
      <div className="modal-content bg-slate-900 border border-slate-700/80 rounded-3xl w-full max-w-xl overflow-hidden shadow-2xl relative">

        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-20 w-8 h-8 rounded-full bg-slate-950/70 border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-all"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Top Status Banner */}
        <div className={`p-6 text-center border-b ${
          isCancelled
            ? 'bg-gradient-to-r from-rose-950 via-slate-900 to-slate-950 border-rose-500/20'
            : 'bg-gradient-to-r from-emerald-950 via-slate-900 to-indigo-950 border-emerald-500/20'
        }`}>
          <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-3 shadow-lg ${
            isCancelled
              ? 'bg-rose-500/20 border border-rose-500/40 text-rose-400'
              : 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-400'
          }`}>
            {isCancelled ? <XCircle className="w-7 h-7" /> : <CheckCircle2 className="w-7 h-7" />}
          </div>
          <h3 className="text-xl font-black text-white">
            {isCancelled ? 'Order Cancelled' : 'Booking Confirmed!'}
          </h3>
          <p className="text-xs text-slate-300 mt-1">
            Order #{order.order_id} • {order.payment_method || 'GCash'} ({order.payment_ref || 'Verified'})
          </p>

          {/* Toggle between Ticket View & SendGrid Email View */}
          <div className="flex items-center justify-center gap-2 mt-4">
            <button
              onClick={() => setActiveTab('ticket')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'ticket'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              Digital Pass (FR-009)
            </button>
            <button
              onClick={() => setActiveTab('email-preview')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                activeTab === 'email-preview'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              SendGrid Receipt (FR-012)
            </button>
          </div>
        </div>

        {/* Modal Content */}
        <div className="p-6 sm:p-8 max-h-[65vh] overflow-y-auto">

          {activeTab === 'ticket' ? (
            <div className="space-y-6">

              {/* Ticket Cards */}
              {(order.ticket_codes || ['ES-2026-DEMO-99']).map((code, index) => {
                const checkedInTimestamp = checkedInMap[code];
                return (
                  <div key={index} className={`ticket-wrapper p-6 border shadow-2xl relative ${
                    isCancelled ? 'border-rose-500/40 opacity-75' : 'border-slate-700/80'
                  }`}>
                    <div className="ticket-notch-left" />
                    <div className="ticket-notch-right" />

                    {/* Header */}
                    <div className="flex items-start justify-between gap-4 mb-4">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-400 block mb-1">
                          CIT-U IT342 Verified Gate Pass
                        </span>
                        <h4 className="text-lg font-black text-white leading-snug">
                          {order.event_title}
                        </h4>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span className="badge-category">{order.ticket_name}</span>
                        {isCancelled ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30">
                            VOID / CANCELLED
                          </span>
                        ) : checkedInTimestamp ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            CHECKED IN
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                            VALID PASS
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Logistics */}
                    <div className="grid grid-cols-2 gap-3 text-xs mb-4 text-slate-300">
                      <div>
                        <span className="text-slate-500 block text-[10px] font-bold uppercase">Attendee</span>
                        <span className="font-semibold text-white">{order.user_name || 'Juan Dela Cruz'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px] font-bold uppercase">Payment & Total</span>
                        <span className="font-semibold text-white">
                          ₱{Number(order.total_amount || 0).toFixed(2)} • {order.payment_method || 'GCash'}
                        </span>
                      </div>
                    </div>

                    {/* Perforation Line */}
                    <div className="ticket-perforation" />

                    {/* Bottom Verification Section: Unique Code & QR */}
                    <div className="flex items-center justify-between gap-4 pt-1 mb-4">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                          Unique Verification Code (FR-009)
                        </span>

                        <div className="flex items-center gap-2">
                          <div className="text-xl font-black font-mono-code text-indigo-400 tracking-wider bg-slate-950/80 px-3 py-1.5 rounded-xl border border-slate-800">
                            {code}
                          </div>
                          <button
                            onClick={() => handleCopyCode(code)}
                            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                            title="Copy Code"
                          >
                            {copiedCode === code ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                          </button>
                        </div>

                        <span className="text-[10px] text-slate-500 block mt-1">
                          {checkedInTimestamp
                            ? `Checked in at ${new Date(checkedInTimestamp).toLocaleString()}`
                            : 'Present this code at the organizer gate scanner'}
                        </span>
                      </div>

                      {/* QR Code Graphic */}
                      <div className="w-16 h-16 rounded-xl bg-white p-2 flex items-center justify-center shadow-md flex-shrink-0">
                        <QrCode className="w-full h-full text-slate-900" />
                      </div>
                    </div>

                    {/* Barcode Graphic */}
                    <div className="pt-2 border-t border-slate-800/80">
                      <div className="barcode-lines opacity-70" />
                      <span className="text-[9px] font-mono text-slate-500 block text-center mt-1">
                        CITU-ES-AUTH-{order.order_id}-{code.slice(-4)}
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* Cancel Order Option (for active, unchecked orders) */}
              {onCancelOrder && !isCancelled && !hasAnyCheckedIn && (
                <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-3">
                  <div className="text-xs text-slate-400">
                    <span className="font-semibold text-slate-200 block">Need to cancel this booking?</span>
                    Cancelling immediately restores {order.quantity} ticket(s) to event inventory.
                  </div>
                  {!confirmCancel ? (
                    <button
                      onClick={() => setConfirmCancel(true)}
                      className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold flex items-center gap-1.5 flex-shrink-0"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      Cancel Order
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button
                        onClick={() => {
                          setConfirmCancel(false);
                          onCancelOrder(order.order_id);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
                      >
                        Confirm Cancel
                      </button>
                      <button
                        onClick={() => setConfirmCancel(false)}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-xs"
                      >
                        Keep
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                <a
                  href={calendarUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-secondary text-xs w-full sm:flex-1 justify-center py-2.5"
                >
                  <Calendar className="w-3.5 h-3.5 text-indigo-400" />
                  <span>Add to Calendar</span>
                </a>

                <button
                  onClick={handlePrint}
                  className="btn-secondary text-xs w-full sm:flex-1 justify-center py-2.5"
                >
                  <Printer className="w-3.5 h-3.5 text-pink-400" />
                  <span>Print Pass</span>
                </button>

                <button
                  onClick={onClose}
                  className="btn-primary text-xs w-full sm:flex-1 justify-center py-2.5"
                >
                  Done
                </button>
              </div>

            </div>
          ) : (
            /* SendGrid Receipt Preview (FR-012) */
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400 space-y-1">
                <div className="flex items-center justify-between mb-2 pb-2 border-b border-slate-800">
                  <span>
                    <strong>Provider:</strong> {order.email_receipt?.provider || 'SendGrid API (Sandbox)'}
                  </span>
                  <span className="text-emerald-400 font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Delivered (Receipt #{order.email_receipt_id || order.order_id})
                  </span>
                </div>
                <div><strong>From:</strong> tickets@eventsync.ph</div>
                <div><strong>To:</strong> {order.user_email || 'attendee@citu.edu.ph'}</div>
                <div><strong>Subject:</strong> Your EventSync Tickets for {order.event_title} [Order #{order.order_id}]</div>
                <div><strong>Payment Ref:</strong> {order.payment_ref || 'VERIFIED'}</div>
              </div>

              {/* HTML Email Body */}
              <div className="bg-white text-slate-900 rounded-2xl p-6 shadow-inner text-xs space-y-4 font-sans">
                <div className="border-b pb-4">
                  <h2 className="text-base font-black text-indigo-700">EventSync Digital Receipt</h2>
                  <p className="text-slate-500 text-[11px]">Automated transactional ticket confirmation (SRS FR-012).</p>
                </div>

                <div className="space-y-1.5">
                  <p><strong>Event:</strong> {order.event_title}</p>
                  <p><strong>Attendee:</strong> {order.user_name || 'Juan Dela Cruz'}</p>
                  <p><strong>Tier:</strong> {order.ticket_name} (x{order.quantity})</p>
                  <p><strong>Payment Method:</strong> {order.payment_method || 'GCash'}</p>
                  <p><strong>Total Paid:</strong> ₱{Number(order.total_amount || 0).toFixed(2)}</p>
                  <p><strong>Order Status:</strong> {isCancelled ? 'CANCELLED' : 'CONFIRMED'}</p>
                </div>

                <div className="bg-slate-100 p-3 rounded-xl border border-slate-200">
                  <span className="font-bold text-slate-700 block mb-1">Your Gate Pass Codes:</span>
                  {(order.ticket_codes || []).map((c, i) => (
                    <div key={i} className="font-mono text-sm font-bold text-indigo-600 bg-white p-1.5 rounded border border-slate-300 inline-block mr-2 mb-1">
                      {c}
                    </div>
                  ))}
                </div>

                <div className="pt-2 border-t text-[10px] text-slate-400 text-center">
                  Cebu Institute of Technology - University • IT342 EventSync Architecture
                </div>
              </div>

              <button
                onClick={onClose}
                className="btn-primary w-full justify-center text-xs py-2.5"
              >
                Close Receipt
              </button>
            </div>
          )}

        </div>

      </div>
    </div>
  );
}
