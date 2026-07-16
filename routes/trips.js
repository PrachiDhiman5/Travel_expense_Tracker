const express = require('express');
const Trip = require('../models/Trip');
const Expense = require('../models/Expense');
const { protect } = require('../middleware/auth');

const router = express.Router();

// GET /api/trips
router.get('/', protect, async (req, res) => {
  try {
    const trips = await Trip.find({ user: req.user._id }).sort({ startDate: -1 });

    // Attach total spent for each trip
    const tripsWithTotals = await Promise.all(trips.map(async (trip) => {
      const agg = await Expense.aggregate([
        { $match: { trip: trip._id } },
        { $group: { _id: null, totalUSD: { $sum: '$amountUSD' }, count: { $sum: 1 } } }
      ]);
      const spent = agg[0] ? agg[0].totalUSD : 0;
      const count = agg[0] ? agg[0].count : 0;
      return { ...trip.toObject(), totalSpentUSD: spent, expenseCount: count };
    }));

    res.json({ trips: tripsWithTotals });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch trips.', error: err.message });
  }
});

// POST /api/trips
router.post('/', protect, async (req, res) => {
  try {
    const { name, destination, startDate, endDate, budget, currency, description, companions, tags } = req.body;

    if (!name || !destination || !startDate || !endDate) {
      return res.status(400).json({ message: 'Name, destination, start date, and end date are required.' });
    }

    const trip = await Trip.create({
      user: req.user._id,
      name, destination, startDate, endDate,
      budget: budget || 0,
      currency: currency || 'USD',
      description: description || '',
      companions: companions || [],
      tags: tags || []
    });

    res.status(201).json({ message: 'Trip created!', trip });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create trip.', error: err.message });
  }
});

// GET /api/trips/:id
router.get('/:id', protect, async (req, res) => {
  try {
    const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id });
    if (!trip) return res.status(404).json({ message: 'Trip not found.' });

    const expenses = await Expense.find({ trip: trip._id }).sort({ date: -1 });
    const totalSpentUSD = expenses.reduce((sum, e) => sum + e.amountUSD, 0);

    res.json({ trip, expenses, totalSpentUSD });
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch trip.', error: err.message });
  }
});

// PATCH /api/trips/:id
router.patch('/:id', protect, async (req, res) => {
  try {
    const trip = await Trip.findOne({ _id: req.params.id, user: req.user._id });
    if (!trip) return res.status(404).json({ message: 'Trip not found.' });

    const fields = ['name', 'destination', 'startDate', 'endDate', 'budget', 'currency', 'description', 'status', 'companions', 'tags'];
    fields.forEach(f => { if (req.body[f] !== undefined) trip[f] = req.body[f]; });

    await trip.save();
    res.json({ message: 'Trip updated!', trip });
  } catch (err) {
    res.status(500).json({ message: 'Update failed.', error: err.message });
  }
});

// DELETE /api/trips/:id
router.delete('/:id', protect, async (req, res) => {
  try {
    const trip = await Trip.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!trip) return res.status(404).json({ message: 'Trip not found.' });

    // Remove associated expenses
    await Expense.deleteMany({ trip: trip._id });

    res.json({ message: 'Trip and its expenses deleted.' });
  } catch (err) {
    res.status(500).json({ message: 'Delete failed.', error: err.message });
  }
});

module.exports = router;
