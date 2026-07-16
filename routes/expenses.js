const express = require('express');
const Expense = require('../models/Expense');
const { protect } = require('../middleware/auth');

const router = express.Router();

// Currency exchange rates (relative to USD)
const exchangeRates = {
  USD: 1.0, EUR: 0.92, GBP: 0.79, JPY: 149.5,
  INR: 83.2, CAD: 1.36, AUD: 1.53, CHF: 0.90,
  CNY: 7.24, SGD: 1.34
};

const toUSD = (amount, currency) => amount / exchangeRates[currency];

// GET /api/expenses — get all expenses for logged-in user
router.get('/', protect, async (req, res) => {
  try {
    const { category, trip, startDate, endDate, sortBy = 'date', order = 'desc', limit = 50, page = 1 } = req.query;

    const filter = { user: req.user._id };
    if (category) filter.category = category;
    if (trip) filter.trip = trip;
    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) filter.date.$lte = new Date(endDate);
    }

    const sortOrder = order === 'asc' ? 1 : -1;
    const sortField = sortBy === 'amount' ? 'amountUSD' : sortBy === 'category' ? 'category' : 'date';

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await Expense.countDocuments(filter);
    const expenses = await Expense.find(filter)
      .populate('trip', 'name destination')
      .sort({ [sortField]: sortOrder })
      .skip(skip)
      .limit(parseInt(limit));

    res.json({ expenses, total, page: parseInt(page), pages: Math.ceil(total / parseInt(limit)) });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch expenses.', error: err.message });
  }
});

// POST /api/expenses — create new expense
router.post('/', protect, async (req, res) => {
  try {
    const { amount, currency = 'USD', category, description, date, location, tags, notes, trip, isRecurring } = req.body;

    if (!amount || !category || !description) {
      return res.status(400).json({ message: 'Amount, category, and description are required.' });
    }

    const amountUSD = toUSD(parseFloat(amount), currency);

    const expense = await Expense.create({
      user: req.user._id,
      amount: parseFloat(amount),
      amountUSD,
      currency,
      category,
      description,
      date: date ? new Date(date) : new Date(),
      location: location || '',
      tags: tags || [],
      notes: notes || '',
      trip: trip || null,
      isRecurring: isRecurring || false
    });

    await expense.populate('trip', 'name destination');
    res.status(201).json({ message: 'Expense added!', expense });
  } catch (err) {
    res.status(500).json({ message: 'Failed to add expense.', error: err.message });
  }
});

// GET /api/expenses/analytics — summary stats
router.get('/analytics', protect, async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const match = { user: req.user._id };
    if (startDate || endDate) {
      match.date = {};
      if (startDate) match.date.$gte = new Date(startDate);
      if (endDate) match.date.$lte = new Date(endDate);
    }

    const [byCategory, byMonth, totals] = await Promise.all([
      // Group by category
      Expense.aggregate([
        { $match: match },
        { $group: { _id: '$category', total: { $sum: '$amountUSD' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } }
      ]),
      // Group by month
      Expense.aggregate([
        { $match: match },
        { $group: {
          _id: { year: { $year: '$date' }, month: { $month: '$date' } },
          total: { $sum: '$amountUSD' }, count: { $sum: 1 }
        }},
        { $sort: { '_id.year': 1, '_id.month': 1 } }
      ]),
      // Overall totals
      Expense.aggregate([
        { $match: match },
        { $group: { _id: null, totalUSD: { $sum: '$amountUSD' }, count: { $sum: 1 }, avgUSD: { $avg: '$amountUSD' }, maxUSD: { $max: '$amountUSD' } } }
      ])
    ]);

    res.json({ byCategory, byMonth, totals: totals[0] || { totalUSD: 0, count: 0, avgUSD: 0, maxUSD: 0 } });
  } catch (err) {
    res.status(500).json({ message: 'Analytics failed.', error: err.message });
  }
});

// GET /api/expenses/:id
router.get('/:id', protect, async (req, res) => {
  try {
    const expense = await Expense.findOne({ _id: req.params.id, user: req.user._id }).populate('trip', 'name destination');
    if (!expense) return res.status(404).json({ message: 'Expense not found.' });
    res.json({ expense });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch expense.', error: err.message });
  }
});

// PATCH /api/expenses/:id
router.patch('/:id', protect, async (req, res) => {
  try {
    const expense = await Expense.findOne({ _id: req.params.id, user: req.user._id });
    if (!expense) return res.status(404).json({ message: 'Expense not found.' });

    const fields = ['amount', 'currency', 'category', 'description', 'date', 'location', 'tags', 'notes', 'isRecurring'];
    fields.forEach(f => { if (req.body[f] !== undefined) expense[f] = req.body[f]; });

    if (req.body.amount || req.body.currency) {
      expense.amountUSD = toUSD(expense.amount, expense.currency);
    }

    await expense.save();
    res.json({ message: 'Expense updated!', expense });
  } catch (err) {
    res.status(500).json({ message: 'Update failed.', error: err.message });
  }
});

// DELETE /api/expenses/:id
router.delete('/:id', protect, async (req, res) => {
  try {
    const expense = await Expense.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!expense) return res.status(404).json({ message: 'Expense not found.' });
    res.json({ message: 'Expense deleted.' });
  } catch (err) {
    res.status(500).json({ message: 'Delete failed.', error: err.message });
  }
});

// DELETE /api/expenses — delete all for user (with confirmation)
router.delete('/', protect, async (req, res) => {
  try {
    await Expense.deleteMany({ user: req.user._id });
    res.json({ message: 'All expenses cleared.' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to clear expenses.', error: err.message });
  }
});

module.exports = router;
