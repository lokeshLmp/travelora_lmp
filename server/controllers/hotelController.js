const mongoose = require('mongoose');
const Hotel = require('../models/Hotel');
const demoData = require('../data/demoData.json');
const {
  MAX_CATALOG_RESULTS,
  escapeRegex,
  parseScalarString,
  parseFiniteNumber,
  validatePriceRange,
} = require('../utils/queryValidation');

exports.getHotels = async (req, res) => {
  try {
    const query = req.query && typeof req.query === 'object' ? req.query : {};
    const destParsed = parseScalarString(query.destination, 'destination');
    const searchParsed = parseScalarString(query.search, 'search');
    const minPriceParsed = parseFiniteNumber(query.minPrice, 'minPrice', { min: 0 });
    const maxPriceParsed = parseFiniteNumber(query.maxPrice, 'maxPrice', { min: 0 });
    const ratingParsed = parseFiniteNumber(query.rating, 'rating', { min: 0, max: 5 });

    const firstError =
      destParsed.error ||
      searchParsed.error ||
      minPriceParsed.error ||
      maxPriceParsed.error ||
      ratingParsed.error ||
      validatePriceRange(minPriceParsed.value, maxPriceParsed.value);
    if (firstError) {
      return res.status(400).json({ success: false, message: firstError });
    }

    const destination = destParsed.value;
    const search = searchParsed.value;
    const minPrice = minPriceParsed.value;
    const maxPrice = maxPriceParsed.value;
    const rating = ratingParsed.value;

    if (mongoose.connection.readyState === 1) {
      const filter = {};
      if (destination && destination !== 'All') filter.destination = new RegExp(escapeRegex(destination), 'i');
      if (minPrice !== undefined || maxPrice !== undefined) {
        filter.pricePerNight = {};
        if (minPrice !== undefined) filter.pricePerNight.$gte = minPrice;
        if (maxPrice !== undefined) filter.pricePerNight.$lte = maxPrice;
      }
      if (rating !== undefined) filter.rating = { $gte: rating };
      if (search) {
        const re = new RegExp(escapeRegex(search), 'i');
        filter.$or = [{ name: re }, { location: re }];
      }
      const hotels = await Hotel.find(filter).limit(MAX_CATALOG_RESULTS).lean();
      if (hotels.length > 0) {
        return res.json({ success: true, data: hotels });
      }
    }

    // Demo Data Fallback (when DB is empty or disconnected)
    let result = [...demoData.hotels];
    if (destination && destination !== 'All') {
      const d = destination.toLowerCase();
      result = result.filter((h) => String(h.destination || '').toLowerCase().includes(d));
    }
    if (minPrice !== undefined) {
      result = result.filter((h) => Number(h.pricePerNight) >= minPrice);
    }
    if (maxPrice !== undefined) {
      result = result.filter((h) => Number(h.pricePerNight) <= maxPrice);
    }
    if (rating !== undefined) {
      result = result.filter((h) => Number(h.rating) >= rating);
    }
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(
        (h) =>
          String(h.name || '').toLowerCase().includes(q) ||
          String(h.location || '').toLowerCase().includes(q)
      );
    }
    return res.json({ success: true, data: result.slice(0, MAX_CATALOG_RESULTS) });
  } catch {
    return res.status(500).json({ success: false, message: 'Could not load hotels.' });
  }
};

exports.getHotelById = async (req, res) => {
  try {
    const { id } = req.params;
    if (mongoose.connection.readyState === 1) {
      const hotel = await Hotel.findOne({ id }).lean();
      if (hotel) return res.json({ success: true, data: hotel });
    }

    const found = demoData.hotels.find((h) => h.id === id);
    if (found) return res.json({ success: true, data: found });
    return res.status(404).json({ success: false, message: 'Hotel not found' });
  } catch {
    return res.status(500).json({ success: false, message: 'Could not load hotels.' });
  }
};
