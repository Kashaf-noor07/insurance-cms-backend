// routes/planRoutes.js
const express = require('express');
const router = express.Router();
const {
  createPlan,
  getAllPlans,
  getPlanById,
  updatePlan,
  deletePlan,
  pushPlanToStripe,
  getActivePlansForAgents
} = require('../controllers/planController');
const authMiddleware = require("../middleWare/authMiddleware")

router.get('/active',authMiddleware, getActivePlansForAgents);

// CRUD operations
router.post('/create',authMiddleware, createPlan);
router.get('/plans', authMiddleware,getAllPlans);
router.get('single-plan/:id',authMiddleware,  getPlanById);
router.put('/update/:id',authMiddleware, updatePlan);
router.delete('/delete/:id',authMiddleware , deletePlan);

// Stripe integration
router.post('/push-to-stripe/:id',authMiddleware, pushPlanToStripe);

module.exports = router;