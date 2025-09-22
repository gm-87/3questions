// Real-time Class Question Tracker
const fs = require('fs');
const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// ===== BASIC ADMIN PASS (optional) =====
// Set an environment variable ADMIN_PASS to gate the admin page.
const ADMIN_PASS = process.env.ADMIN_PASS || null; // e.g. ADMIN_PASS=secret

// ===== DEFAULT ROSTER =====
// First run, we seed from here; later we load from data.json
const DEFAULT_STUDENTS = [
  { first: 'Alice',  last: 'Anderson' },
  { first: 'Bob',    last: 'Baker'    },
  { first: 'Carla',  last: 'Cruz'     },
  { first: 'Diego',  last: 'Díaz'     }
];

// ===== PERSISTENCE =====
const DATA_FILE = path.join(__dirname, 'data.json');
function emptyState() {
  const students = {};
  DEFAULT_STUDENTS.forEach(s => {
    const key = `${s.first} ${s.last}`;
    students[key] = { first: s.first, last: s.last, asked: [false, false, false] };
  });
  return { students };
}

function loadState() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    return JSON.parse(raw);
  } catch {
    return emptyState();
  }
}

let state = loadState();
function saveState() {
  fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2));
}

function broadcast() {
  io.emit('state:update', state);
  saveState();
}

function ensureStudent(first, last) {
  const key = `${first} ${last}`;
  if (!state.students[key]) {
    state.students[key] = { first, last, asked: [false, false, false] };
  }
}

io.on('connection', socket => {
  // Send current state to new client
  socket.emit('state:update', state);

  // ===== Admin events =====
  socket.on('admin:toggle', ({ first, last, index }) => {
    const key = `${first} ${last}`;
    const s = state.students[key];
    if (!s || index < 0 || index > 2) return;
    // Toggle asked status: false (green) -> true (red) -> false ...
    s.asked[index] = !s.asked[index];
    broadcast();
  });

  socket.on('admin:reset_student', ({ first, last }) => {
    const key = `${first} ${last}`;
    if (!state.students[key]) return;
    state.students[key].asked = [false, false, false];
    broadcast();
  });

  socket.on('admin:reset_all', () => {
    Object.values(state.students).forEach(s => (s.asked = [false, false, false]));
    broadcast();
  });

  socket.on('admin:add_student', ({ first, last }) => {
    if (!first || !last) return;
    ensureStudent(first.trim(), last.trim());
    broadcast();
  });

  socket.on('admin:remove_student', ({ first, last }) => {
    const key = `${first} ${last}`;
    if (state.students[key]) {
      delete state.students[key];
      broadcast();
    }
  });
});

// Static files
app.use(express.static('public'));

// Routes
app.get('/public', (req, res) => res.sendFile(path.join(__dirname, 'public/public.html')));
app.get('/admin', (req, res) => {
  if (!ADMIN_PASS) return res.sendFile(path.join(__dirname, 'public/admin.html'));
  const key = req.query.key || '';
  if (key === ADMIN_PASS) return res.sendFile(path.join(__dirname, 'public/admin.html'));
  res.status(401).send(`<!doctype html><html><body style="font-family: sans-serif; background:#0b1020; color:#e6eaf2;">
    <div style="max-width:560px;margin:40px auto;padding:16px;border:1px solid #24306a;border-radius:12px;background:#11172e;">
      <h2>Admin access</h2>
      <p>Append <code>?key=YOUR_PASSWORD</code> to this URL.</p>
    </div>
  </body></html>`);
});

// Default route -> public
app.get('/', (req, res) => res.redirect('/public'));

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server on http://localhost:${PORT}`);
  console.log('Public:  /public');
  console.log('Admin:   /admin' + (ADMIN_PASS ? `?key=${ADMIN_PASS}` : ''));
});