const mongoose = require('mongoose');
const Destination = require('../models/Destination');
const demoData = require('../data/demoData.json');
const { MAX_CATALOG_RESULTS, escapeRegex, parseScalarString } = require('../utils/queryValidation');

exports.getDestinations = async (req, res) => {
  try {
    const query = req.query && typeof req.query === 'object' ? req.query : {};
    const categoryParsed = parseScalarString(query.category, 'category');
    if (categoryParsed.error) {
      return res.status(400).json({ success: false, message: categoryParsed.error });
    }
    const category = categoryParsed.value;

    if (mongoose.connection.readyState === 1) {
      const filter = {};
      if (category && category !== 'All') {
        filter.category = new RegExp(escapeRegex(category), 'i');
      }
      const destinations = await Destination.find(filter).limit(MAX_CATALOG_RESULTS).lean();
      if (destinations.length > 0) {
        return res.json({ success: true, data: destinations });
      }
    }

    // Demo Data Fallback (when DB is empty or disconnected)
    let result = demoData.destinations;
    if (category && category !== 'All') {
      const catLower = category.toLowerCase();
      result = result.filter((d) => String(d.category || '').toLowerCase() === catLower);
    }
    return res.json({ success: true, data: result.slice(0, MAX_CATALOG_RESULTS) });
  } catch {
    return res.status(500).json({ success: false, message: 'Could not load destinations.' });
  }
};

exports.getDestinationById = async (req, res) => {
  try {
    const { id } = req.params;
    if (mongoose.connection.readyState === 1) {
      const dest = await Destination.findOne({ id }).lean();
      if (dest) return res.json({ success: true, data: dest });
    }

    const found = demoData.destinations.find((d) => d.id === id);
    if (found) return res.json({ success: true, data: found });
    return res.status(404).json({ success: false, message: 'Destination not found' });
  } catch {
    return res.status(500).json({ success: false, message: 'Could not load destinations.' });
  }
};
