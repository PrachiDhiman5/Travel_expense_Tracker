const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const { protect } = require('../middleware/auth');

const router = express.Router();

// Helper: generate JWT token valid for 7 days
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '7d' });
};

// Helper: format Mongoose validation errors into a readable string
const formatValidationError = (err) => {
  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map(e => e.message);
    return messages.join('. ');
  }
  return err.message;
};

// ─────────────────────────────────────────────
// POST /api/auth/register
// ─────────────────────────────────────────────
router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // Manual input validation first (before hitting DB)
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Full name is required.' });
    }
    if (!email || !email.trim()) {
      return res.status(400).json({ message: 'Email address is required.' });
    }
    if (!password) {
      return res.status(400).json({ message: 'Password is required.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }

    // Check for existing user
    const existingUser = await User.findOne({ email: email.toLowerCase().trim() });
    if (existingUser) {
      return res.status(400).json({ message: 'An account with this email already exists. Please sign in.' });
    }

    // Create user — bcrypt hash runs in pre-save hook
    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password
    });

    const token = generateToken(user._id);

    res.status(201).json({
      message: 'Account created successfully!',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        currency: user.currency,
        totalBudget: user.totalBudget,
        createdAt: user.createdAt
      }
    });
  } catch (err) {
    console.error('Register error:', err);

    // Duplicate key error from MongoDB
    if (err.code === 11000) {
      return res.status(400).json({ message: 'An account with this email already exists.' });
    }
    // Mongoose validation error — return the actual message
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: formatValidationError(err) });
    }
    res.status(500).json({ message: 'Registration failed: ' + err.message });
  }
});

// ─────────────────────────────────────────────
// POST /api/auth/login
// ─────────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Please provide both email and password.' });
    }

    // Find user and explicitly select password (excluded by default via toJSON)
    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password');
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    // Update lastLogin in background — don't await so login is instant
    User.updateOne({ _id: user._id }, { $set: { updatedAt: new Date() } }).exec();

    const token = generateToken(user._id);

    res.json({
      message: 'Login successful!',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        currency: user.currency,
        totalBudget: user.totalBudget,
        createdAt: user.createdAt
      }
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ message: 'Login failed: ' + err.message });
  }
});

// ─────────────────────────────────────────────
// GET /api/auth/me — get current user profile
// ─────────────────────────────────────────────
router.get('/me', protect, async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found.' });
    res.json({ user });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ─────────────────────────────────────────────
// PATCH /api/auth/profile — update name, currency, budget
// ─────────────────────────────────────────────
router.patch('/profile', protect, async (req, res) => {
  try {
    const { name, currency, totalBudget } = req.body;
    const updates = {};
    if (name && name.trim()) updates.name = name.trim();
    if (currency) updates.currency = currency;
    if (totalBudget !== undefined && totalBudget !== null) {
      updates.totalBudget = Math.max(0, parseFloat(totalBudget) || 0);
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!user) return res.status(404).json({ message: 'User not found.' });

    res.json({
      message: 'Profile updated successfully!',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        currency: user.currency,
        totalBudget: user.totalBudget
      }
    });
  } catch (err) {
    console.error('Profile update error:', err);
    if (err.name === 'ValidationError') {
      return res.status(400).json({ message: formatValidationError(err) });
    }
    res.status(500).json({ message: 'Profile update failed: ' + err.message });
  }
});

// ─────────────────────────────────────────────
// PATCH /api/auth/change-password
// ─────────────────────────────────────────────
router.patch('/change-password', protect, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Both current and new password are required.' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters.' });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user) return res.status(404).json({ message: 'User not found.' });

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({ message: 'Current password is incorrect.' });
    }

    user.password = newPassword; // pre-save hook will hash this
    await user.save();

    res.json({ message: 'Password changed successfully!' });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ message: 'Password change failed: ' + err.message });
  }
});

module.exports = router;
