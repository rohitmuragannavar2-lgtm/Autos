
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
  notifications: []
});

function readDb() {
  try {
    const saved = JSON.parse(localStorage.getItem(DB_KEY));
    if (saved && Array.isArray(saved.users)) {
      // Keep the supplied demo logins available even if older local data exists.
      const known = new Set(saved.users.map(u => u.email.toLowerCase()));
      saved.users = [...saved.users, ...demoUsers.filter(u => !known.has(u.email))];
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
function notify(db, ownerId, title, message) {
  db.notifications.push({ id: idFor(db.notifications), ownerId: Number(ownerId), title, message, read: false, createdAt: new Date().toISOString() });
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
  if (p === '/invoices' || p === '/billing/invoices') return admin ? db.invoices : visible(db.invoices);
  if (p === '/notifications') return admin ? db.notifications : db.notifications.filter(n => Number(n.ownerId) === Number(user.id));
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
    const row = { ...payload, id: idFor(db.invoices), invoiceNumber: `AS-${String(idFor(db.invoices)).padStart(5,'0')}`, status: 'UNPAID', amountPaid: 0, createdAt: new Date().toISOString() };
    row.totalAmount = (row.items || []).reduce((sum, x) => sum + Number(x.quantity || 0) * Number(x.unitPrice || 0), 0) + Number(row.cgstAmount || 0) + Number(row.sgstAmount || 0);
    db.invoices.push(row); notify(db, row.ownerId, 'New invoice', `Invoice ${row.invoiceNumber} has been generated.`); writeDb(db); return response(row);
  }
  if (path === '/admin/notifications') {
    if (user.role !== 'ADMIN') return fail('Administrator access required.', 403);
    const targets = payload.ownerId ? db.users.filter(u => u.id === Number(payload.ownerId)) : db.users.filter(u => u.role === 'OWNER');
    targets.forEach(u => notify(db, u.id, payload.title || 'AutoSphere update', payload.message || 'You have a new notification.'));
    writeDb(db); return response({ recipients: targets.length });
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
      row = update(db.invoices, () => true, { ...payload, status: 'PAID', amountPaid: payload.amountPaid, paidAt: new Date().toISOString() });
    } else if (path.startsWith('/notifications/') && path.endsWith('/read')) row = update(db.notifications, x => own(x), { read: true });
    else return fail(`Unknown local data route: ${path}`, 404);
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
