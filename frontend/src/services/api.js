
// Frontend-only persistence layer. Simulates the former REST API using localStorage.
// Data is stored in this browser only; clearing site data removes it.
const DB_KEY = 'autosphere_local_db_v1';
const SESSION_KEY = 'as_user';

const demoUsers = [
  { id: 1, name: 'Rohit', email: 'rohit@gmail.com', password: 'rohit@123', phone: '9000000001', role: 'OWNER' },
  { id: 2, name: 'Aarav', email: 'aarav@gmail.com', password: 'aarav@123', phone: '9000000002', role: 'OWNER' },
  { id: 3, name: 'Priya', email: 'priya@gmail.com', password: 'priya@123', phone: '9000000003', role: 'OWNER' },
  { id: 4, name: 'Ananya', email: 'ananya@gmail.com', password: 'ananya@123', phone: '9000000004', role: 'OWNER' },
  { id: 5, name: 'Arjun', email: 'arjun@gmail.com', password: 'arjun@123', phone: '9000000005', role: 'OWNER' },
  { id: 6, name: 'Sneha', email: 'sneha@gmail.com', password: 'sneha@123', phone: '9000000006', role: 'OWNER' },
  { id: 7, name: 'Vikram', email: 'vikram@gmail.com', password: 'vikram@123', phone: '9000000007', role: 'OWNER' },
  { id: 8, name: 'Isha', email: 'isha@gmail.com', password: 'isha@123', phone: '9000000008', role: 'OWNER' },
  { id: 9, name: 'Kabir', email: 'kabir@gmail.com', password: 'kabir@123', phone: '9000000009', role: 'OWNER' },
  { id: 10, name: 'Meera', email: 'meera@gmail.com', password: 'meera@123', phone: '9000000010', role: 'OWNER' },
  { id: 11, name: 'Admin', email: 'admin@gmail.com', password: 'admin@123', phone: '', role: 'ADMIN' },
  { id: 12, name: 'Service', email: 'service@gmail.com', password: 'service@123', phone: '', role: 'SERVICE' }
];

const initialDb = () => ({
  users: demoUsers,
  vehicles: [],
  serviceRequests: [],
  appointments: [],
  serviceRecords: [],
  documents: [],
  testDrives: [],
  invoices: [],
  transactions: [],
  notifications: []
});

function readDb() {
  try {
    const saved = JSON.parse(localStorage.getItem(DB_KEY));
    if (saved && Array.isArray(saved.users)) {
      // Keep the supplied demo logins available even if older local data exists.
      const known = new Set(saved.users.map(u => u.email.toLowerCase()));
      saved.users = [...saved.users, ...demoUsers.filter(u => !known.has(u.email))];
      if (!Array.isArray(saved.transactions)) saved.transactions = [];
      if (!Array.isArray(saved.invoices)) saved.invoices = [];
      if (!Array.isArray(saved.notifications)) saved.notifications = [];
      return saved;
    }
  } catch { /* reset malformed local data below */ }
  const fresh = initialDb();
  localStorage.setItem(DB_KEY, JSON.stringify(fresh));
  return fresh;
}
function writeDb(db) { localStorage.setItem(DB_KEY, JSON.stringify(db)); }
function currentUser() {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; }
}
function idFor(rows) { return rows.reduce((max, row) => Math.max(max, Number(row.id) || 0), 0) + 1; }
function own(row, user = currentUser()) {
  return user?.role === 'ADMIN' || user?.role === 'SERVICE' || Number(row.ownerId) === Number(user?.id) || Number(row.userId) === Number(user?.id);
}
function visible(rows) { return rows.filter(row => own(row)); }
function notify(db, ownerId, title, message, extra = {}) {
  db.notifications.push({
    id: idFor(db.notifications),
    ownerId: ownerId != null ? Number(ownerId) : null,
    title,
    message,
    read: false,
    readAt: null,
    targetRole: extra.targetRole || 'OWNER',
    type: extra.type || 'GENERAL',
    invoiceId: extra.invoiceId != null ? Number(extra.invoiceId) : null,
    invoiceNumber: extra.invoiceNumber || null,
    paymentId: extra.paymentId || null,
    createdAt: new Date().toISOString()
  });
}
function enrichInvoice(db, invoice) {
  const owner = db.users.find(u => Number(u.id) === Number(invoice.ownerId));
  const rawPaymentStatus = String(
    invoice.paymentStatus || invoice.payment_status || invoice.status || 'UNPAID'
  ).toUpperCase();
  const isPaid = rawPaymentStatus === 'PAID' || rawPaymentStatus === 'PENDING_APPROVAL' || rawPaymentStatus === 'APPROVED';
  const paymentStatus = isPaid ? 'PAID' : 'UNPAID';
  const adminApprovalStatus = isPaid
    ? String(invoice.adminApprovalStatus || 'PENDING_APPROVAL').toUpperCase()
    : 'NOT_APPLICABLE';
  const firstItemDesc = Array.isArray(invoice.items) && invoice.items[0]?.description;
  const pdfUnlocked = paymentStatus === 'PAID' && adminApprovalStatus === 'APPROVED';
  return {
    ...invoice,
    ownerName: invoice.ownerName || owner?.name || 'AutoSphere Customer',
    ownerEmail: invoice.ownerEmail || owner?.email || '',
    ownerPhone: invoice.ownerPhone || owner?.phone || '',
    description: invoice.description || firstItemDesc || 'Automotive service',
    status: paymentStatus,
    paymentStatus,
    adminApprovalStatus,
    pdfUnlocked
  };
}
function enrichNotification(db, notification) {
  const owner = db.users.find(u => Number(u.id) === Number(notification.ownerId));
  return {
    ...notification,
    ownerName: notification.ownerName || owner?.name || (notification.ownerId ? `Owner #${notification.ownerId}` : 'All Owners'),
    read: Boolean(notification.read || notification.readAt)
  };
}
function completeInvoicePayment(db, invoice, user, paymentDetails = {}) {
  const paidAt = new Date().toISOString();
  const totalAmount = Number(invoice.totalAmount ?? invoice.total_amount ?? 0);
  const subMethod = paymentDetails.paymentSubMethod || paymentDetails.paymentMethod || 'UPI / QR';
  const isRazorpay = paymentDetails.gateway !== 'MANUAL' || String(subMethod).toUpperCase().includes('RAZORPAY');
  const razorpayPaymentId = paymentDetails.razorpayPaymentId || paymentDetails.paymentReference || `pay_rzp_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const razorpayOrderId = paymentDetails.razorpayOrderId || `order_rzp_${Date.now().toString(36)}`;
  const paymentMethodLabel = isRazorpay
    ? (String(subMethod).toUpperCase().startsWith('RAZORPAY') ? subMethod : `RAZORPAY (${subMethod})`)
    : subMethod;
  const autoApprove = Boolean(paymentDetails.autoApprove);
  const adminApprovalStatus = autoApprove ? 'APPROVED' : 'PENDING_APPROVAL';

  const updated = {
    ...invoice,
    status: 'PAID',
    paymentStatus: 'PAID',
    adminApprovalStatus,
    amountPaid: Number(paymentDetails.amountPaid ?? totalAmount),
    paymentMethod: paymentMethodLabel,
    paymentSubMethod: subMethod,
    paymentReference: razorpayPaymentId,
    razorpayPaymentId,
    razorpayOrderId,
    razorpaySignature: paymentDetails.razorpaySignature || 'rzp_verified_signature',
    paidAt,
    paidByRole: user?.role || 'OWNER',
    paidByName: user?.name || 'Customer',
    approvedAt: autoApprove ? paidAt : null,
    approvedBy: autoApprove ? (user?.name || 'Admin') : null
  };

  const idx = db.invoices.findIndex(x => Number(x.id) === Number(invoice.id));
  db.invoices[idx] = updated;

  const owner = db.users.find(u => Number(u.id) === Number(invoice.ownerId));
  const ownerName = owner?.name || invoice.ownerName || `Owner #${invoice.ownerId}`;

  if (!Array.isArray(db.transactions)) db.transactions = [];
  const tx = {
    id: idFor(db.transactions),
    invoiceId: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    ownerId: invoice.ownerId,
    ownerName,
    ownerEmail: owner?.email || invoice.ownerEmail || '',
    amount: Number(paymentDetails.amountPaid ?? totalAmount),
    currency: 'INR',
    gateway: isRazorpay ? 'Razorpay' : 'Manual',
    paymentMethod: paymentMethodLabel,
    paymentSubMethod: subMethod,
    razorpayPaymentId,
    razorpayOrderId,
    razorpaySignature: updated.razorpaySignature,
    paymentStatus: 'PAID',
    adminApprovalStatus,
    approvedAt: autoApprove ? paidAt : null,
    approvedBy: autoApprove ? (user?.name || 'Admin') : null,
    rejectedAt: null,
    rejectionReason: null,
    createdAt: paidAt
  };
  db.transactions.push(tx);

  // Mark linked owner invoice notification(s) as read ONLY upon successful payment
  let markedReadCount = 0;
  db.notifications = db.notifications.map(n => {
    const sameOwner = Number(n.ownerId) === Number(invoice.ownerId);
    const sameInvoice =
      (n.invoiceId != null && Number(n.invoiceId) === Number(invoice.id)) ||
      (n.invoiceNumber && invoice.invoiceNumber && n.invoiceNumber === invoice.invoiceNumber) ||
      (invoice.invoiceNumber && String(n.message || '').includes(invoice.invoiceNumber));
    if (n.targetRole !== 'ADMIN' && sameOwner && sameInvoice && !n.read) {
      markedReadCount += 1;
      return { ...n, read: true, readAt: paidAt };
    }
    return n;
  });

  // Notify admin about successful payment (waiting for admin approval unless auto-approved)
  notify(
    db,
    invoice.ownerId,
    autoApprove
      ? `Payment received & approved · ${invoice.invoiceNumber}`
      : `Payment received (Approval pending) · ${invoice.invoiceNumber}`,
    autoApprove
      ? `${ownerName} paid Rs. ${totalAmount.toFixed(2)} for invoice ${invoice.invoiceNumber} via ${paymentMethodLabel}. Payment ID: ${razorpayPaymentId}.`
      : `${ownerName} paid Rs. ${totalAmount.toFixed(2)} for invoice ${invoice.invoiceNumber} via ${paymentMethodLabel} (Payment ID: ${razorpayPaymentId}). Approve this payment to generate the PAID PDF for the owner.`,
    {
      targetRole: 'ADMIN',
      type: 'PAYMENT_RECEIVED',
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      paymentId: razorpayPaymentId
    }
  );

  return {
    invoice: enrichInvoice(db, updated),
    transaction: tx,
    markedReadCount,
    adminNotified: true
  };
}
function reviewInvoicePayment(db, invoice, adminUser, approved, reason = '') {
  const now = new Date().toISOString();
  const nextApproval = approved ? 'APPROVED' : 'REJECTED';
  const idx = db.invoices.findIndex(x => Number(x.id) === Number(invoice.id));
  const updated = {
    ...invoice,
    adminApprovalStatus: nextApproval,
    approvedAt: approved ? now : null,
    approvedBy: approved ? (adminUser?.name || 'Admin') : null,
    rejectedAt: approved ? null : now,
    rejectionReason: approved ? null : (reason || 'Rejected by Admin')
  };
  db.invoices[idx] = updated;

  if (!Array.isArray(db.transactions)) db.transactions = [];
  db.transactions = db.transactions.map(tx => {
    if (Number(tx.invoiceId) !== Number(invoice.id)) return tx;
    return {
      ...tx,
      adminApprovalStatus: nextApproval,
      approvedAt: approved ? now : null,
      approvedBy: approved ? (adminUser?.name || 'Admin') : null,
      rejectedAt: approved ? null : now,
      rejectionReason: approved ? null : (reason || 'Rejected by Admin')
    };
  });

  // Mark admin PAYMENT_RECEIVED alert read once reviewed
  db.notifications = db.notifications.map(n => {
    if (n.targetRole === 'ADMIN' && Number(n.invoiceId) === Number(invoice.id) && !n.read) {
      return { ...n, read: true, readAt: now };
    }
    return n;
  });

  const totalAmount = Number(invoice.totalAmount ?? invoice.total_amount ?? 0);
  notify(
    db,
    invoice.ownerId,
    approved
      ? `Payment approved · ${invoice.invoiceNumber}`
      : `Payment review update · ${invoice.invoiceNumber}`,
    approved
      ? `Admin approved your Razorpay payment of Rs. ${totalAmount.toFixed(2)} for ${invoice.invoiceNumber}. Your PAID invoice PDF is now ready to download.`
      : `Admin did not approve the payment record for ${invoice.invoiceNumber}${reason ? `: ${reason}` : '.'}`,
    {
      targetRole: 'OWNER',
      type: approved ? 'PAYMENT_APPROVED' : 'PAYMENT_REJECTED',
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      paymentId: invoice.razorpayPaymentId || null
    }
  );

  return enrichInvoice(db, updated);
}
function response(data) { return Promise.resolve({ data, status: 200, headers: {}, config: {} }); }
function fail(message, status = 400) {
  const error = new Error(message);
  error.response = { status, data: { message } };
  return Promise.reject(error);
}
function routeData(db, path) {
  const admin = path.startsWith('/admin/');
  const user = currentUser();
  if (admin && user?.role !== 'ADMIN') throw new Error('Administrator access required.');
  if (!user && !path.startsWith('/auth/')) throw new Error('Please sign in to continue.');
  const p = path.replace(/^\/admin/, '');
  if (p === '/vehicles') return admin || user?.role === 'SERVICE' ? db.vehicles : visible(db.vehicles);
  if (p === '/service-requests') return admin || user?.role === 'SERVICE' ? db.serviceRequests : visible(db.serviceRequests);
  if (p === '/appointments') return admin ? db.appointments : visible(db.appointments);
  if (p === '/owners') return db.users.filter(u => u.role === 'OWNER').map(({password, ...u}) => u);
  if (p === '/service-records') return admin || user?.role === 'SERVICE' ? db.serviceRecords : visible(db.serviceRecords);
  if (p === '/documents') return admin ? db.documents : visible(db.documents);
  if (p === '/test-drives') return admin ? db.testDrives : visible(db.testDrives);
  if (p === '/invoices' || p === '/billing/invoices') {
    const list = admin ? db.invoices : visible(db.invoices);
    return list.map(inv => enrichInvoice(db, inv)).sort((a, b) => Number(b.id) - Number(a.id));
  }
  if (p === '/billing/transactions' || p === '/transactions') {
    const list = admin ? (db.transactions || []) : visible(db.transactions || []);
    return [...list].sort((a, b) => Number(b.id) - Number(a.id));
  }
  if (p === '/notifications') {
    const list = admin
      ? db.notifications
      : db.notifications.filter(n => Number(n.ownerId) === Number(user.id) && n.targetRole !== 'ADMIN');
    return list.map(n => enrichNotification(db, n)).sort((a, b) => Number(b.id) - Number(a.id));
  }
  if (p === '/dashboard') return {
    owners: db.users.filter(u => u.role === 'OWNER').length,
    vehicles: db.vehicles.length,
    serviceRequests: db.serviceRequests.length,
    pendingRequests: db.serviceRequests.filter(r => r.status === 'PENDING').length,
    approvedRequests: db.serviceRequests.filter(r => r.status === 'APPROVED').length,
    upcomingAppointments: db.appointments.filter(a => !['CANCELLED','COMPLETED'].includes(a.status)).length,
    completedServices: db.serviceRequests.filter(r => r.status === 'COMPLETED').length
  };
  if (p === '/owners/me') return user;
  return null;
}
function parseId(path) { const m = path.match(/\/(\d+)(?:\/|$)/); return m ? Number(m[1]) : null; }

async function get(path, config = {}) {
  const db = readDb();
  if (path.endsWith('/download')) {
    const doc = db.documents.find(x => x.id === parseId(path));
    if (!doc || !own(doc)) return fail('Document not found.', 404);
    const raw = doc.dataUrl || '';
    const blob = await (await fetch(raw || 'data:application/octet-stream;base64,')).blob();
    return response(blob);
  }
  try {
    const data = routeData(db, path);
    if (data === null) return fail(`Unknown local data route: ${path}`, 404);
    return response(data);
  } catch (e) { return fail(e.message, 403); }
}
async function post(path, payload = {}) {
  const db = readDb();
  const user = currentUser();
  if (path === '/auth/login') {
    const email = String(payload.email || '').trim().toLowerCase();
    const account = db.users.find(u => u.email.toLowerCase() === email && u.password === payload.password);
    if (!account) return fail('Incorrect email or password.', 401);
    return response({ id: account.id, name: account.name, email: account.email, phone: account.phone, role: account.role, token: 'local-demo-session' });
  }
  if (path === '/auth/register') {
    if (db.users.filter(u => u.role === 'OWNER').length >= 10) return fail('The demo has 10 owner accounts. Use one of the demo logins.');
    const email = String(payload.email || '').trim().toLowerCase();
    if (db.users.some(u => u.email.toLowerCase() === email)) return fail('An account with this email already exists.');
    const account = { id: idFor(db.users), name: payload.name, email, password: payload.password, phone: payload.phone || '', role: 'OWNER' };
    db.users.push(account); writeDb(db);
    return response({ id: account.id, name: account.name, email: account.email, phone: account.phone, role: account.role, token: 'local-demo-session' });
  }
  if (path === '/auth/logout') return response({ success: true });
  if (!user) return fail('Please sign in to continue.', 401);

  if (path === '/vehicles') {
    const row = { ...payload, id: idFor(db.vehicles), ownerId: user.id };
    db.vehicles.push(row); writeDb(db); return response(row);
  }
  if (path === '/service-requests') {
    const row = { ...payload, vehicleId: Number(payload.vehicleId), id: idFor(db.serviceRequests), ownerId: user.id, status: 'PENDING', pickupDropStatus: payload.pickupDropRequired ? 'SCHEDULED' : null, createdAt: new Date().toISOString() };
    db.serviceRequests.push(row);
    notify(db, user.id, 'Service request submitted', `Your ${row.serviceType} request has been received.`);
    writeDb(db); return response(row);
  }
  if (path === '/appointments') {
    const row = { ...payload, vehicleId: Number(payload.vehicleId), id: idFor(db.appointments), ownerId: user.id, status: 'PENDING', createdAt: new Date().toISOString() };
    db.appointments.push(row); writeDb(db); return response(row);
  }
  if (path === '/test-drives') {
    const row = { ...payload, id: idFor(db.testDrives), ownerId: user.id, status: 'PENDING', createdAt: new Date().toISOString() };
    db.testDrives.push(row); writeDb(db); return response(row);
  }
  if (path === '/service-records/service') {
    const row = { ...payload, vehicleId: Number(payload.vehicleId), id: idFor(db.serviceRecords), createdAt: new Date().toISOString() };
    db.serviceRecords.push(row); writeDb(db); return response(row);
  }
  if (path === '/documents') {
    const file = payload instanceof FormData ? payload.get('file') : null;
    const vehicleId = Number(payload instanceof FormData ? payload.get('vehicleId') : payload.vehicleId);
    const documentType = payload instanceof FormData ? payload.get('documentType') : payload.documentType;
    const dataUrl = file ? await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsDataURL(file); }) : '';
    const row = { id: idFor(db.documents), ownerId: user.id, vehicleId, documentType, originalFilename: file?.name || 'document', dataUrl, createdAt: new Date().toISOString() };
    db.documents.push(row); writeDb(db); return response(row);
  }
  if (path === '/admin/billing/invoices') {
    if (user.role !== 'ADMIN') return fail('Administrator access required.', 403);
    const owner = db.users.find(u => Number(u.id) === Number(payload.ownerId));
    if (!owner) return fail('Selected owner was not found.');
    const nextId = idFor(db.invoices);
    const subtotal = (payload.items || []).reduce((sum, x) => sum + Number(x.quantity || 0) * Number(x.unitPrice || 0), 0);
    const cgst = Number(payload.cgstAmount || 0);
    const sgst = Number(payload.sgstAmount || 0);
    const igst = Number(payload.igstAmount || 0);
    const discount = Number(payload.discountAmount || 0);
    const totalAmount = Math.max(0, subtotal + cgst + sgst + igst - discount);
    const description = payload.items?.[0]?.description || payload.description || 'Automotive service';
    const row = {
      ...payload,
      id: nextId,
      invoiceNumber: `AS-${String(nextId).padStart(5, '0')}`,
      ownerName: owner.name,
      ownerEmail: owner.email,
      ownerPhone: owner.phone || '',
      description,
      subtotalAmount: subtotal,
      totalAmount,
      amountPaid: 0,
      status: 'UNPAID',
      paymentStatus: 'UNPAID',
      paymentMethod: 'RAZORPAY',
      createdAt: new Date().toISOString()
    };
    db.invoices.push(row);
    notify(
      db,
      row.ownerId,
      'New invoice generated',
      `Invoice ${row.invoiceNumber} (${description}) for Rs. ${totalAmount.toFixed(2)} is ready. Pay via Razorpay to mark as read; after Admin approves, your Paid PDF is unlocked.`,
      {
        targetRole: 'OWNER',
        type: 'INVOICE_GENERATED',
        invoiceId: row.id,
        invoiceNumber: row.invoiceNumber
      }
    );
    writeDb(db);
    return response(enrichInvoice(db, row));
  }
  if (path.includes('/billing/invoices/') && path.endsWith('/razorpay-order')) {
    const id = parseId(path);
    const invoice = db.invoices.find(x => Number(x.id) === Number(id) && own(x, user));
    if (!invoice) return fail('Invoice not found or access denied.', 404);
    const status = invoice.status || invoice.paymentStatus || 'UNPAID';
    if (status === 'PAID') return fail('Invoice is already paid.');
    const enriched = enrichInvoice(db, invoice);
    const amountPaise = Math.max(100, Math.round(Number(enriched.totalAmount || 0) * 100));
    const order = {
      orderId: `order_rzp_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      amount: amountPaise,
      amountInr: Number(enriched.totalAmount || 0),
      currency: 'INR',
      invoiceId: enriched.id,
      invoiceNumber: enriched.invoiceNumber,
      ownerName: enriched.ownerName,
      ownerEmail: enriched.ownerEmail,
      ownerPhone: enriched.ownerPhone,
      description: enriched.description
    };
    return response(order);
  }
  if (path.includes('/billing/invoices/') && path.endsWith('/razorpay-verify')) {
    const id = parseId(path);
    const invoice = db.invoices.find(x => Number(x.id) === Number(id) && own(x, user));
    if (!invoice) return fail('Invoice not found or access denied.', 404);
    if (payload.paymentSuccess === false) {
      return fail(payload.failureReason || 'Razorpay payment failed or was cancelled. Invoice remains unpaid.');
    }
    const status = invoice.status || invoice.paymentStatus || 'UNPAID';
    if (status === 'PAID') return fail('Invoice is already paid.');
    const result = completeInvoicePayment(db, invoice, user, {
      ...payload,
      gateway: 'RAZORPAY'
    });
    writeDb(db);
    return response(result);
  }
  if (path === '/admin/notifications') {
    if (user.role !== 'ADMIN') return fail('Administrator access required.', 403);
    const targets = payload.ownerId && payload.ownerId !== 'ALL'
      ? db.users.filter(u => u.id === Number(payload.ownerId))
      : db.users.filter(u => u.role === 'OWNER');
    targets.forEach(u => notify(
      db,
      u.id,
      payload.title || 'AutoSphere update',
      payload.message || 'You have a new notification.',
      { targetRole: 'OWNER', type: 'GENERAL' }
    ));
    writeDb(db);
    return response({ recipients: targets.length });
  }
  return fail(`Unknown local data route: ${path}`, 404);
}
async function put(path, payload = {}) {
  const db = readDb();
  const user = currentUser();
  const id = parseId(path);
  const update = (list, predicate, changes) => {
    const index = list.findIndex(x => x.id === id && predicate(x));
    if (index < 0) throw new Error('Record not found or access denied.');
    list[index] = { ...list[index], ...changes };
    return list[index];
  };
  try {
    let row;
    if (path.startsWith('/vehicles/')) row = update(db.vehicles, x => own(x), payload);
    else if (path.startsWith('/owners/me')) {
      const account = db.users.find(x => x.id === user.id); Object.assign(account, payload); row = account;
    } else if (path.includes('/pickup-drop-status')) {
      row = update(db.serviceRequests, x => own(x), { pickupDropStatus: payload.status });
      notify(db, row.ownerId, 'Pickup/drop update', `Your vehicle logistics status is ${String(payload.status).replaceAll('_',' ').toLowerCase()}.`);
    } else if (path.includes('/service-requests/') && path.includes('/status')) {
      row = update(db.serviceRequests, () => true, { status: payload.status });
      notify(db, row.ownerId, 'Service status update', `Your service request is now ${String(payload.status).replaceAll('_',' ').toLowerCase()}.`);
    } else if (path.startsWith('/admin/service-requests/')) {
      row = update(db.serviceRequests, () => true, payload);
      notify(db, row.ownerId, 'Service request update', `Your request is now ${String(payload.status || row.status).toLowerCase()}.`);
    } else if (path.startsWith('/service-requests/')) {
      row = update(db.serviceRequests, x => own(x), { status: 'CANCELLED' });
    } else if (path.startsWith('/appointments/')) row = update(db.appointments, x => own(x), { status: 'CANCELLED' });
    else if (path.startsWith('/test-drives/')) row = update(db.testDrives, x => own(x), { status: 'CANCELLED' });
    else if (path.startsWith('/admin/test-drives/')) row = update(db.testDrives, () => true, payload);
    else if (path.startsWith('/admin/billing/invoices/') && path.endsWith('/payment')) {
      if (user.role !== 'ADMIN') throw new Error('Administrator access required.');
      const invoice = db.invoices.find(x => Number(x.id) === Number(id));
      if (!invoice) throw new Error('Invoice not found.');
      const result = completeInvoicePayment(db, invoice, user, {
        ...payload,
        gateway: String(payload.paymentMethod || '').toUpperCase().includes('RAZORPAY') ? 'RAZORPAY' : 'MANUAL',
        autoApprove: payload.autoApprove ?? true
      });
      row = result.invoice;
    } else if (path.startsWith('/admin/billing/invoices/') && path.endsWith('/approve')) {
      if (user.role !== 'ADMIN') throw new Error('Administrator access required.');
      const invoice = db.invoices.find(x => Number(x.id) === Number(id));
      if (!invoice) throw new Error('Invoice not found.');
      const enriched = enrichInvoice(db, invoice);
      if (enriched.paymentStatus !== 'PAID') throw new Error('Cannot approve an unpaid invoice.');
      row = reviewInvoicePayment(db, invoice, user, true);
    } else if (path.startsWith('/admin/billing/invoices/') && path.endsWith('/reject')) {
      if (user.role !== 'ADMIN') throw new Error('Administrator access required.');
      const invoice = db.invoices.find(x => Number(x.id) === Number(id));
      if (!invoice) throw new Error('Invoice not found.');
      const enriched = enrichInvoice(db, invoice);
      if (enriched.paymentStatus !== 'PAID') throw new Error('Cannot reject an unpaid invoice.');
      row = reviewInvoicePayment(db, invoice, user, false, payload.reason || '');
    } else if ((path.startsWith('/notifications/') || path.startsWith('/admin/notifications/')) && path.endsWith('/read')) {
      const notification = db.notifications.find(x => Number(x.id) === Number(id) && own(x));
      if (!notification) throw new Error('Notification not found or access denied.');
      if (user.role !== 'ADMIN' && notification.type === 'INVOICE_GENERATED' && notification.invoiceId) {
        const linkedInvoice = db.invoices.find(inv => Number(inv.id) === Number(notification.invoiceId));
        const invStatus = linkedInvoice?.status || linkedInvoice?.paymentStatus || 'UNPAID';
        if (linkedInvoice && invStatus !== 'PAID') {
          throw new Error('Complete Razorpay payment for this invoice to mark this notification as read.');
        }
      }
      row = update(db.notifications, x => own(x), { read: true, readAt: new Date().toISOString() });
    } else return fail(`Unknown local data route: ${path}`, 404);
    writeDb(db); return response(row);
  } catch (e) { return fail(e.message, 404); }
}
async function del(path) {
  const db = readDb(); const id = parseId(path); const user = currentUser();
  const specs = [['/vehicles/', 'vehicles'], ['/documents/', 'documents']];
  const spec = specs.find(([prefix]) => path.startsWith(prefix));
  if (!spec) return fail(`Unknown local data route: ${path}`, 404);
  const [prefix, key] = spec;
  const before = db[key].length;
  db[key] = db[key].filter(x => !(x.id === id && own(x, user)));
  if (before === db[key].length) return fail('Record not found or access denied.', 404);
  writeDb(db); return response({ success: true });
}
const api = { get, post, put, delete: del };
export default api;
