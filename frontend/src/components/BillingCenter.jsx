import { jsPDF } from 'jspdf';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRightLeft,
  Bell,
  CheckCircle2,
  Clock3,
  CreditCard,
  Download,
  FileText,
  Lock,
  Receipt,
  Send,
  ShieldCheck,
  XCircle
} from 'lucide-react';

import api from '../services/api';

function getPaymentStatus(invoice) {
  return String(
    invoice?.paymentStatus || invoice?.payment_status || invoice?.status || 'UNPAID'
  ).toUpperCase();
}

function getApprovalStatus(invoice) {
  if (getPaymentStatus(invoice) !== 'PAID') return 'NOT_APPLICABLE';
  return String(invoice?.adminApprovalStatus || 'PENDING_APPROVAL').toUpperCase();
}

function isPdfUnlocked(invoice) {
  return getPaymentStatus(invoice) === 'PAID' && getApprovalStatus(invoice) === 'APPROVED';
}

function downloadInvoicePdf(invoice) {
  if (!isPdfUnlocked(invoice)) {
    return false;
  }

  const doc = new jsPDF();
  const invoiceNumber = invoice.invoice_number || invoice.invoiceNumber || `INV-${invoice.id}`;
  const ownerName = invoice.ownerName || invoice.owner_name || invoice.customerName || 'AutoSphere Customer';
  const ownerEmail = invoice.ownerEmail || '';
  const dateValue = invoice.created_at || invoice.createdAt || invoice.invoiceDate || new Date().toISOString();
  const date = new Date(dateValue).toLocaleDateString('en-IN');
  const paidAtValue = invoice.paidAt || invoice.paid_at || new Date().toISOString();
  const paidDate = new Date(paidAtValue).toLocaleString('en-IN');
  const approvedAtValue = invoice.approvedAt || paidAtValue;
  const approvedDate = new Date(approvedAtValue).toLocaleString('en-IN');
  const total = Number(invoice.total_amount ?? invoice.totalAmount ?? 0);
  const paid = Number(invoice.amount_paid ?? invoice.amountPaid ?? total);
  const paymentMethod = invoice.paymentMethod || invoice.payment_method || 'RAZORPAY';
  const paymentId = invoice.razorpayPaymentId || invoice.paymentReference || 'N/A';
  const orderId = invoice.razorpayOrderId || 'N/A';
  const description = invoice.description || invoice.serviceDescription || 'Automotive service';
  const cgst = Number(invoice.cgstAmount || 0);
  const sgst = Number(invoice.sgstAmount || 0);
  const igst = Number(invoice.igstAmount || 0);
  const discount = Number(invoice.discountAmount || 0);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(16, 25, 35);
  doc.text('AutoSphere', 18, 22);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(80, 95, 110);
  doc.text('SERVICE INVOICE & PAYMENT RECEIPT', 18, 30);

  // Prominent PAID & APPROVED stamp
  doc.setDrawColor(23, 107, 57);
  doc.setFillColor(233, 248, 239);
  doc.roundedRect(142, 13, 50, 18, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(23, 107, 57);
  doc.text('PAID · APPROVED', 167, 24, { align: 'center' });

  doc.setTextColor(16, 25, 35);
  doc.setDrawColor(215, 222, 230);
  doc.line(18, 37, 192, 37);

  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Invoice No:', 18, 48);
  doc.text('Bill To:', 18, 56);
  doc.text('Invoice Date:', 18, 64);
  doc.text('Paid On:', 18, 72);
  doc.text('Approved On:', 18, 80);
  if (invoice.serviceRequestId) {
    doc.text('Service Req ID:', 18, 88);
  }

  doc.setFont('helvetica', 'normal');
  doc.text(String(invoiceNumber), 55, 48);
  doc.text(ownerEmail ? `${ownerName} (${ownerEmail})` : String(ownerName), 55, 56);
  doc.text(String(date), 55, 64);
  doc.text(String(paidDate), 55, 72);
  doc.text(`${approvedDate}${invoice.approvedBy ? ` · ${invoice.approvedBy}` : ''}`, 55, 80);
  if (invoice.serviceRequestId) {
    doc.text(`#${invoice.serviceRequestId}`, 55, 88);
  }

  doc.line(18, 95, 192, 95);
  doc.setFont('helvetica', 'bold');
  doc.text('Description', 18, 104);
  doc.text('Amount', 192, 104, { align: 'right' });
  doc.line(18, 108, 192, 108);

  doc.setFont('helvetica', 'normal');
  const subtotal = Number(invoice.subtotalAmount ?? (total - cgst - sgst - igst + discount));
  doc.text(String(description).slice(0, 75), 18, 118);
  doc.text(`Rs. ${Math.max(0, subtotal).toFixed(2)}`, 192, 118, { align: 'right' });

  let y = 127;
  const taxLines = [
    ['CGST', cgst],
    ['SGST', sgst],
    ['IGST', igst],
    ['Discount', discount > 0 ? -discount : 0]
  ].filter(([, val]) => val !== 0);

  taxLines.forEach(([label, val]) => {
    doc.text(label, 130, y);
    doc.text(
      val < 0 ? `- Rs. ${Math.abs(val).toFixed(2)}` : `Rs. ${val.toFixed(2)}`,
      192,
      y,
      { align: 'right' }
    );
    y += 8;
  });

  doc.line(18, y + 2, 192, y + 2);
  y += 12;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Total Paid:', 130, y);
  doc.text(`Rs. ${total.toFixed(2)}`, 192, y, { align: 'right' });

  y += 14;
  doc.setFillColor(245, 248, 252);
  doc.setDrawColor(215, 222, 230);
  doc.roundedRect(18, y, 174, 44, 2, 2, 'FD');

  doc.setFontSize(10);
  doc.setTextColor(23, 107, 57);
  doc.text('PAYMENT STATUS: PAID · ADMIN APPROVED', 24, y + 10);
  doc.setTextColor(16, 25, 35);
  doc.setFont('helvetica', 'normal');
  doc.text(`Payment Method: ${String(paymentMethod)}`, 24, y + 19);
  doc.text(`Razorpay Payment ID: ${String(paymentId)}`, 24, y + 27);
  doc.text(`Razorpay Order ID: ${String(orderId)}`, 24, y + 35);
  doc.text(`Amount Paid: Rs. ${paid.toFixed(2)}`, 186, y + 19, { align: 'right' });

  doc.setFontSize(9.5);
  doc.setTextColor(100, 115, 130);
  doc.text('Thank you for choosing AutoSphere.', 18, y + 56);
  doc.text('This computer-generated invoice is marked PAID and approved by AutoSphere Admin.', 18, y + 63);

  doc.save(`${String(invoiceNumber).replace(/[^a-z0-9-_]/gi, '_')}_PAID.pdf`);
  return true;
}

const initialInvoiceForm = {
  ownerId: '',
  serviceRequestId: '',
  description: 'Periodic service',
  category: 'LABOUR',
  quantity: 1,
  unitPrice: '',
  cgstAmount: 0,
  sgstAmount: 0,
  igstAmount: 0,
  discountAmount: 0
};

export default function BillingCenter({ admin = false, onUpdated }) {
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [owners, setOwners] = useState([]);
  const [serviceRequests, setServiceRequests] = useState([]);
  const [form, setForm] = useState(initialInvoiceForm);
  const [payment, setPayment] = useState({
    paymentMethod: 'RAZORPAY',
    paymentReference: ''
  });
  const [notice, setNotice] = useState({
    ownerId: 'ALL',
    title: 'Service update',
    message: ''
  });
  const [lastApprovedInvoice, setLastApprovedInvoice] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function load() {
    try {
      const notificationEndpoint = admin ? '/admin/notifications' : '/notifications';
      const [invoiceResponse, txResponse, notificationResponse] = await Promise.all([
        api.get(admin ? '/admin/billing/invoices' : '/invoices'),
        api.get(admin ? '/admin/billing/transactions' : '/billing/transactions'),
        api.get(notificationEndpoint)
      ]);

      setInvoices(invoiceResponse.data || []);
      setTransactions(txResponse.data || []);
      setNotifications(notificationResponse.data || []);

      if (admin) {
        const [ownerResponse, reqResponse] = await Promise.all([
          api.get('/admin/owners'),
          api.get('/admin/service-requests')
        ]);
        setOwners(ownerResponse.data || []);
        setServiceRequests(reqResponse.data || []);
      }

      setError('');
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          'Could not load billing or notifications.'
      );
    }
  }

  useEffect(() => {
    load();
  }, [admin]);

  async function createInvoice(event) {
    event.preventDefault();
    setError('');
    setMessage('');

    try {
      const response = await api.post('/admin/billing/invoices', {
        ownerId: Number(form.ownerId),
        serviceRequestId: Number(form.serviceRequestId || 1),
        items: [
          {
            description: form.description,
            category: form.category,
            quantity: Number(form.quantity),
            unitPrice: Number(form.unitPrice)
          }
        ],
        cgstAmount: Number(form.cgstAmount),
        sgstAmount: Number(form.sgstAmount),
        igstAmount: Number(form.igstAmount),
        discountAmount: Number(form.discountAmount)
      });

      setMessage(
        `Invoice ${response.data.invoiceNumber} generated for ${response.data.ownerName}. Owner notified.`
      );
      setForm(initialInvoiceForm);
      await load();
      onUpdated?.();
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          'Invoice could not be generated.'
      );
    }
  }

  function openRazorpayCheckout(invoice) {
    navigate(`/pay/${invoice.id}`);
  }

  async function approveInvoicePayment(invoiceId) {
    setError('');
    setMessage('');
    try {
      const response = await api.put(`/admin/billing/invoices/${invoiceId}/approve`, {});
      const approvedInv = response.data;
      setLastApprovedInvoice(approvedInv);
      setMessage(
        `Payment approved for ${approvedInv.invoiceNumber}. Owner notified and PAID PDF is now generated & unlocked.`
      );
      await load();
      onUpdated?.();
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          'Could not approve payment.'
      );
    }
  }

  async function rejectInvoicePayment(invoiceId) {
    setError('');
    setMessage('');
    try {
      const response = await api.put(`/admin/billing/invoices/${invoiceId}/reject`, {
        reason: 'Payment could not be verified by Admin.'
      });
      setMessage(`Payment for ${response.data.invoiceNumber} marked as rejected. PDF remains locked.`);
      await load();
      onUpdated?.();
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          'Could not reject payment.'
      );
    }
  }

  async function recordPayment(invoiceId, total) {
    setError('');
    setMessage('');

    try {
      const res = await api.put(`/admin/billing/invoices/${invoiceId}/payment`, {
        amountPaid: total,
        paymentMethod: payment.paymentMethod,
        paymentReference: payment.paymentReference,
        autoApprove: true
      });

      const paidInvoice = res.data;
      setLastApprovedInvoice(paidInvoice);
      setMessage(
        `Payment recorded & approved (${paidInvoice.paymentMethod}). Notification marked read and PAID PDF ready.`
      );
      await load();
      onUpdated?.();
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          'Payment could not be recorded.'
      );
    }
  }

  async function sendNotification(event) {
    event.preventDefault();
    setError('');

    try {
      const response = await api.post('/admin/notifications', notice);
      setMessage(
        `Notification saved for ${response.data.recipients} owner(s).`
      );
      setNotice((current) => ({ ...current, message: '' }));
      await load();
      onUpdated?.();
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          'Notification could not be saved.'
      );
    }
  }

  async function markRead(notificationId) {
    setError('');
    try {
      const endpoint = admin
        ? `/admin/notifications/${notificationId}/read`
        : `/notifications/${notificationId}/read`;
      await api.put(endpoint);
      await load();
      onUpdated?.();
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          'Notification could not be updated.'
      );
    }
  }

  const updateInvoiceForm = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const updateNotice = (event) => {
    const { name, value } = event.target;
    setNotice((current) => ({ ...current, [name]: value }));
  };

  const ownerRequests = form.ownerId
    ? serviceRequests.filter((r) => Number(r.ownerId) === Number(form.ownerId))
    : [];

  const adminAlerts = admin
    ? notifications.filter((n) => n.targetRole === 'ADMIN')
    : [];
  const ownerNotifications = admin
    ? notifications.filter((n) => n.targetRole !== 'ADMIN')
    : notifications;

  const unpaidInvoices = invoices.filter((inv) => getPaymentStatus(inv) !== 'PAID');
  const pendingApprovalInvoices = invoices.filter(
    (inv) => getPaymentStatus(inv) === 'PAID' && getApprovalStatus(inv) === 'PENDING_APPROVAL'
  );
  const approvedInvoices = invoices.filter((inv) => isPdfUnlocked(inv));
  const unreadRelevantCount = (admin ? adminAlerts : ownerNotifications).filter(
    (n) => !(n.read || n.readAt)
  ).length;

  function renderApprovalBadge(approvalStatus) {
    if (approvalStatus === 'APPROVED') {
      return <span className="status approved">APPROVED</span>;
    }
    if (approvalStatus === 'REJECTED') {
      return <span className="status rejected">REJECTED</span>;
    }
    if (approvalStatus === 'PENDING_APPROVAL') {
      return <span className="status pending">PENDING APPROVAL</span>;
    }
    return <span className="status">—</span>;
  }

  function renderNotificationRow(notification, allowMarkRead) {
    const isRead = Boolean(notification.read || notification.readAt);
    const linkedInvoice = notification.invoiceId
      ? invoices.find((inv) => Number(inv.id) === Number(notification.invoiceId))
      : null;
    const isUnpaidBillNotice =
      !admin &&
      notification.type === 'INVOICE_GENERATED' &&
      linkedInvoice &&
      getPaymentStatus(linkedInvoice) !== 'PAID';
    const needsAdminApproval =
      admin &&
      notification.type === 'PAYMENT_RECEIVED' &&
      linkedInvoice &&
      getApprovalStatus(linkedInvoice) === 'PENDING_APPROVAL';

    return (
      <div
        key={notification.id}
        className={`notification-row ${isRead ? 'is-read' : 'is-unread'}`}
      >
        <div className="notification-main">
          <div className="notification-title-line">
            <b>{notification.title}</b>
            <span className={`notif-pill ${isRead ? 'read' : 'unread'}`}>
              {isRead ? 'READ' : 'UNREAD'}
            </span>
          </div>
          {admin && notification.ownerName && (
            <p className="notif-owner">Owner: {notification.ownerName}</p>
          )}
          <p>{notification.message}</p>
          <small>
            {notification.createdAt ? new Date(notification.createdAt).toLocaleString('en-IN') : ''}
            {notification.readAt
              ? ` · Marked read ${new Date(notification.readAt).toLocaleString('en-IN')}`
              : ''}
          </small>
        </div>

        <div className="notification-actions">
          {isUnpaidBillNotice && (
            <button
              type="button"
              className="btn-primary btn-compact"
              onClick={() => openRazorpayCheckout(linkedInvoice)}
            >
              <CreditCard size={14} /> Pay with Razorpay
            </button>
          )}

          {needsAdminApproval && (
            <div className="invoice-action-btns">
              <button
                type="button"
                className="btn-primary btn-compact"
                onClick={() => approveInvoicePayment(linkedInvoice.id)}
              >
                <ShieldCheck size={14} /> Approve Payment
              </button>
              <button
                type="button"
                className="rzp-fail-btn btn-compact"
                onClick={() => rejectInvoicePayment(linkedInvoice.id)}
              >
                <XCircle size={14} /> Reject
              </button>
            </div>
          )}

          {allowMarkRead && !isRead && !isUnpaidBillNotice && (
            <button
              type="button"
              className="text-btn"
              onClick={() => markRead(notification.id)}
            >
              Mark read
            </button>
          )}

          {isUnpaidBillNotice && (
            <small className="notif-lock-note">Marks read only after payment</small>
          )}

          {isRead && (
            <span className="notif-read-done">
              <CheckCircle2 size={16} /> Read
            </span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="billing-center">
      <div className="panel-heading">
        <div>
          <h2>
            {admin
              ? 'Billing, transactions & approvals'
              : 'My bills, transactions & notifications'}
          </h2>
          <p className="muted">
            {admin
              ? 'Generate invoices, review Razorpay payment transactions, and approve payments to unlock PAID PDFs for owners.'
              : 'Pay pending invoices via Razorpay (UPI, QR, Cards, Netbanking, Wallets). Once Admin approves your payment, your PAID PDF is unlocked.'}
          </p>
        </div>
      </div>

      <div className="billing-summary-grid">
        <div className="billing-summary-card">
          <span>Unpaid invoices</span>
          <strong>{unpaidInvoices.length}</strong>
        </div>
        <div className="billing-summary-card">
          <span>Pending Admin approval</span>
          <strong>{pendingApprovalInvoices.length}</strong>
        </div>
        <div className="billing-summary-card">
          <span>Approved (PDF ready)</span>
          <strong>{approvedInvoices.length}</strong>
        </div>
        <div className="billing-summary-card">
          <span>{admin ? 'Unread payment alerts' : 'Unread notifications'}</span>
          <strong>{unreadRelevantCount}</strong>
        </div>
      </div>

      {message && (
        <div className="success-msg billing-banner">
          <span>{message}</span>
          {lastApprovedInvoice && isPdfUnlocked(lastApprovedInvoice) && (
            <button
              type="button"
              className="text-btn"
              onClick={() => downloadInvoicePdf(lastApprovedInvoice)}
            >
              <Download size={14} /> Download Paid PDF
            </button>
          )}
        </div>
      )}
      {error && <p className="error-msg">{String(error)}</p>}

      {admin && (
        <section className="form-panel">
          <h3>
            <Receipt size={18} /> Generate service invoice
          </h3>

          <form onSubmit={createInvoice}>
            <div className="form-grid">
              <label>
                Owner
                <select
                  required
                  name="ownerId"
                  value={form.ownerId}
                  onChange={updateInvoiceForm}
                >
                  <option value="">Select owner</option>
                  {owners.map((owner) => (
                    <option key={owner.id} value={owner.id}>
                      {owner.name} · {owner.email}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Service request ID
                {ownerRequests.length > 0 ? (
                  <select
                    required
                    name="serviceRequestId"
                    value={form.serviceRequestId}
                    onChange={updateInvoiceForm}
                  >
                    <option value="">Select service request</option>
                    {ownerRequests.map((req) => (
                      <option key={req.id} value={req.id}>
                        #{req.id} · {req.serviceType} ({req.status})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    required
                    min="1"
                    type="number"
                    name="serviceRequestId"
                    placeholder="e.g. 1"
                    value={form.serviceRequestId}
                    onChange={updateInvoiceForm}
                  />
                )}
              </label>

              <label>
                Item / labour description
                <input
                  required
                  name="description"
                  value={form.description}
                  onChange={updateInvoiceForm}
                />
              </label>

              <label>
                Category
                <select
                  name="category"
                  value={form.category}
                  onChange={updateInvoiceForm}
                >
                  <option>PART</option>
                  <option>LABOUR</option>
                  <option>CONSUMABLE</option>
                </select>
              </label>

              <label>
                Quantity
                <input
                  min="1"
                  type="number"
                  name="quantity"
                  value={form.quantity}
                  onChange={updateInvoiceForm}
                />
              </label>

              <label>
                Unit price (₹)
                <input
                  required
                  min="1"
                  step="0.01"
                  type="number"
                  name="unitPrice"
                  value={form.unitPrice}
                  onChange={updateInvoiceForm}
                />
              </label>

              {[
                ['cgstAmount', 'CGST (₹)'],
                ['sgstAmount', 'SGST (₹)'],
                ['igstAmount', 'IGST (₹)'],
                ['discountAmount', 'Discount (₹)']
              ].map(([name, label]) => (
                <label key={name}>
                  {label}
                  <input
                    min="0"
                    step="0.01"
                    type="number"
                    name={name}
                    value={form[name]}
                    onChange={updateInvoiceForm}
                  />
                </label>
              ))}
            </div>

            <button className="btn-primary">Generate invoice</button>
          </form>
        </section>
      )}

      <section className="form-panel">
        <h3>
          <FileText size={18} /> {admin ? 'All invoices' : 'My invoices'}
        </h3>

        {invoices.length === 0 ? (
          <p className="muted">No invoices yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Invoice</th>
                  {admin && <th>Owner</th>}
                  <th>Description</th>
                  <th>Total</th>
                  <th>Paid</th>
                  <th>Payment</th>
                  <th>Admin Approval</th>
                  <th>Paid PDF</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((invoice) => {
                  const paymentStatus = getPaymentStatus(invoice);
                  const approvalStatus = getApprovalStatus(invoice);
                  const isPaid = paymentStatus === 'PAID';
                  const unlocked = isPdfUnlocked(invoice);
                  const total = Number(invoice.total_amount ?? invoice.totalAmount ?? 0);
                  const paid = Number(invoice.amount_paid ?? invoice.amountPaid ?? 0);

                  return (
                    <tr key={invoice.id}>
                      <td>
                        <b>{invoice.invoice_number || invoice.invoiceNumber}</b>
                        <small>
                          {invoice.createdAt
                            ? new Date(invoice.createdAt).toLocaleDateString('en-IN')
                            : ''}
                        </small>
                      </td>
                      {admin && <td>{invoice.ownerName}</td>}
                      <td>{invoice.description || 'Automotive service'}</td>
                      <td>₹{total.toFixed(2)}</td>
                      <td>₹{paid.toFixed(2)}</td>
                      <td>
                        <span className={`status ${isPaid ? 'approved' : 'pending'}`}>
                          {paymentStatus}
                        </span>
                        {isPaid && (
                          <small>{invoice.paymentMethod || 'RAZORPAY'}</small>
                        )}
                      </td>
                      <td>{renderApprovalBadge(approvalStatus)}</td>
                      <td>
                        {unlocked ? (
                          <button
                            type="button"
                            className="text-btn pdf-ready-btn"
                            onClick={() => downloadInvoicePdf(invoice)}
                          >
                            <Download size={14} /> Download Paid PDF
                          </button>
                        ) : (
                          <span className="pdf-locked-pill">
                            {isPaid ? (
                              approvalStatus === 'REJECTED' ? (
                                <><XCircle size={13} /> Rejected</>
                              ) : (
                                <><Clock3 size={13} /> Awaiting Admin approval</>
                              )
                            ) : (
                              <><Lock size={13} /> Pay first</>
                            )}
                          </span>
                        )}
                      </td>
                      <td>
                        {!isPaid ? (
                          <div className="invoice-action-btns">
                            <button
                              type="button"
                              className="btn-primary btn-compact"
                              onClick={() => openRazorpayCheckout(invoice)}
                            >
                              <CreditCard size={14} /> Pay with Razorpay
                            </button>
                            {admin && (
                              <button
                                type="button"
                                className="text-btn"
                                onClick={() => recordPayment(invoice.id, total)}
                              >
                                Mark paid
                              </button>
                            )}
                          </div>
                        ) : admin && approvalStatus === 'PENDING_APPROVAL' ? (
                          <div className="invoice-action-btns">
                            <button
                              type="button"
                              className="btn-primary btn-compact"
                              onClick={() => approveInvoicePayment(invoice.id)}
                            >
                              <ShieldCheck size={14} /> Approve
                            </button>
                            <button
                              type="button"
                              className="rzp-fail-btn btn-compact"
                              onClick={() => rejectInvoicePayment(invoice.id)}
                            >
                              Reject
                            </button>
                          </div>
                        ) : approvalStatus === 'APPROVED' ? (
                          <span className="paid-verified-tag">
                            <ShieldCheck size={14} /> Approved
                          </span>
                        ) : approvalStatus === 'REJECTED' ? (
                          <span className="status rejected">Rejected</span>
                        ) : (
                          <span className="muted">Pending approval</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {admin && (
          <div className="form-grid" style={{ marginTop: 14 }}>
            <label>
              Admin quick-record payment method
              <select
                value={payment.paymentMethod}
                onChange={(event) =>
                  setPayment((current) => ({
                    ...current,
                    paymentMethod: event.target.value
                  }))
                }
              >
                <option value="RAZORPAY">RAZORPAY</option>
                <option value="UPI">UPI</option>
                <option value="CARD">CARD</option>
                <option value="CASH">CASH</option>
                <option value="BANK_TRANSFER">BANK_TRANSFER</option>
              </select>
            </label>

            <label>
              Reference / Razorpay Payment ID (optional)
              <input
                placeholder="e.g. pay_rzp_..."
                value={payment.paymentReference}
                onChange={(event) =>
                  setPayment((current) => ({
                    ...current,
                    paymentReference: event.target.value
                  }))
                }
              />
            </label>
          </div>
        )}
      </section>

      <section className="form-panel">
        <h3>
          <ArrowRightLeft size={18} /> Payment transactions ({transactions.length})
        </h3>

        {transactions.length === 0 ? (
          <p className="muted">
            No payment transactions recorded yet. Completed Razorpay payments will appear here with full transaction details and approval status.
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Payment ID</th>
                  <th>Order ID</th>
                  <th>Invoice</th>
                  {admin && <th>Owner</th>}
                  <th>Method</th>
                  <th>Amount</th>
                  <th>Payment</th>
                  <th>Admin Approval</th>
                  <th>Date</th>
                  {admin && <th>Review</th>}
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td><b>{tx.razorpayPaymentId}</b></td>
                    <td>{tx.razorpayOrderId}</td>
                    <td>{tx.invoiceNumber}</td>
                    {admin && <td>{tx.ownerName}</td>}
                    <td>{tx.paymentMethod}</td>
                    <td>₹{Number(tx.amount || 0).toFixed(2)}</td>
                    <td>
                      <span className="status approved">{tx.paymentStatus || 'PAID'}</span>
                    </td>
                    <td>{renderApprovalBadge(tx.adminApprovalStatus)}</td>
                    <td>
                      {tx.createdAt
                        ? new Date(tx.createdAt).toLocaleString('en-IN')
                        : '—'}
                    </td>
                    {admin && (
                      <td>
                        {tx.adminApprovalStatus === 'PENDING_APPROVAL' ? (
                          <div className="invoice-action-btns">
                            <button
                              type="button"
                              className="btn-primary btn-compact"
                              onClick={() => approveInvoicePayment(tx.invoiceId)}
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              className="rzp-fail-btn btn-compact"
                              onClick={() => rejectInvoicePayment(tx.invoiceId)}
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="muted">
                            {tx.approvedAt
                              ? `Approved ${new Date(tx.approvedAt).toLocaleDateString('en-IN')}`
                              : tx.rejectionReason || 'Reviewed'}
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {admin && (
        <section className="form-panel">
          <h3>
            <Bell size={18} /> Admin payment notifications ({adminAlerts.length})
          </h3>

          {adminAlerts.length === 0 ? (
            <p className="muted">
              No payment notifications yet. When an owner completes a Razorpay payment, you will be notified here for approval.
            </p>
          ) : (
            adminAlerts.map((notification) => renderNotificationRow(notification, true))
          )}
        </section>
      )}

      {admin && (
        <section className="form-panel">
          <h3>
            <Send size={18} /> Send in-app notification
          </h3>

          <form onSubmit={sendNotification}>
            <div className="form-grid">
              <label>
                Recipient
                <select
                  name="ownerId"
                  value={notice.ownerId}
                  onChange={updateNotice}
                >
                  <option value="ALL">All owners</option>
                  {owners.map((owner) => (
                    <option key={owner.id} value={owner.id}>
                      {owner.name}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Title
                <input
                  required
                  name="title"
                  value={notice.title}
                  onChange={updateNotice}
                />
              </label>

              <label className="wide">
                Message
                <textarea
                  required
                  rows="3"
                  name="message"
                  value={notice.message}
                  onChange={updateNotice}
                />
              </label>
            </div>

            <button className="btn-primary">
              <Send size={16} /> Save notification for owner
            </button>
          </form>
        </section>
      )}

      <section className="form-panel">
        <h3>
          <Bell size={18} />
          {admin ? 'Recent owner notifications' : 'Notification centre'}
        </h3>

        {ownerNotifications.length === 0 ? (
          <p className="muted">No notifications yet.</p>
        ) : (
          ownerNotifications.map((notification) =>
            renderNotificationRow(notification, !admin)
          )
        )}
      </section>
    </div>
  );
}
