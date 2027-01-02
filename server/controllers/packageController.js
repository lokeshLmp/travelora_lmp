const mongoose = require('mongoose');
const Package = require('../models/Package');
const demoData = require('../data/demoData.json');
const {
  MAX_CATALOG_RESULTS,
  escapeRegex,
  parseScalarString,
  parseFiniteNumber,
  validatePriceRange,
} = require('../utils/queryValidation');

exports.getPackages = async (req, res) => {
  try {
    const query = req.query && typeof req.query === 'object' ? req.query : {};
    const destParsed = parseScalarString(query.destination, 'destination');
    const catParsed = parseScalarString(query.category, 'category');
    const searchParsed = parseScalarString(query.search, 'search');
    const minPriceParsed = parseFiniteNumber(query.minPrice, 'minPrice', { min: 0 });
    const maxPriceParsed = parseFiniteNumber(query.maxPrice, 'maxPrice', { min: 0 });

    const firstError =
      destParsed.error ||
      catParsed.error ||
      searchParsed.error ||
      minPriceParsed.error ||
      maxPriceParsed.error ||
      validatePriceRange(minPriceParsed.value, maxPriceParsed.value);
    if (firstError) {
      return res.status(400).json({ success: false, message: firstError });
    }

    const destination = destParsed.value;
    const category = catParsed.value;
    const search = searchParsed.value;
    const minPrice = minPriceParsed.value;
    const maxPrice = maxPriceParsed.value;

    if (mongoose.connection.readyState === 1) {
      const filter = {};
      if (destination) filter.destination = new RegExp(escapeRegex(destination), 'i');
      if (category && category !== 'All') filter.category = new RegExp(escapeRegex(category), 'i');
      if (minPrice !== undefined || maxPrice !== undefined) {
        filter.price = {};
        if (minPrice !== undefined) filter.price.$gte = minPrice;
        if (maxPrice !== undefined) filter.price.$lte = maxPrice;
      }
      if (search) {
        const re = new RegExp(escapeRegex(search), 'i');
        filter.$or = [{ title: re }, { destination: re }];
      }
      const packages = await Package.find(filter).limit(MAX_CATALOG_RESULTS).lean();
      if (packages.length > 0) {
        return res.json({ success: true, data: packages });
      }
    }

    // Demo Data Fallback (when DB is empty or disconnected)
    let result = [...demoData.packages];
    if (destination) {
      const d = destination.toLowerCase();
      result = result.filter((p) => String(p.destination || '').toLowerCase().includes(d));
    }
    if (category && category !== 'All') {
      const c = category.toLowerCase();
      result = result.filter((p) => String(p.category || '').toLowerCase() === c);
    }
    if (minPrice !== undefined) {
      result = result.filter((p) => Number(p.price) >= minPrice);
    }
    if (maxPrice !== undefined) {
      result = result.filter((p) => Number(p.price) <= maxPrice);
    }
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(
        (p) =>
          String(p.title || '').toLowerCase().includes(q) ||
          String(p.destination || '').toLowerCase().includes(q)
      );
    }
    return res.json({ success: true, data: result.slice(0, MAX_CATALOG_RESULTS) });
  } catch {
    return res.status(500).json({ success: false, message: 'Could not load packages.' });
  }
};

exports.getPackageById = async (req, res) => {
  try {
    const { id } = req.params;
    if (mongoose.connection.readyState === 1) {
      const pkg = await Package.findOne({ id }).lean();
      if (pkg) return res.json({ success: true, data: pkg });
    }

    const found = demoData.packages.find((p) => p.id === id);
    if (found) return res.json({ success: true, data: found });
    return res.status(404).json({ success: false, message: 'Package not found' });
  } catch {
    return res.status(500).json({ success: false, message: 'Could not load packages.' });
  }
};
