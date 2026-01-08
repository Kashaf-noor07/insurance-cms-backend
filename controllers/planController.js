// controllers/planController.js
const Plan = require('../models/plans');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

// @desc    Create a new plan
// @route   POST /api/plans
// @access  Admin 
exports.createPlan = async (req, res) => {
  try {
    const { name, description, amount, currency, interval, intervalCount, feature, metadata } = req.body;

    // Validation
    if (!name || !description || !amount) {
      return res.status(400).json({ 
        success: false, 
        message: 'Please provide name, description, and amount' 
      });
    }

    // Create plan in database
    const plan = await Plan.create({
      name,
      description,
      amount,
      currency: currency || 'usd',
      interval: interval || 'month',
      intervalCount: intervalCount || 1,
      feature: feature || [],
      metadata: metadata || {},
      isPushedToStripe: false
    });

    res.status(201).json({
      success: true,
      data: plan,
      message: 'Plan created successfully'
    });

  } catch (error) {
    console.error('Create plan error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create plan',
      error: error.message
    });
  }
};

// @desc    Get all plans
// @route   GET /api/plans 
// @access  Admin
exports.getAllPlans = async (req, res) => {
  try {
    const plans = await Plan.find().sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: plans.length,
      data: plans
    });

  } catch (error) {
    console.error('Get plans error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch plans',
      error: error.message
    });
  }
};

// @desc    Get single plan by ID
// @route   GET /api/plans/:id
// @access  Admin
exports.getPlanById = async (req, res) => {
  try {
    const plan = await Plan.findById(req.params.id);

    if (!plan) {
      return res.status(404).json({
        success: false,
        message: 'Plan not found'
      });
    }

    res.status(200).json({
      success: true,
      data: plan
    });

  } catch (error) {
    console.error('Get plan error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch plan',
      error: error.message
    });
  }
};

// @desc    Update a plan (only if not pushed to Stripe)
// @route   PUT /api/plans/:id
// @access  Admin
exports.updatePlan = async (req, res) => {
  try {
    const plan = await Plan.findById(req.params.id);

    if (!plan) {
      return res.status(404).json({
        success: false,
        message: 'Plan not found'
      });
    }

    // Check if plan is already pushed to Stripe
    if (plan.isPushedToStripe) {
      return res.status(403).json({
        success: false,
        message: 'Cannot edit plan that has been pushed to Stripe'
      });
    }

    // Update plan
    const { name, description, amount, currency, interval, intervalCount, feature, metadata, isActive } = req.body;

    if (name) plan.name = name;
    if (description) plan.description = description;
    if (amount) plan.amount = amount;
    if (currency) plan.currency = currency;
    if (interval) plan.interval = interval;
    if (intervalCount) plan.intervalCount = intervalCount;
    if (feature) plan.feature = feature;
    if (metadata) plan.metadata = metadata;
    if (typeof isActive !== 'undefined') plan.isActive = isActive;

    await plan.save();

    res.status(200).json({
      success: true,
      data: plan,
      message: 'Plan updated successfully'
    });

  } catch (error) {
    console.error('Update plan error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update plan',
      error: error.message
    });
  }
};

// @desc    Delete a plan (only if not pushed to Stripe)
// @route   DELETE /api/plans/:id
// @access  Admin
exports.deletePlan = async (req, res) => {
  try {
    const plan = await Plan.findById(req.params.id);

    if (!plan) {
      return res.status(404).json({
        success: false,
        message: 'Plan not found'
      });
    }

    // Check if plan is already pushed to Stripe
    if (plan.isPushedToStripe) {
      return res.status(403).json({
        success: false,
        message: 'Cannot delete plan that has been pushed to Stripe'
      });
    }

    await plan.deleteOne();

    res.status(200).json({
      success: true,
      message: 'Plan deleted successfully'
    });

  } catch (error) {
    console.error('Delete plan error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete plan',
      error: error.message
    });
  }
};

// @desc    Push plan to Stripe
// @route   POST /api/plans/:id/push-to-stripe
// @access  Admin
exports.pushPlanToStripe = async (req, res) => {
  try {
    const plan = await Plan.findById(req.params.id);

    if (!plan) {
      return res.status(404).json({
        success: false,
        message: 'Plan not found'
      });
    }

    // Check if already pushed
    if (plan.isPushedToStripe) {
      return res.status(400).json({
        success: false,
        message: 'Plan is already pushed to Stripe'
      });
    }

    // Create product in Stripe
    const stripeProduct = await stripe.products.create({
      name: plan.name,
      description: plan.description,
      metadata: {
        planId: plan._id.toString()
      }
    });

    // Create price in Stripe
    const stripePrice = await stripe.prices.create({
      product: stripeProduct.id,
      unit_amount: plan.amount,
      currency: plan.currency,
      recurring: {
        interval: plan.interval,
        interval_count: plan.intervalCount
      },
      metadata: {
        planId: plan._id.toString()
      }
    });

    // Update plan with Stripe IDs
    plan.stripeProductId = stripeProduct.id;
    plan.stripePriceId = stripePrice.id;
    plan.isPushedToStripe = true;
plan.isActive = true;
    await plan.save();

    res.status(200).json({
      success: true,
      data: plan,
      message: 'Plan successfully pushed to Stripe'
    });

  } catch (error) {
    console.error('Push to Stripe error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to push plan to Stripe',
      error: error.message
    });
  }
};

// @desc    Get active plans for agents (only Stripe-pushed plans)
// @route   GET /api/plans/active
// @access  Public/Agent
exports.getActivePlansForAgents = async (req, res) => {
  try {
    const plans = await Plan.find({
      isActive: true,
      isPushedToStripe: true
    }).sort({ amount: 1 });

    res.status(200).json({
      success: true,
      count: plans.length,
      data: plans
    });

  } catch (error) {
    console.error('Get active plans error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch active plans',
      error: error.message
    });
  }
};