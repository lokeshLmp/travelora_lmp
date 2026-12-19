const express = require('express');
const router = express.Router();
const { getDashboardStats, addPackage, deletePackage } = require('../controllers/adminController');
const { protect, adminOnly } = require('../middleware/authMiddleware');

router.get('/stats', protect, adminOnly, getDashboardStats);
router.post('/packages', protect, adminOnly, addPackage);
router.delete('/packages/:id', protect, adminOnly, deletePackage);

module.exports = router;