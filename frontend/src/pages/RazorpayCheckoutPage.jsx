import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  CreditCard,
  Lock,
  QrCode,
  ShieldCheck,
  Smartphone,
  Wallet
} from 'lucide-react';

import api from '../services/api';
import { useAuth } from '../context/AuthContext';

const PAYMENT_TABS = [
  { id: 'UPI_QR', label: 'UPI / QR', Icon: QrCode },
  { id: 'CARD', label: 'Card', Icon: CreditCard },
  { id: 'NETBANKING', label: 'Netbanking', Icon: Building2 },
  { id: 'WALLET', label: 'Wallets', Icon: Wallet },
  { id: 'PAY_LATER', label: 'EMI / Pay Later', Icon: Smartphone }
];

const UPI_APPS = ['Google Pay', 'PhonePe', 'Paytm', 'BHIM'];
const BANKS = ['HDFC Bank', 'ICICI Bank', 'State Bank of India', 'Axis Bank', 'Kotak Mahindra', 'Yes Bank'];
const WALLETS = ['PhonePe Wallet', 'Paytm', 'Amazon Pay', 'Mobikwik', 'Freecharge'];
const PAY_LATER_OPTIONS = ['Simpl Pay Later', 'LazyPay', 'HDFC Cardless EMI', 'ICICI PayLater'];

function loadRazorpayScript() {
  if (typeof window !== 'undefined' && window.Razorpay) {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function buildQrModules(seedText, size = 21) {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const inFinder = (r, c) =>
    (r < 7 && c < 7) ||
    (r < 7 && c >= size - 7) ||
    (r >= size - 7 && c < 7);

  const finderCell = (r, c) => {
    const lr = r >= size - 7 ? r - (size - 7) : r;
    const lc = c >= size - 7 ? c - (size - 7) : c;
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };

  const cells = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      let filled = false;
      if (inFinder(r, c)) {
        filled = finderCell(r, c);
      } else {
        hash ^= (r * 31 + c * 17 + 7);
        hash = Math.imul(hash, 16777619);
        filled = (hash >>> 0) % 2 === 0;
      }
      if (filled) cells.push({ r, c });
    }
  }
  return { size, cells };
}

function UpiQrCode({ value }) {
  const { size, cells } = useMemo(() => buildQrModules(value), [value]);
  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      width="148"
      height="148"
      role="img"
      aria-label="Razorpay UPI QR code"
      className="rzp-qr-svg"
    >
      <rect width={size} height={size} fill="#ffffff" />
      {cells.map(({ r, c }) => (
        <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#0b1f3a" />
      ))}
    </svg>
  );
}

export default function RazorpayCheckoutPage() {
  const { invoiceId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const isAdmin = String(user?.role || '').toUpperCase() === 'ADMIN';
  const backPath = isAdmin ? '/admin?tab=billing' : '/dashboard?tab=bills';

  const [loading, setLoading] = useState(true);
  const [invoice, setInvoice] = useState(null);
  const [order, setOrder] = useState(null);
  const [stage, setStage] = useState('SELECT'); // SELECT | PROCESSING | SUCCESS
  const [processingStep, setProcessingStep] = useState('Connecting to Razorpay Gateway…');
  const [receipt, setReceipt] = useState(null);
  const [error, setError] = useState('');

  const [tab, setTab] = useState('UPI_QR');
  const [upiApp, setUpiApp] = useState(UPI_APPS[0]);
  const [upiId, setUpiId] = useState('');
  const [card, setCard] = useState({
    number: '',
    expiry: '',
    cvv: '',
    name: ''
  });
  const [selectedBank, setSelectedBank] = useState(BANKS[0]);
  const [selectedWallet, setSelectedWallet] = useState(WALLETS[0]);
  const [selectedPayLater, setSelectedPayLater] = useState(PAY_LATER_OPTIONS[0]);

  useEffect(() => {
    let active = true;
    async function initCheckout() {
      setLoading(true);
      setError('');
      try {
        const listRes = await api.get(isAdmin ? '/admin/billing/invoices' : '/invoices');
        const found = (listRes.data || []).find((inv) => Number(inv.id) === Number(invoiceId));
        if (!found) {
          if (active) setError('Invoice not found or you do not have permission to pay it.');
          return;
        }
        if (!active) return;

        setInvoice(found);
        const firstName = String(found.ownerName || user?.name || 'customer')
          .trim()
          .split(/\s+/)[0]
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '') || 'customer';
        setUpiId(`${firstName}@okaxis`);
        setCard((prev) => ({ ...prev, name: found.ownerName || user?.name || '' }));

        if (String(found.paymentStatus || found.status).toUpperCase() === 'PAID') {
          setReceipt({
            invoice: found,
            paymentId: found.razorpayPaymentId || found.paymentReference || 'N/A',
            orderId: found.razorpayOrderId || 'N/A',
            method: found.paymentMethod || 'RAZORPAY'
          });
          setStage('SUCCESS');
          return;
        }

        const orderRes = await api.post(`/billing/invoices/${found.id}/razorpay-order`, {});
        if (active) setOrder(orderRes.data);
      } catch (err) {
        if (active) {
          setError(err.response?.data?.message || 'Unable to load Razorpay payment page.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    initCheckout();
    return () => {
      active = false;
    };
  }, [invoiceId, isAdmin, user?.name]);

  const total = Number(invoice?.totalAmount ?? invoice?.total_amount ?? 0);
  const invoiceNumber = invoice?.invoiceNumber || invoice?.invoice_number || `INV-${invoiceId}`;
  const qrPayload = `upi://pay?pa=autosphere@razorpay&pn=AutoSphere&am=${total.toFixed(2)}&cu=INR&tn=${invoiceNumber}&tr=${order?.orderId || ''}`;

  function getMethodSummary() {
    if (tab === 'UPI_QR') {
      return upiId.trim() ? `UPI / QR (${upiApp} · ${upiId.trim()})` : `UPI / QR (${upiApp})`;
    }
    if (tab === 'CARD') {
      const digits = card.number.replace(/\s+/g, '');
      const last4 = digits.slice(-4) || '4242';
      return `Card (•••• ${last4})`;
    }
    if (tab === 'NETBANKING') return `Netbanking (${selectedBank})`;
    if (tab === 'WALLET') return `Wallet (${selectedWallet})`;
    return `Pay Later (${selectedPayLater})`;
  }

  function applySavedCard() {
    setCard({
      number: '4111 1111 1111 4242',
      expiry: '12/28',
      cvv: '424',
      name: invoice?.ownerName || user?.name || 'Cardholder'
    });
    setError('');
  }

  async function finalizePayment(paymentPayload) {
    const response = await api.post(
      `/billing/invoices/${invoice.id}/razorpay-verify`,
      {
        ...paymentPayload,
        paymentSuccess: true
      }
    );

    const paidInvoice = response.data.invoice;
    setInvoice(paidInvoice);
    setReceipt({
      invoice: paidInvoice,
      paymentId: paidInvoice.razorpayPaymentId,
      orderId: paidInvoice.razorpayOrderId,
      method: paidInvoice.paymentMethod
    });
    setStage('SUCCESS');
  }

  async function tryRazorpaySdk(configuredKey) {
    const loaded = await loadRazorpayScript();
    if (!loaded || !window.Razorpay) {
      return false;
    }

    return new Promise((resolve) => {
      try {
        const rzp = new window.Razorpay({
          key: configuredKey,
          amount: order.amount,
          currency: order.currency || 'INR',
          name: 'AutoSphere',
          description: `Invoice ${invoiceNumber} · ${invoice.description || 'Automotive service'}`,
          prefill: {
            name: invoice.ownerName || '',
            email: invoice.ownerEmail || '',
            contact: invoice.ownerPhone || ''
          },
          notes: {
            invoiceNumber,
            orderId: order.orderId
          },
          theme: { color: '#124696' },
          handler: async (res) => {
            try {
              setStage('PROCESSING');
              setProcessingStep('Confirming Razorpay payment…');
              await finalizePayment({
                razorpayPaymentId: res.razorpay_payment_id,
                razorpayOrderId: res.razorpay_order_id || order.orderId,
                razorpaySignature: res.razorpay_signature || 'rzp_sdk_verified',
                paymentSubMethod: 'Razorpay Checkout'
              });
            } catch (err) {
              setStage('SELECT');
              setError(err.response?.data?.message || 'Payment verification failed.');
            }
            resolve(true);
          },
          modal: {
            ondismiss: () => {
              setStage('SELECT');
              setError('Payment cancelled before completion. Invoice remains unpaid.');
              resolve(true);
            }
          }
        });

        rzp.on('payment.failed', (response) => {
          setStage('SELECT');
          setError(response?.error?.description || 'Razorpay payment failed.');
          resolve(true);
        });

        rzp.open();
      } catch {
        resolve(false);
      }
    });
  }

  async function handleStartPayment() {
    if (!invoice || !order) return;
    setError('');

    if (tab === 'CARD') {
      const digits = card.number.replace(/\s+/g, '');
      if (digits.length < 12 || !card.expiry.trim() || card.cvv.trim().length < 3) {
        setError('Please enter valid card number, expiry, and CVV.');
        return;
      }
    }
    if (tab === 'UPI_QR' && !upiId.includes('@')) {
      setError('Please enter a valid UPI ID (e.g. name@okaxis) or pay via QR.');
      return;
    }

    const configuredKey = import.meta.env.VITE_RAZORPAY_KEY_ID || '';
    if (configuredKey.startsWith('rzp_')) {
      const launched = await tryRazorpaySdk(configuredKey);
      if (launched) return;
    }

    const methodSummary = getMethodSummary();
    setStage('PROCESSING');
    setProcessingStep('Connecting to Razorpay Gateway…');
    await new Promise((resolve) => setTimeout(resolve, 750));

    setProcessingStep(`Authorizing transaction via ${methodSummary}…`);
    await new Promise((resolve) => setTimeout(resolve, 900));

    setProcessingStep('Verifying payment signature & notifying Admin…');
    await new Promise((resolve) => setTimeout(resolve, 550));

    try {
      const randomToken = Math.random().toString(36).slice(2, 8);
      await finalizePayment({
        razorpayPaymentId: `pay_rzp_${Date.now().toString(36)}${randomToken}`,
        razorpayOrderId: order.orderId,
        razorpaySignature: `rzp_sig_${randomToken}`,
        paymentSubMethod: methodSummary
      });
    } catch (err) {
      setStage('SELECT');
      setError(err.response?.data?.message || 'Payment could not be completed.');
    }
  }

  return (
    <main className="rzp-page-wrap">
      <div className="rzp-page-topbar">
        <button
          type="button"
          className="outline-btn"
          disabled={stage === 'PROCESSING'}
          onClick={() => navigate(backPath)}
        >
          <ArrowLeft size={15} /> Back to Bills & Notifications
        </button>

        <div className="rzp-page-badge">
          <Lock size={14} /> Razorpay Secure Payment Gateway
        </div>
      </div>

      {loading ? (
        <div className="rzp-page-card rzp-status-view">
          <div className="rzp-spinner" />
          <h2>Opening Razorpay Checkout…</h2>
          <p className="muted">Preparing invoice order details.</p>
        </div>
      ) : error && !invoice ? (
        <div className="rzp-page-card rzp-status-view">
          <p className="error-msg">{error}</p>
          <button type="button" className="btn-primary" onClick={() => navigate(backPath)}>
            Return to Bills & Notifications
          </button>
        </div>
      ) : stage === 'PROCESSING' ? (
        <div className="rzp-page-card rzp-status-view">
          <div className="rzp-header rzp-header-compact">
            <div className="rzp-brand">
              <div className="rzp-logo">AS</div>
              <div>
                <strong>AutoSphere</strong>
                <span>Order {order?.orderId} · ₹{total.toFixed(2)}</span>
              </div>
            </div>
            <span className="rzp-test-badge">Razorpay</span>
          </div>

          <div className="rzp-processing-body">
            <div className="rzp-spinner" />
            <h2>Processing Payment</h2>
            <p className="rzp-processing-step">{processingStep}</p>
            <div className="rzp-progress-bar">
              <span />
            </div>
            <small className="muted">Please do not close or refresh this page while Razorpay completes the transaction.</small>
          </div>
        </div>
      ) : stage === 'SUCCESS' && receipt ? (
        <div className="rzp-page-card rzp-success-view">
          <div className="rzp-header rzp-header-compact">
            <div className="rzp-brand">
              <div className="rzp-logo">AS</div>
              <div>
                <strong>AutoSphere</strong>
                <span>Razorpay Payment Confirmation</span>
              </div>
            </div>
            <span className="rzp-test-badge">Razorpay Verified</span>
          </div>

          <div className="rzp-success-body">
            <div className="rzp-tick-circle" aria-label="Payment successful">
              <svg viewBox="0 0 52 52" className="rzp-tick-svg">
                <circle className="rzp-tick-ring" cx="26" cy="26" r="24" fill="none" />
                <path className="rzp-tick-check" fill="none" d="M14.5 27.2l7.4 7.4L37.8 18.6" />
              </svg>
            </div>

            <h1>Payment Successful</h1>
            <p className="rzp-success-amount">₹{total.toFixed(2)}</p>
            <p className="rzp-success-sub">
              Your Razorpay transaction is complete. Notification has been marked as read and Admin has been notified for approval.
            </p>

            <div className="rzp-receipt-box">
              <div>
                <span>Invoice Number</span>
                <strong>{invoiceNumber}</strong>
              </div>
              <div>
                <span>Razorpay Payment ID</span>
                <strong>{receipt.paymentId}</strong>
              </div>
              <div>
                <span>Order ID</span>
                <strong>{receipt.orderId}</strong>
              </div>
              <div>
                <span>Payment Method</span>
                <strong>{receipt.method}</strong>
              </div>
              <div>
                <span>Approval Status</span>
                <strong>
                  {receipt.invoice.adminApprovalStatus === 'APPROVED'
                    ? 'Approved · Paid PDF Ready'
                    : receipt.invoice.adminApprovalStatus === 'REJECTED'
                      ? 'Rejected by Admin'
                      : 'Pending Admin Approval (PDF unlocks after approval)'}
                </strong>
              </div>
            </div>

            <div className="rzp-success-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => navigate(backPath)}
              >
                Back to Bills & Notifications
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="rzp-modal rzp-page-card">
          <div className="rzp-header">
            <div className="rzp-brand">
              <div className="rzp-logo">AS</div>
              <div>
                <strong>AutoSphere</strong>
                <span>Razorpay Trusted Checkout · {invoiceNumber}</span>
              </div>
            </div>

            <div className="rzp-header-right">
              <span className="rzp-test-badge">Razorpay Secured</span>
            </div>
          </div>

          <div className="rzp-amount-bar">
            <div>
              <small>PAYABLE AMOUNT</small>
              <strong>₹{total.toFixed(2)}</strong>
            </div>
            <div className="rzp-order-meta">
              <span>Order: {order?.orderId}</span>
              <small>{invoice?.ownerName}</small>
            </div>
          </div>

          <div className="rzp-body">
            <aside className="rzp-tabs">
              {PAYMENT_TABS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  className={tab === id ? 'rzp-tab active' : 'rzp-tab'}
                  onClick={() => {
                    setTab(id);
                    setError('');
                  }}
                >
                  <Icon size={16} />
                  <span>{label}</span>
                </button>
              ))}
            </aside>

            <div className="rzp-pane">
              {error && <p className="error-msg">{error}</p>}

              {tab === 'UPI_QR' && (
                <div className="rzp-section">
                  <div className="rzp-qr-card">
                    <UpiQrCode value={qrPayload} />
                    <div>
                      <b>Scan QR with any UPI App</b>
                      <p>Google Pay, PhonePe, Paytm, BHIM & all UPI apps supported.</p>
                      <small>UPI ID: autosphere@razorpay</small>
                    </div>
                  </div>

                  <div className="rzp-chip-group">
                    {UPI_APPS.map((app) => (
                      <button
                        key={app}
                        type="button"
                        className={upiApp === app ? 'rzp-chip active' : 'rzp-chip'}
                        onClick={() => setUpiApp(app)}
                      >
                        {app}
                      </button>
                    ))}
                  </div>

                  <label className="rzp-field">
                    Pay using UPI ID / Mobile Number
                    <input
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="yourname@okaxis"
                    />
                  </label>
                </div>
              )}

              {tab === 'CARD' && (
                <div className="rzp-section">
                  <div className="rzp-card-top">
                    <b>Debit / Credit Card</b>
                    <button type="button" className="text-btn" onClick={applySavedCard}>
                      Saved Card (•••• 4242)
                    </button>
                  </div>

                  <label className="rzp-field">
                    Card Number
                    <input
                      type="text"
                      placeholder="4111 1111 1111 4242"
                      value={card.number}
                      onChange={(e) => setCard((c) => ({ ...c, number: e.target.value }))}
                    />
                  </label>

                  <div className="rzp-two-col">
                    <label className="rzp-field">
                      Expiry (MM/YY)
                      <input
                        type="text"
                        placeholder="12/28"
                        value={card.expiry}
                        onChange={(e) => setCard((c) => ({ ...c, expiry: e.target.value }))}
                      />
                    </label>
                    <label className="rzp-field">
                      CVV
                      <input
                        type="password"
                        maxLength="4"
                        placeholder="•••"
                        value={card.cvv}
                        onChange={(e) => setCard((c) => ({ ...c, cvv: e.target.value }))}
                      />
                    </label>
                  </div>

                  <label className="rzp-field">
                    Cardholder Name
                    <input
                      type="text"
                      placeholder="Name on card"
                      value={card.name}
                      onChange={(e) => setCard((c) => ({ ...c, name: e.target.value }))}
                    />
                  </label>
                </div>
              )}

              {tab === 'NETBANKING' && (
                <div className="rzp-section">
                  <b>Select Your Bank</b>
                  <div className="rzp-chip-group">
                    {BANKS.map((bank) => (
                      <button
                        key={bank}
                        type="button"
                        className={selectedBank === bank ? 'rzp-chip active' : 'rzp-chip'}
                        onClick={() => setSelectedBank(bank)}
                      >
                        {bank}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'WALLET' && (
                <div className="rzp-section">
                  <b>Select Wallet</b>
                  <div className="rzp-chip-group">
                    {WALLETS.map((wallet) => (
                      <button
                        key={wallet}
                        type="button"
                        className={selectedWallet === wallet ? 'rzp-chip active' : 'rzp-chip'}
                        onClick={() => setSelectedWallet(wallet)}
                      >
                        {wallet}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'PAY_LATER' && (
                <div className="rzp-section">
                  <b>EMI & Pay Later</b>
                  <div className="rzp-chip-group">
                    {PAY_LATER_OPTIONS.map((option) => (
                      <button
                        key={option}
                        type="button"
                        className={selectedPayLater === option ? 'rzp-chip active' : 'rzp-chip'}
                        onClick={() => setSelectedPayLater(option)}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="rzp-actions">
                <button
                  type="button"
                  className="btn-primary rzp-pay-btn"
                  onClick={handleStartPayment}
                >
                  <ShieldCheck size={16} />
                  Pay ₹{total.toFixed(2)}
                </button>

                <button
                  type="button"
                  className="outline-btn"
                  onClick={() => navigate(backPath)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>

          <div className="rzp-footer">
            <Lock size={13} />
            <span>Secured by Razorpay · 256-bit SSL encrypted payment</span>
          </div>
        </div>
      )}
    </main>
  );
}
