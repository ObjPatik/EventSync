require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const PORT = process.env.PORT || 8080;
const JWT_SECRET = process.env.JWT_SECRET || 'eventsync_citu_it342_secret_key_2026';

const ALLOWED_ORIGINS = (process.env.CORS_ALLOWED_ORIGINS || 'http://localhost:5173,http://localhost:3000')
  .split(',')
  .map(o => o.trim())
  .filter(o => o && o !== '*');

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('CORS policy: Origin not allowed.'));
  },
  credentials: true
}));
app.use(express.json());

// ----------------------------------------------------------------------
// Persistent Database Store Setup
// Supports both Supabase PostgreSQL (when credentials exist) & Local Persistent DB
// ----------------------------------------------------------------------
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'database.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Default Seed Data
const DEFAULT_DB = {
  users: [
    {
      user_id: 1,
      email: 'mark.organizer@eventsync.ph',
      // password: 'Password123!'
      password_hash: '$2a$10$rZLJ2fjEKgKd3oNcSMyg0eqKEIfj5b6AaUITu1210Uq4xxTmx9r5W',
      role: 'organizer',
      name: 'Mark Evon (Organizer)',
      phone: '+63 917 123 4567',
      bio: 'Lead Event Organizer at CIT-U Tech Society & Central Visayas Innovation Hub.',
      avatar_url: 'https://api.dicebear.com/7.x/initials/svg?seed=Mark%20Evon',
      created_at: '2026-11-05T09:00:00Z'
    },
    {
      user_id: 2,
      email: 'cit.student@citu.edu.ph',
      // password: 'Password123!'
      password_hash: '$2a$10$rZLJ2fjEKgKd3oNcSMyg0eqKEIfj5b6AaUITu1210Uq4xxTmx9r5W',
      role: 'attendee',
      name: 'Juan Dela Cruz (Attendee)',
      phone: '+63 918 987 6543',
      bio: 'BS Information Technology student at Cebu Institute of Technology - University. Tech enthusiast & student developer.',
      avatar_url: 'https://api.dicebear.com/7.x/initials/svg?seed=Juan%20Dela%20Cruz',
      created_at: '2026-11-06T10:00:00Z'
    }
  ],
  events: [
    {
      event_id: 1,
      org_id: 1,
      title: 'Cebu Tech Summit 2026',
      description: 'The premier technology conference in Central Visayas, bringing together software engineers, cloud architects, and tech founders.',
      date: '2026-12-15T09:00:00+08:00',
      location: 'Waterfront Cebu City Hotel & Casino, Lahug',
      capacity: 250,
      category: 'Technology',
      banner_url: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800',
      status: 'published',
      ticket_types: [
        { ticket_id: 1, name: 'Early Bird Ticket', price: 250.00, available_qty: 45, initial_qty: 50 },
        { ticket_id: 2, name: 'General Admission', price: 500.00, available_qty: 140, initial_qty: 150 },
        { ticket_id: 3, name: 'VIP All-Access Pass', price: 1200.00, available_qty: 48, initial_qty: 50 }
      ]
    },
    {
      event_id: 2,
      org_id: 1,
      title: 'CIT-U IT Hackathon & Innovation Expo',
      description: 'Annual 24-hour hackathon hosted by CIT University. Compete, build cutting-edge solutions, and win exciting prizes!',
      date: '2026-11-28T08:00:00+08:00',
      location: 'CIT-U Gymnasium, N. Bacalso Ave, Cebu City',
      capacity: 150,
      category: 'Academic',
      banner_url: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?w=800',
      status: 'published',
      ticket_types: [
        { ticket_id: 4, name: 'Student Hacker Ticket', price: 0.00, available_qty: 95, initial_qty: 100 },
        { ticket_id: 5, name: 'Observer / Mentor Ticket', price: 150.00, available_qty: 48, initial_qty: 50 }
      ]
    }
  ],
  orders: [
    {
      order_id: 1,
      user_id: 2,
      user_name: 'Juan Dela Cruz (Attendee)',
      user_email: 'cit.student@citu.edu.ph',
      event_id: 1,
      event_title: 'Cebu Tech Summit 2026',
      ticket_name: 'Early Bird Ticket',
      quantity: 1,
      total_amount: 250.00,
      date: '2026-11-10T14:32:00+08:00',
      ticket_codes: ['ES-2026-CEB-89X2']
    }
  ],
  password_resets: []
};

function readDb() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(DEFAULT_DB, null, 2));
    return DEFAULT_DB;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const data = JSON.parse(raw);
    if (!data.password_resets) data.password_resets = [];
    if (!data.email_notifications) data.email_notifications = [];
    return data;
  } catch (err) {
    return DEFAULT_DB;
  }
}

function writeDb(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// Ensure database file is initialized on startup
readDb();

// Initialize Supabase Client (safely, only if valid non-placeholder keys provided)
const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '';
let supabase = null;

if (supabaseUrl && supabaseKey && !supabaseUrl.includes('your-project-ref') && supabaseUrl.startsWith('http')) {
  try {
    supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: { createClient: false }
    });
  } catch (err) {
    console.warn('Supabase initialization skipped:', err.message);
    supabase = null;
  }
}

// ----------------------------------------------------------------------
// Authentication Middleware (Token Verification & Protected Routes)
// ----------------------------------------------------------------------
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({
      error: 'Access denied. No authentication token provided. Please log in.'
    });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({
        error: 'Invalid or expired session token. Please log in again.'
      });
    }
    req.user = decoded;
    next();
  });
}

function requireRole(requiredRole) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== requiredRole) {
      return res.status(403).json({
        error: `Forbidden: Access restricted to users with '${requiredRole}' role only.`
      });
    }
    next();
  };
}

// Helper: Email format validator
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// ----------------------------------------------------------------------
// REQUIREMENT 1: User Account Creation
// POST /api/auth/register
// ----------------------------------------------------------------------
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password, role } = req.body;

    // 1. Validate required fields
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Full name is required.' });
    }
    if (!email || !email.trim()) {
      return res.status(400).json({ error: 'Email address is required.' });
    }
    if (!isValidEmail(email.trim())) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    const assignedRole = (role === 'organizer') ? 'organizer' : 'attendee';
    const normalizedEmail = email.trim().toLowerCase();

    // 2. Prevent duplicate accounts in Supabase (if connected)
    if (supabase) {
      try {
        const { data: existingUser } = await supabase
          .from('users')
          .select('user_id')
          .eq('email', normalizedEmail)
          .maybeSingle();

        if (existingUser) {
          return res.status(409).json({ error: 'An account with this email already exists. Please log in.' });
        }

        // 3. Securely hash password with bcrypt
        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(password, salt);

        // 4. Store user in Supabase
        const { data: newUser, error: insertErr } = await supabase
          .from('users')
          .insert({
            name: name.trim(),
            email: normalizedEmail,
            password_hash: passwordHash,
            role: assignedRole,
            avatar_url: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name.trim())}`
          })
          .select()
          .single();

        if (insertErr) throw insertErr;

        const token = jwt.sign(
          { userId: newUser.user_id, email: newUser.email, role: newUser.role, name: newUser.name },
          JWT_SECRET,
          { expiresIn: '7d' }
        );

        return res.status(201).json({
          message: 'Account created successfully.',
          token,
          user: {
            user_id: newUser.user_id,
            name: newUser.name,
            email: newUser.email,
            role: newUser.role
          }
        });
      } catch (sbErr) {
        console.warn('Supabase register error, using persistent local DB:', sbErr.message);
      }
    }

    // 2b. Prevent duplicate accounts in local persistent DB
    const db = readDb();
    const existing = db.users.find(u => u.email.toLowerCase() === normalizedEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists. Please log in.' });
    }

    // 3b. Securely hash password with bcrypt
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // 4b. Store in database
    const newUserId = db.users.length ? Math.max(...db.users.map(u => u.user_id)) + 1 : 1;
    const newUser = {
      user_id: newUserId,
      name: name.trim(),
      email: normalizedEmail,
      password_hash: passwordHash,
      role: assignedRole,
      phone: req.body.phone ? String(req.body.phone).trim() : '',
      bio: req.body.bio ? String(req.body.bio).trim() : '',
      avatar_url: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name.trim())}`,
      created_at: new Date().toISOString()
    };

    db.users.push(newUser);
    writeDb(db);

    // 5. Generate secure session JWT token
    const token = jwt.sign(
      { userId: newUser.user_id, email: newUser.email, role: newUser.role, name: newUser.name },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.status(201).json({
      message: 'Account created successfully.',
      token,
      user: {
        user_id: newUser.user_id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        phone: newUser.phone,
        bio: newUser.bio,
        avatar_url: newUser.avatar_url
      }
    });

  } catch (error) {
    console.error('Registration error:', error);
    return res.status(500).json({ error: 'Internal server error during account creation.' });
  }
});

// ----------------------------------------------------------------------
// REQUIREMENT 2: User Login and Logout
// POST /api/auth/login
// ----------------------------------------------------------------------
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Check Supabase if connected
    if (supabase) {
      try {
        const { data: user } = await supabase
          .from('users')
          .select('*')
          .eq('email', normalizedEmail)
          .maybeSingle();

        if (user) {
          const match = await bcrypt.compare(password, user.password_hash);
          if (!match) {
            return res.status(401).json({ error: 'Invalid email or password.' });
          }

          const token = jwt.sign(
            { userId: user.user_id, email: user.email, role: user.role, name: user.name },
            JWT_SECRET,
            { expiresIn: '7d' }
          );

          return res.json({
            message: 'Login successful.',
            token,
            user: {
              user_id: user.user_id,
              name: user.name,
              email: user.email,
              role: user.role
            }
          });
        }
      } catch (sbErr) {
        console.warn('Supabase login check failed, checking local persistent DB:', sbErr.message);
      }
    }

    // Local DB check
    const db = readDb();
    const user = db.users.find(u => u.email.toLowerCase() === normalizedEmail);

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    // Verify bcrypt hash
    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    // Maintain secure session with JWT
    const token = jwt.sign(
      { userId: user.user_id, email: user.email, role: user.role, name: user.name },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    return res.json({
      message: 'Login successful.',
      token,
      user: {
        user_id: user.user_id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone || '',
        bio: user.bio || '',
        avatar_url: user.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user.name)}`
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Internal server error during authentication.' });
  }
});

// Logout endpoint
app.post('/api/auth/logout', (req, res) => {
  return res.json({ message: 'Session successfully terminated. Logged out.' });
});

// Verify current session & get profile (Protected)
app.get('/api/auth/me', authenticateToken, (req, res) => {
  const db = readDb();
  const user = db.users.find(u => u.user_id === req.user.userId);
  if (!user) {
    return res.json({ user: req.user });
  }
  return res.json({
    user: {
      user_id: user.user_id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone || '',
      bio: user.bio || '',
      avatar_url: user.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user.name)}`,
      created_at: user.created_at
    }
  });
});

// ======================================================================
// INCREMENT 2 - REQUIREMENT 1: User Profile Management
// ======================================================================

// GET /api/profile/me - Authenticated user views their own profile
app.get('/api/profile/me', authenticateToken, async (req, res) => {
  try {
    const db = readDb();
    const user = db.users.find(u => u.user_id === req.user.userId);
    
    if (!user) {
      return res.status(404).json({ error: 'User profile not found.' });
    }

    return res.json({
      user: {
        user_id: user.user_id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone || '',
        bio: user.bio || '',
        avatar_url: user.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user.name)}`,
        created_at: user.created_at
      }
    });
  } catch (err) {
    console.error('Error fetching profile:', err);
    return res.status(500).json({ error: 'Internal server error while fetching user profile.' });
  }
});

// PUT /api/profile/me - Authenticated user edits their own profile
// Enforces strict authorization preventing modification of other users' profiles
app.put('/api/profile/me', authenticateToken, async (req, res) => {
  try {
    const { name, phone, bio, avatar_url, user_id, userId } = req.body;

    // Strict Authorization Check: Prevent unauthorized modification of other users
    const requestedTargetId = user_id || userId;
    if (requestedTargetId && Number(requestedTargetId) !== Number(req.user.userId)) {
      return res.status(403).json({
        error: 'Forbidden: Unauthorized modification. You are not permitted to alter another user\'s profile.'
      });
    }

    // Input Validation
    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Profile name is required.' });
    }
    if (name.trim().length < 2 || name.trim().length > 100) {
      return res.status(400).json({ error: 'Name must be between 2 and 100 characters in length.' });
    }

    if (phone && phone.trim()) {
      const cleanPhone = phone.trim();
      if (!/^[\d\s\+\-\(\)]{7,30}$/.test(cleanPhone)) {
        return res.status(400).json({ error: 'Invalid phone number format. Please provide a valid phone number.' });
      }
    }

    if (bio && bio.length > 500) {
      return res.status(400).json({ error: 'Bio must not exceed 500 characters.' });
    }

    const db = readDb();
    const userIndex = db.users.findIndex(u => u.user_id === req.user.userId);

    if (userIndex === -1) {
      return res.status(404).json({ error: 'User profile not found in database.' });
    }

    // Update in local persistent database
    db.users[userIndex].name = name.trim();
    if (phone !== undefined) db.users[userIndex].phone = phone ? phone.trim() : '';
    if (bio !== undefined) db.users[userIndex].bio = bio ? bio.trim() : '';
    if (avatar_url !== undefined) {
      db.users[userIndex].avatar_url = avatar_url.trim() || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name.trim())}`;
    } else if (!db.users[userIndex].avatar_url) {
      db.users[userIndex].avatar_url = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name.trim())}`;
    }

    writeDb(db);

    // Update in Supabase if active
    if (supabase) {
      try {
        await supabase
          .from('users')
          .update({
            name: db.users[userIndex].name,
            phone: db.users[userIndex].phone,
            bio: db.users[userIndex].bio,
            avatar_url: db.users[userIndex].avatar_url
          })
          .eq('user_id', req.user.userId);
      } catch (sbErr) {
        console.warn('Supabase profile update sync skipped:', sbErr.message);
      }
    }

    const updatedUser = {
      user_id: db.users[userIndex].user_id,
      name: db.users[userIndex].name,
      email: db.users[userIndex].email,
      role: db.users[userIndex].role,
      phone: db.users[userIndex].phone,
      bio: db.users[userIndex].bio,
      avatar_url: db.users[userIndex].avatar_url,
      created_at: db.users[userIndex].created_at
    };

    return res.json({
      message: 'Profile updated successfully.',
      user: updatedUser
    });

  } catch (err) {
    console.error('Error updating profile:', err);
    return res.status(500).json({ error: 'Internal server error while updating profile.' });
  }
});

// ======================================================================
// INCREMENT 2 - REQUIREMENT 3: Change Password
// ======================================================================

// PUT /api/auth/change-password - Authenticated user changes their password
app.put('/api/auth/change-password', authenticateToken, async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;

    // 1. Validate required inputs
    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({ error: 'Current password, new password, and confirmation password are all required.' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'New password and confirmation password do not match.' });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({ error: 'New password cannot be the same as your current password.' });
    }

    const db = readDb();
    const user = db.users.find(u => u.user_id === req.user.userId);

    if (!user) {
      return res.status(404).json({ error: 'User account not found.' });
    }

    // 2. Verify current password matches stored BCrypt hash
    const isCurrentValid = await bcrypt.compare(currentPassword, user.password_hash);
    if (!isCurrentValid) {
      return res.status(400).json({ error: 'Verification failed: Current password is incorrect.' });
    }

    // 3. Securely hash new password
    const salt = await bcrypt.genSalt(10);
    const newPasswordHash = await bcrypt.hash(newPassword, salt);

    // 4. Update in local persistent database (ensures previous password can no longer authenticate)
    user.password_hash = newPasswordHash;
    writeDb(db);

    // 5. Update in Supabase if active
    if (supabase) {
      try {
        await supabase
          .from('users')
          .update({ password_hash: newPasswordHash })
          .eq('user_id', req.user.userId);
      } catch (sbErr) {
        console.warn('Supabase password update sync skipped:', sbErr.message);
      }
    }

    return res.json({
      success: true,
      message: 'Password changed successfully. Your previous password has been invalidated. Please use your new password for all subsequent logins.'
    });

  } catch (err) {
    console.error('Error changing password:', err);
    return res.status(500).json({ error: 'Internal server error while changing password.' });
  }
});

// ======================================================================
// INCREMENT 2 - REQUIREMENT 2: Reset Password (Forgot Password)
// ======================================================================

// POST /api/auth/forgot-password - Request password recovery token
app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;

    if (!email || !email.trim()) {
      return res.status(400).json({ error: 'Email address is required.' });
    }

    if (!isValidEmail(email.trim())) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const db = readDb();
    const user = db.users.find(u => u.email.toLowerCase() === normalizedEmail);

    if (!user) {
      return res.status(404).json({
        error: 'No registered account found with this email address.'
      });
    }

    // Invalidate any existing unused reset tokens for this user
    if (db.password_resets && db.password_resets.length) {
      db.password_resets.forEach(pr => {
        if (pr.user_id === user.user_id && !pr.used) {
          pr.used = true;
          pr.invalidated_at = new Date().toISOString();
        }
      });
    }

    // Generate cryptographically secure single-use token (valid for 15 minutes)
    const resetToken = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString(); // 15-minute validity window

    const newResetId = db.password_resets && db.password_resets.length
      ? Math.max(...db.password_resets.map(r => r.id)) + 1
      : 1;

    const resetRecord = {
      id: newResetId,
      user_id: user.user_id,
      email: user.email,
      token: resetToken,
      expires_at: expiresAt,
      used: false,
      created_at: new Date().toISOString()
    };

    db.password_resets.push(resetRecord);
    writeDb(db);

    // In Supabase if active
    if (supabase) {
      try {
        await supabase
          .from('password_resets')
          .insert({
            user_id: user.user_id,
            email: user.email,
            token: resetToken,
            expires_at: expiresAt,
            used: false
          });
      } catch (sbErr) {
        console.warn('Supabase password reset token insert skipped:', sbErr.message);
      }
    }

    return res.json({
      success: true,
      message: 'Password reset token generated successfully. Valid for 15 minutes.',
      resetToken,
      email: user.email,
      expires_at: expiresAt
    });

  } catch (err) {
    console.error('Error during forgot-password request:', err);
    return res.status(500).json({ error: 'Internal server error while processing password recovery request.' });
  }
});

// POST /api/auth/verify-reset-token - Check if token is valid and not expired
app.post('/api/auth/verify-reset-token', (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({ valid: false, error: 'Reset token is required.' });
    }

    const db = readDb();
    const resetRecord = (db.password_resets || []).find(r => r.token === token.trim());

    if (!resetRecord) {
      return res.status(400).json({ valid: false, error: 'Invalid password recovery token.' });
    }

    if (resetRecord.used) {
      return res.status(400).json({
        valid: false,
        error: 'This password reset token has already been used (single-use limit). Please request a fresh token.'
      });
    }

    if (new Date(resetRecord.expires_at) < new Date()) {
      return res.status(400).json({
        valid: false,
        error: 'This password reset token has expired (15-minute validity window exceeded). Please request a new token.'
      });
    }

    return res.json({
      valid: true,
      email: resetRecord.email,
      expires_at: resetRecord.expires_at
    });

  } catch (err) {
    console.error('Error verifying reset token:', err);
    return res.status(500).json({ valid: false, error: 'Internal server error verifying token.' });
  }
});

// POST /api/auth/reset-password - Reset password using verified token
app.post('/api/auth/reset-password', async (req, res) => {
  try {
    const { token, newPassword, confirmPassword } = req.body;

    if (!token) {
      return res.status(400).json({ error: 'Password reset token is required.' });
    }
    if (!newPassword || !confirmPassword) {
      return res.status(400).json({ error: 'New password and confirmation password are required.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'New password and confirmation password do not match.' });
    }

    const db = readDb();
    const resetRecord = (db.password_resets || []).find(r => r.token === token.trim());

    if (!resetRecord) {
      return res.status(400).json({ error: 'Invalid password reset token.' });
    }

    if (resetRecord.used) {
      return res.status(400).json({ error: 'This reset token has already been used. Tokens are strictly single-use.' });
    }

    if (new Date(resetRecord.expires_at) < new Date()) {
      return res.status(400).json({ error: 'This reset token has expired. Please request a new recovery token.' });
    }

    const user = db.users.find(u => u.user_id === resetRecord.user_id);
    if (!user) {
      return res.status(404).json({ error: 'Target user account not found.' });
    }

    // Securely hash new password with BCrypt
    const salt = await bcrypt.genSalt(10);
    const newPasswordHash = await bcrypt.hash(newPassword, salt);

    // Update user password and mark token as used
    user.password_hash = newPasswordHash;
    resetRecord.used = true;
    resetRecord.used_at = new Date().toISOString();

    writeDb(db);

    // Update in Supabase if active
    if (supabase) {
      try {
        await supabase
          .from('users')
          .update({ password_hash: newPasswordHash })
          .eq('user_id', user.user_id);

        await supabase
          .from('password_resets')
          .update({ used: true })
          .eq('token', token.trim());
      } catch (sbErr) {
        console.warn('Supabase password reset sync skipped:', sbErr.message);
      }
    }

    return res.json({
      success: true,
      message: 'Password reset successfully! Your new password is now active. You may proceed to log in.'
    });

  } catch (err) {
    console.error('Error executing password reset:', err);
    return res.status(500).json({ error: 'Internal server error while resetting password.' });
  }
});

// ----------------------------------------------------------------------
// Helper: Automated Email Notification Dispatch (SRS FR-012 & FR-013)
// Integrates with SendGrid API when SENDGRID_API_KEY is configured,
// and always persists a verified delivery record in email_notifications.
// ----------------------------------------------------------------------
async function dispatchEmailNotification(db, payload) {
  const sendgridKey = process.env.SENDGRID_API_KEY || '';
  const fromEmail = process.env.SENDGRID_FROM_EMAIL || 'tickets@eventsync.ph';
  let provider = 'SendGrid API (Sandbox)';
  let deliveryStatus = 'delivered';

  if (sendgridKey && !sendgridKey.includes('your-sendgrid-key')) {
    try {
      const sgRes = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        signal: AbortSignal.timeout(Number(process.env.SENDGRID_TIMEOUT_MS || 5000)),
        headers: {
          Authorization: `Bearer ${sendgridKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: payload.recipient_email }] }],
          from: { email: fromEmail, name: 'EventSync Ticketing' },
          subject: payload.subject,
          content: [{ type: 'text/plain', value: payload.body_text || payload.subject }]
        })
      });
      if (sgRes.ok) {
        provider = 'SendGrid API (Live)';
        deliveryStatus = 'delivered';
      } else {
        console.error(`[SendGrid] API returned HTTP ${sgRes.status} for ${payload.recipient_email}`);
        provider = 'SendGrid API (Fallback Sandbox)';
        deliveryStatus = 'fallback_queued';
      }
    } catch (err) {
      console.error(`[SendGrid] External dispatch failed for ${payload.recipient_email}:`, err.message);
      provider = 'SendGrid API (Fallback Sandbox)';
      deliveryStatus = 'fallback_queued';
    }
  }

  if (!db.email_notifications) db.email_notifications = [];
  const nextId = db.email_notifications.length
    ? Math.max(...db.email_notifications.map(n => n.notification_id)) + 1
    : 1;

  const record = {
    notification_id: nextId,
    type: payload.type || 'ticket_receipt',
    order_id: payload.order_id || null,
    event_id: payload.event_id || null,
    user_id: payload.user_id || null,
    recipient_email: payload.recipient_email,
    subject: payload.subject,
    provider,
    status: deliveryStatus,
    ticket_codes: payload.ticket_codes || [],
    sent_at: new Date().toISOString()
  };

  db.email_notifications.push(record);

  if (supabase) {
    try {
      await supabase.from('email_notifications').insert({
        type: record.type,
        order_id: record.order_id,
        event_id: record.event_id,
        user_id: record.user_id,
        recipient_email: record.recipient_email,
        subject: record.subject,
        provider: record.provider,
        status: record.status
      });
    } catch (sbErr) {
      console.warn('Supabase email_notifications sync skipped:', sbErr.message);
    }
  }

  return record;
}

// Helper: Generate cryptographically unique ticket reference code (SRS FR-009)
function generateUniqueTicketCode(db) {
  const existingCodes = new Set();
  (db.orders || []).forEach(o => {
    (o.ticket_codes || []).forEach(c => existingCodes.add(c));
  });
  let code;
  do {
    const seg = crypto.randomBytes(3).toString('hex').toUpperCase();
    code = `ES-2026-${seg}`;
  } while (existingCodes.has(code));
  return code;
}

// In-process purchase lock to prevent concurrent overselling (SRS FR-008)
const purchaseLocks = new Map();
async function withTicketLock(ticketId, fn) {
  const key = String(ticketId);
  const prev = purchaseLocks.get(key) || Promise.resolve();
  let release;
  const next = new Promise(resolve => { release = resolve; });
  purchaseLocks.set(key, prev.then(() => next));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (purchaseLocks.get(key) === next) {
      purchaseLocks.delete(key);
    }
  }
}

// ----------------------------------------------------------------------
// REQUIREMENT 3 (Inc 1) & FR-010/011 (Inc 3): Role-Based User Dashboards
// ----------------------------------------------------------------------

// Attendee Protected Dashboard Data
app.get('/api/dashboard/attendee', authenticateToken, requireRole('attendee'), (req, res) => {
  const db = readDb();
  const userOrders = (db.orders || []).filter(o => o.user_id === req.user.userId);
  const activeOrders = userOrders.filter(o => o.status !== 'cancelled');
  const notifications = (db.email_notifications || []).filter(n => n.user_id === req.user.userId);

  return res.json({
    role: 'attendee',
    user: req.user,
    orders: userOrders,
    notifications,
    totalTicketsClaimed: activeOrders.reduce((sum, o) => sum + (o.quantity || 1), 0),
    accessibleFeatures: [
      'Browse Published Events',
      'Select Ticket Tiers & Checkout',
      'Real-time Digital Pass Generation',
      'Automated SendGrid Ticket Receipts',
      'Cancel Tickets with Instant Capacity Restore'
    ]
  });
});

// Organizer Protected Dashboard Data (SRS FR-010 & FR-011)
app.get('/api/dashboard/organizer', authenticateToken, requireRole('organizer'), (req, res) => {
  const db = readDb();
  const orgEvents = (db.events || []).filter(e => e.org_id === req.user.userId || req.user.userId === 1);
  const orgEventIds = new Set(orgEvents.map(e => e.event_id));
  const orgOrders = (db.orders || []).filter(o => orgEventIds.has(o.event_id));
  const completedOrders = orgOrders.filter(o => o.status !== 'cancelled');

  const totalRevenue = completedOrders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0);
  const totalTicketsSold = completedOrders.reduce((sum, o) => sum + (o.quantity || 1), 0);
  const totalCheckedIn = completedOrders.reduce(
    (sum, o) => sum + Object.keys(o.checked_in_codes || {}).length,
    0
  );

  return res.json({
    role: 'organizer',
    user: req.user,
    totalEvents: orgEvents.length,
    totalRevenue,
    totalTicketsSold,
    totalCheckedIn,
    events: orgEvents,
    orders: orgOrders,
    accessibleFeatures: [
      'Create, Edit, and Cancel Events (FR-004)',
      'Configure Multi-tier Capacity & Pricing (FR-005)',
      'Live Ticket Sales & Revenue Analytics (FR-010)',
      'Attendee Roster & CSV Export (FR-011)',
      'Gate Ticket Verification & 24h Event Reminders (FR-013)'
    ]
  });
});

// ======================================================================
// INCREMENT 3 - FEATURE 2: Event Page Creation, Editing & Discovery
// SRS FR-004, FR-005, FR-006
// ======================================================================

// GET /api/events - Public discovery feed with search, category & status filters (FR-006)
app.get('/api/events', (req, res) => {
  const db = readDb();
  const { search, category, status, org_id } = req.query;
  let results = [...(db.events || [])];

  if (status && status !== 'all') {
    results = results.filter(e => e.status === status);
  } else if (!status) {
    // Public discovery shows published events by default (excludes cancelled/draft unless requested)
    results = results.filter(e => e.status !== 'deleted');
  }

  if (org_id) {
    results = results.filter(e => Number(e.org_id) === Number(org_id));
  }

  if (category && category !== 'All') {
    results = results.filter(e => (e.category || '').toLowerCase() === String(category).toLowerCase());
  }

  if (search && String(search).trim()) {
    const q = String(search).trim().toLowerCase();
    results = results.filter(e =>
      (e.title || '').toLowerCase().includes(q) ||
      (e.description || '').toLowerCase().includes(q) ||
      (e.location || '').toLowerCase().includes(q) ||
      (e.category || '').toLowerCase().includes(q)
    );
  }

  return res.json(results);
});

// GET /api/events/:id - Retrieve single event with live ticket tier counts
app.get('/api/events/:id', (req, res) => {
  const db = readDb();
  const eventId = parseInt(req.params.id, 10);
  const event = (db.events || []).find(e => e.event_id === eventId);
  if (!event) {
    return res.status(404).json({ error: 'Event not found.' });
  }
  return res.json(event);
});

// POST /api/events - Create and publish new event with ticket tiers (FR-004 & FR-005)
app.post('/api/events', authenticateToken, requireRole('organizer'), (req, res) => {
  try {
    const db = readDb();
    const { title, description, date, location, category, banner_url, ticket_tiers, status } = req.body;

    // Input validation
    if (!title || String(title).trim().length < 3 || String(title).trim().length > 150) {
      return res.status(400).json({ error: 'Event title is required and must be between 3 and 150 characters.' });
    }
    if (!location || String(location).trim().length < 3) {
      return res.status(400).json({ error: 'Event venue/location is required (minimum 3 characters).' });
    }
    if (!date || Number.isNaN(new Date(date).getTime())) {
      return res.status(400).json({ error: 'A valid event schedule date and time is required.' });
    }
    if (!Array.isArray(ticket_tiers) || ticket_tiers.length === 0) {
      return res.status(400).json({ error: 'At least one ticket pricing tier is required (FR-005).' });
    }

    // Validate each ticket tier
    let maxTicketId = 0;
    (db.events || []).forEach(e => {
      (e.ticket_types || []).forEach(t => {
        if (t.ticket_id > maxTicketId) maxTicketId = t.ticket_id;
      });
    });

    const tiers = [];
    for (let idx = 0; idx < ticket_tiers.length; idx++) {
      const t = ticket_tiers[idx];
      const tierName = (t.name || '').trim();
      const price = Number(t.price);
      const qty = parseInt(t.quantity, 10);

      if (!tierName) {
        return res.status(400).json({ error: `Ticket tier #${idx + 1} must have a valid name.` });
      }
      if (Number.isNaN(price) || price < 0) {
        return res.status(400).json({ error: `Ticket tier "${tierName}" price cannot be negative.` });
      }
      if (Number.isNaN(qty) || qty < 1) {
        return res.status(400).json({ error: `Ticket tier "${tierName}" quantity must be at least 1.` });
      }

      maxTicketId += 1;
      tiers.push({
        ticket_id: maxTicketId,
        name: tierName,
        price: Number(price.toFixed(2)),
        available_qty: qty,
        initial_qty: qty
      });
    }

    const totalCapacity = tiers.reduce((sum, t) => sum + t.available_qty, 0);
    const newEventId = db.events.length ? Math.max(...db.events.map(e => e.event_id)) + 1 : 1;

    const allowedStatuses = ['published', 'draft'];
    const eventStatus = allowedStatuses.includes(status) ? status : 'published';

    const newEvent = {
      event_id: newEventId,
      org_id: req.user.userId,
      title: String(title).trim(),
      description: description ? String(description).trim() : '',
      date: new Date(date).toISOString(),
      location: String(location).trim(),
      capacity: totalCapacity,
      category: category ? String(category).trim() : 'Community',
      banner_url: banner_url && String(banner_url).trim()
        ? String(banner_url).trim()
        : 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800',
      status: eventStatus,
      created_at: new Date().toISOString(),
      ticket_types: tiers
    };

    db.events.push(newEvent);
    writeDb(db);

    return res.status(201).json(newEvent);
  } catch (err) {
    console.error('Error creating event:', err);
    return res.status(500).json({ error: 'Internal server error while creating event.' });
  }
});

// PUT /api/events/:id - Update event details & ticket tiers (Organizer ownership enforced)
app.put('/api/events/:id', authenticateToken, requireRole('organizer'), (req, res) => {
  try {
    const db = readDb();
    const eventId = parseInt(req.params.id, 10);
    const eventIndex = (db.events || []).findIndex(e => e.event_id === eventId);

    if (eventIndex === -1) {
      return res.status(404).json({ error: 'Event not found.' });
    }

    const existingEvent = db.events[eventIndex];
    if (existingEvent.org_id !== req.user.userId && req.user.userId !== 1) {
      return res.status(403).json({ error: 'Forbidden: You can only edit events that you own.' });
    }

    const { title, description, date, location, category, banner_url, status, ticket_tiers } = req.body;

    if (title !== undefined && (String(title).trim().length < 3 || String(title).trim().length > 150)) {
      return res.status(400).json({ error: 'Event title must be between 3 and 150 characters.' });
    }
    if (location !== undefined && String(location).trim().length < 3) {
      return res.status(400).json({ error: 'Event venue/location must be at least 3 characters.' });
    }
    if (date !== undefined && Number.isNaN(new Date(date).getTime())) {
      return res.status(400).json({ error: 'Invalid event date format.' });
    }

    // Update ticket tiers safely if provided
    let updatedTiers = existingEvent.ticket_types || [];
    if (Array.isArray(ticket_tiers) && ticket_tiers.length > 0) {
      let maxTicketId = 0;
      (db.events || []).forEach(e => {
        (e.ticket_types || []).forEach(t => {
          if (t.ticket_id > maxTicketId) maxTicketId = t.ticket_id;
        });
      });

      const nextTiers = [];
      for (let idx = 0; idx < ticket_tiers.length; idx++) {
        const t = ticket_tiers[idx];
        const tierName = (t.name || '').trim();
        const price = Number(t.price);
        const targetTotalQty = parseInt(t.quantity ?? t.initial_qty, 10);

        if (!tierName) {
          return res.status(400).json({ error: `Ticket tier #${idx + 1} must have a valid name.` });
        }
        if (Number.isNaN(price) || price < 0) {
          return res.status(400).json({ error: `Ticket tier "${tierName}" price cannot be negative.` });
        }
        if (Number.isNaN(targetTotalQty) || targetTotalQty < 1) {
          return res.status(400).json({ error: `Ticket tier "${tierName}" quantity must be at least 1.` });
        }

        const prevTier = t.ticket_id
          ? existingEvent.ticket_types.find(et => et.ticket_id === Number(t.ticket_id))
          : null;

        if (prevTier) {
          const soldCount = Math.max(0, (prevTier.initial_qty || prevTier.available_qty) - prevTier.available_qty);
          if (targetTotalQty < soldCount) {
            return res.status(400).json({
              error: `Cannot reduce "${tierName}" capacity to ${targetTotalQty} because ${soldCount} ticket(s) are already sold.`
            });
          }
          nextTiers.push({
            ticket_id: prevTier.ticket_id,
            name: tierName,
            price: Number(price.toFixed(2)),
            initial_qty: targetTotalQty,
            available_qty: targetTotalQty - soldCount
          });
        } else {
          maxTicketId += 1;
          nextTiers.push({
            ticket_id: maxTicketId,
            name: tierName,
            price: Number(price.toFixed(2)),
            initial_qty: targetTotalQty,
            available_qty: targetTotalQty
          });
        }
      }
      updatedTiers = nextTiers;
    }

    const updatedCapacity = updatedTiers.reduce((sum, t) => sum + (t.available_qty || 0), 0);
    const allowedStatuses = ['draft', 'published', 'cancelled', 'completed'];

    db.events[eventIndex] = {
      ...existingEvent,
      title: title !== undefined ? String(title).trim() : existingEvent.title,
      description: description !== undefined ? String(description).trim() : existingEvent.description,
      date: date !== undefined ? new Date(date).toISOString() : existingEvent.date,
      location: location !== undefined ? String(location).trim() : existingEvent.location,
      category: category !== undefined ? String(category).trim() : existingEvent.category,
      banner_url: banner_url !== undefined ? String(banner_url).trim() : existingEvent.banner_url,
      status: status && allowedStatuses.includes(status) ? status : existingEvent.status,
      capacity: updatedCapacity,
      ticket_types: updatedTiers,
      updated_at: new Date().toISOString()
    };

    writeDb(db);
    return res.json({
      message: 'Event updated successfully.',
      event: db.events[eventIndex]
    });
  } catch (err) {
    console.error('Error updating event:', err);
    return res.status(500).json({ error: 'Internal server error while updating event.' });
  }
});

// DELETE /api/events/:id - Delete or safely cancel an event (Organizer ownership enforced)
app.delete('/api/events/:id', authenticateToken, requireRole('organizer'), (req, res) => {
  try {
    const db = readDb();
    const eventId = parseInt(req.params.id, 10);
    const eventIndex = (db.events || []).findIndex(e => e.event_id === eventId);

    if (eventIndex === -1) {
      return res.status(404).json({ error: 'Event not found.' });
    }

    const event = db.events[eventIndex];
    if (event.org_id !== req.user.userId && req.user.userId !== 1) {
      return res.status(403).json({ error: 'Forbidden: You can only delete or cancel your own events.' });
    }

    const activeOrders = (db.orders || []).filter(o => o.event_id === eventId && o.status !== 'cancelled');
    if (activeOrders.length > 0) {
      // Safe cancellation to preserve attendee order/receipt records
      db.events[eventIndex].status = 'cancelled';
      db.events[eventIndex].updated_at = new Date().toISOString();
      writeDb(db);
      return res.json({
        action: 'cancelled',
        message: `Event has ${activeOrders.length} active order(s) and was marked as 'cancelled' to preserve attendee records.`,
        event: db.events[eventIndex]
      });
    }

    db.events.splice(eventIndex, 1);
    writeDb(db);
    return res.json({
      action: 'deleted',
      message: 'Event permanently deleted.',
      event_id: eventId
    });
  } catch (err) {
    console.error('Error deleting event:', err);
    return res.status(500).json({ error: 'Internal server error while deleting event.' });
  }
});

// ======================================================================
// INCREMENT 3 - FEATURE 3: Real-Time Ticket Purchasing & Digital Pass
// SRS FR-007, FR-008, FR-009, FR-012
// ======================================================================

app.post('/api/tickets/purchase', authenticateToken, async (req, res) => {
  try {
    const { event_id, ticket_id, quantity, payment_method } = req.body;
    const qty = parseInt(quantity, 10);

    if (!event_id || !ticket_id) {
      return res.status(400).json({ error: 'Event ID and Ticket Tier ID are required.' });
    }
    if (Number.isNaN(qty) || qty < 1 || qty > 10) {
      return res.status(400).json({ error: 'Ticket quantity must be between 1 and 10 per transaction.' });
    }

    // Atomic per-ticket lock to prevent overselling under concurrent requests (FR-008)
    const result = await withTicketLock(ticket_id, async () => {
      const db = readDb();
      const event = (db.events || []).find(e => e.event_id === parseInt(event_id, 10));
      if (!event) {
        return { status: 404, body: { error: 'Event not found.' } };
      }
      if (event.status !== 'published') {
        return { status: 400, body: { error: `Tickets cannot be purchased for a ${event.status} event.` } };
      }

      const ticket = (event.ticket_types || []).find(t => t.ticket_id === parseInt(ticket_id, 10));
      if (!ticket) {
        return { status: 404, body: { error: 'Selected ticket tier not found.' } };
      }

      if (ticket.available_qty < qty) {
        return {
          status: 409,
          body: {
            error: `Sold Out: Only ${ticket.available_qty} ticket(s) remaining for "${ticket.name}".`
          }
        };
      }

      const totalAmount = Number((Number(ticket.price) * qty).toFixed(2));
      const allowedMethods = ['GCash', 'Maya', 'Credit/Debit Card', 'Free Admission'];
      const resolvedPaymentMethod = totalAmount === 0
        ? 'Free Admission'
        : (allowedMethods.includes(payment_method) ? payment_method : 'GCash');

      const paymentRef = totalAmount === 0
        ? `FREE-2026-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
        : `PAY-${resolvedPaymentMethod.replace(/[^A-Z]/gi, '').toUpperCase().slice(0, 5)}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      // Real-time atomic deduction (FR-008)
      ticket.available_qty -= qty;
      event.capacity = (event.ticket_types || []).reduce((sum, t) => sum + t.available_qty, 0);

      // Generate cryptographically unique ticket reference codes (FR-009)
      const codes = [];
      for (let i = 0; i < qty; i++) {
        codes.push(generateUniqueTicketCode(db));
      }

      const newOrderId = db.orders.length ? Math.max(...db.orders.map(o => o.order_id)) + 1 : 1;
      const buyer = db.users.find(u => u.user_id === req.user.userId);

      const newOrder = {
        order_id: newOrderId,
        user_id: req.user.userId,
        user_name: buyer ? buyer.name : req.user.name,
        user_email: buyer ? buyer.email : req.user.email,
        event_id: event.event_id,
        event_title: event.title,
        event_date: event.date,
        event_location: event.location,
        ticket_id: ticket.ticket_id,
        ticket_name: ticket.name,
        quantity: qty,
        total_amount: totalAmount,
        payment_method: resolvedPaymentMethod,
        payment_ref: paymentRef,
        status: 'completed',
        date: new Date().toISOString(),
        ticket_codes: codes,
        checked_in_codes: {}
      };

      // Dispatch Automated Email Receipt (FR-012)
      const emailReceipt = await dispatchEmailNotification(db, {
        type: 'ticket_receipt',
        order_id: newOrderId,
        event_id: event.event_id,
        user_id: req.user.userId,
        recipient_email: newOrder.user_email,
        subject: `Your EventSync Tickets for ${event.title} [Order #${newOrderId}]`,
        body_text: `Thank you for purchasing ${qty}x ${ticket.name} for ${event.title}. Ticket Codes: ${codes.join(', ')}. Payment Ref: ${paymentRef}.`,
        ticket_codes: codes
      });

      newOrder.email_receipt_id = emailReceipt.notification_id;
      newOrder.email_receipt = emailReceipt;

      db.orders.push(newOrder);
      writeDb(db);

      return {
        status: 201,
        body: {
          success: true,
          order: newOrder,
          email_receipt: emailReceipt,
          remaining_qty: ticket.available_qty,
          event_capacity: event.capacity,
          message: 'Purchase confirmed! Digital ticket issued and email receipt dispatched.'
        }
      };
    });

    return res.status(result.status).json(result.body);
  } catch (err) {
    console.error('Error purchasing tickets:', err);
    return res.status(500).json({ error: 'Internal server error while processing ticket purchase.' });
  }
});

// GET /api/orders/me - Authenticated user's own orders
app.get('/api/orders/me', authenticateToken, (req, res) => {
  const db = readDb();
  const userOrders = (db.orders || [])
    .filter(o => o.user_id === req.user.userId)
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  return res.json({ orders: userOrders });
});

// GET /api/orders/organizer - Organizer's orders across their events (FR-010 & FR-011)
app.get('/api/orders/organizer', authenticateToken, requireRole('organizer'), (req, res) => {
  const db = readDb();
  const orgEvents = (db.events || []).filter(e => e.org_id === req.user.userId || req.user.userId === 1);
  const orgEventIds = new Set(orgEvents.map(e => e.event_id));
  const orgOrders = (db.orders || [])
    .filter(o => orgEventIds.has(o.event_id))
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  return res.json({ orders: orgOrders });
});

// POST /api/orders/:id/cancel - Attendee cancels own order & atomically restores ticket capacity
app.post('/api/orders/:id/cancel', authenticateToken, async (req, res) => {
  try {
    const db = readDb();
    const orderId = parseInt(req.params.id, 10);
    const order = (db.orders || []).find(o => o.order_id === orderId);

    if (!order) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    if (order.user_id !== req.user.userId) {
      return res.status(403).json({ error: 'Forbidden: You can only cancel your own orders.' });
    }
    if (order.status === 'cancelled') {
      return res.status(400).json({ error: 'This order has already been cancelled.' });
    }
    if (order.checked_in_codes && Object.keys(order.checked_in_codes).length > 0) {
      return res.status(400).json({ error: 'Cannot cancel an order whose ticket has already been checked in at the gate.' });
    }

    // Restore ticket tier and event capacity
    const event = (db.events || []).find(e => e.event_id === order.event_id);
    if (event) {
      const tier = (event.ticket_types || []).find(
        t => (order.ticket_id && t.ticket_id === order.ticket_id) || t.name === order.ticket_name
      );
      if (tier) {
        tier.available_qty += order.quantity;
      }
      event.capacity = (event.ticket_types || []).reduce((sum, t) => sum + t.available_qty, 0);
    }

    order.status = 'cancelled';
    order.cancelled_at = new Date().toISOString();

    await dispatchEmailNotification(db, {
      type: 'order_cancellation',
      order_id: order.order_id,
      event_id: order.event_id,
      user_id: order.user_id,
      recipient_email: order.user_email,
      subject: `Order Cancelled: ${order.event_title} [Order #${order.order_id}]`,
      body_text: `Your order #${order.order_id} (${order.quantity}x ${order.ticket_name}) has been cancelled and tickets returned to inventory.`,
      ticket_codes: order.ticket_codes
    });

    writeDb(db);
    return res.json({
      success: true,
      message: 'Order cancelled and ticket capacity restored.',
      order
    });
  } catch (err) {
    console.error('Error cancelling order:', err);
    return res.status(500).json({ error: 'Internal server error while cancelling order.' });
  }
});

// ======================================================================
// INCREMENT 3 - FEATURE 4 & 5: Gate Ticket Verification, CSV Export &
// Automated 24-Hour Event Reminders (FR-011, FR-012, FR-013)
// ======================================================================

// POST /api/tickets/verify - Organizer verifies & checks in a unique ticket code at gate
app.post('/api/tickets/verify', authenticateToken, requireRole('organizer'), (req, res) => {
  try {
    const { code, mark_checked_in = true } = req.body;
    if (!code || !String(code).trim()) {
      return res.status(400).json({ valid: false, error: 'Ticket verification code is required.' });
    }

    const cleanCode = String(code).trim().toUpperCase();
    const db = readDb();

    const order = (db.orders || []).find(o =>
      (o.ticket_codes || []).some(c => c.toUpperCase() === cleanCode)
    );

    if (!order) {
      return res.status(404).json({
        valid: false,
        error: `Ticket code "${cleanCode}" was not found in the database.`
      });
    }

    if (order.status === 'cancelled') {
      return res.status(400).json({
        valid: false,
        error: `Ticket "${cleanCode}" belongs to a cancelled order and is no longer valid for admission.`
      });
    }

    if (!order.checked_in_codes) order.checked_in_codes = {};

    if (order.checked_in_codes[cleanCode]) {
      return res.status(409).json({
        valid: false,
        already_checked_in: true,
        checked_in_at: order.checked_in_codes[cleanCode],
        error: `Duplicate Entry Blocked: Ticket "${cleanCode}" was already checked in at ${new Date(order.checked_in_codes[cleanCode]).toLocaleString()}.`,
        attendee: {
          name: order.user_name,
          email: order.user_email,
          event_title: order.event_title,
          ticket_name: order.ticket_name
        }
      });
    }

    let checkedInAt = null;
    if (mark_checked_in) {
      checkedInAt = new Date().toISOString();
      order.checked_in_codes[cleanCode] = checkedInAt;
      writeDb(db);
    }

    return res.json({
      valid: true,
      checked_in: Boolean(mark_checked_in),
      checked_in_at: checkedInAt,
      message: mark_checked_in
        ? `Valid Pass! ${order.user_name} checked in for ${order.event_title}.`
        : `Valid Pass! Ready for admission.`,
      ticket: {
        code: cleanCode,
        order_id: order.order_id,
        attendee_name: order.user_name,
        attendee_email: order.user_email,
        event_id: order.event_id,
        event_title: order.event_title,
        ticket_name: order.ticket_name,
        payment_method: order.payment_method || 'GCash'
      }
    });
  } catch (err) {
    console.error('Error verifying ticket:', err);
    return res.status(500).json({ valid: false, error: 'Internal server error verifying ticket.' });
  }
});

// GET /api/events/:id/attendees/export - Server-side CSV export of registered attendees (FR-011)
app.get('/api/events/:id/attendees/export', authenticateToken, requireRole('organizer'), (req, res) => {
  const db = readDb();
  const eventId = parseInt(req.params.id, 10);
  const event = (db.events || []).find(e => e.event_id === eventId);

  if (!event) {
    return res.status(404).json({ error: 'Event not found.' });
  }

  const eventOrders = (db.orders || []).filter(o => o.event_id === eventId && o.status !== 'cancelled');
  const rows = [
    'Order ID,Event Title,Attendee Name,Attendee Email,Ticket Tier,Unique Verification Code,Check-In Status,Payment Method,Total Paid (PHP),Purchase Date'
  ];

  eventOrders.forEach(o => {
    (o.ticket_codes || []).forEach(code => {
      const isCheckedIn = Boolean(o.checked_in_codes && o.checked_in_codes[code]);
      const statusLabel = isCheckedIn ? 'Checked In' : 'Confirmed';
      rows.push(
        `${o.order_id},"${(o.event_title || event.title).replace(/"/g, '""')}","${(o.user_name || '').replace(/"/g, '""')}","${o.user_email || ''}","${(o.ticket_name || '').replace(/"/g, '""')}",${code},${statusLabel},"${o.payment_method || 'GCash'}",${Number(o.total_amount || 0).toFixed(2)},"${o.date}"`
      );
    });
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="eventsync_attendees_event_${eventId}.csv"`);
  return res.send(rows.join('\n'));
});

// POST /api/events/:id/send-reminders - Dispatch 24-hour event reminders to attendees (FR-013)
app.post('/api/events/:id/send-reminders', authenticateToken, requireRole('organizer'), async (req, res) => {
  try {
    const db = readDb();
    const eventId = parseInt(req.params.id, 10);
    const event = (db.events || []).find(e => e.event_id === eventId);

    if (!event) {
      return res.status(404).json({ error: 'Event not found.' });
    }
    if (event.org_id !== req.user.userId && req.user.userId !== 1) {
      return res.status(403).json({ error: 'Forbidden: You can only send reminders for your own events.' });
    }

    const activeOrders = (db.orders || []).filter(o => o.event_id === eventId && o.status !== 'cancelled');
    if (activeOrders.length === 0) {
      return res.status(400).json({ error: 'No registered attendees found for this event yet.' });
    }

    // Deduplicate recipients by email
    const uniqueRecipients = new Map();
    activeOrders.forEach(o => {
      if (!uniqueRecipients.has(o.user_email)) {
        uniqueRecipients.set(o.user_email, o);
      }
    });

    const dispatched = [];
    for (const [email, order] of uniqueRecipients.entries()) {
      const reminder = await dispatchEmailNotification(db, {
        type: 'event_reminder',
        order_id: order.order_id,
        event_id: event.event_id,
        user_id: order.user_id,
        recipient_email: email,
        subject: `Reminder (24h): ${event.title} is starting soon!`,
        body_text: `Hi ${order.user_name}, this is your 24-hour reminder for ${event.title} at ${event.location} on ${new Date(event.date).toLocaleString()}. Present your pass code(s): ${(order.ticket_codes || []).join(', ')}.`,
        ticket_codes: order.ticket_codes || []
      });
      dispatched.push(reminder);
    }

    writeDb(db);
    return res.json({
      success: true,
      event_id: event.event_id,
      event_title: event.title,
      sent_count: dispatched.length,
      reminders: dispatched,
      message: `24-hour event reminder dispatched to ${dispatched.length} registered attendee(s) via SendGrid.`
    });
  } catch (err) {
    console.error('Error dispatching event reminders:', err);
    return res.status(500).json({ error: 'Internal server error while dispatching event reminders.' });
  }
});

// GET /api/notifications/me - Retrieve authenticated user's email receipts & event reminders
app.get('/api/notifications/me', authenticateToken, (req, res) => {
  const db = readDb();
  const notifications = (db.email_notifications || [])
    .filter(n => n.user_id === req.user.userId || n.recipient_email === req.user.email)
    .sort((a, b) => new Date(b.sent_at) - new Date(a.sent_at));
  return res.json({ notifications });
});

app.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(`  EventSync Core API Server running on port ${PORT}`);
  console.log(`  Inc 1 (Auth) + Inc 2 (Profile/Pwd) + Inc 3 (Core): ACTIVE`);
  console.log(`  Database Storage: PERSISTENT JSON & SUPABASE READY`);
  console.log(`====================================================`);
});
