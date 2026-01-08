// routes/stripeRoutes.js
const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const User = require('../models/User');
const Plan = require('../models/plans');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

// 1. Get all active plans (for agents to view)
// sir said get plans from databse if it has planId it shows plan if not then not show plan
router.get('/plans', authMiddleware, async (req, res) => {
  try {
    const plans = await Plan.find({ 
      isActive: true,
      isPushedToStripe: true 
    }).sort({ amount: 1 });
    
    const formattedPlans = plans.map(plan => ({
      id: plan._id,
      name: plan.name,
      description: plan.description,
      price: plan.amount,
      priceFormatted: (plan.amount / 100).toFixed(2),
      currency: plan.currency,
      interval: plan.interval,
      intervalCount: plan.intervalCount,
      feature: plan.feature,
      stripePriceId: plan.stripePriceId,
      stripeProductId: plan.stripeProductId
    }));
    
    res.json({
      success: true,
      plans: formattedPlans
    });
  } catch (error) {
    console.error('Get plans error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch plans' 
    });
  }
});

// 2. Get current user subscription
router.get('/subscription', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).populate('planId');
    
    res.json({
      success: true,
      subscription: {
        status: user.subscriptionStatus,
        planId: user.planId?._id,
        planName: user.currentPlanName,
        planDetails: user.planId,
        startDate: user.subscriptionStartDate,
        endDate: user.subscriptionEndDate,
        cancelAtPeriodEnd: user.cancelAtPeriodEnd,
        hasActiveSubscription: user.hasActiveSubscription,
        stripeCustomerId: user.stripeCustomerId,
        stripeSubscriptionId: user.stripeSubscriptionId
      }
    });
  } catch (error) {
    console.error('Get subscription error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch subscription' 
    });
  }
});

// 3. Create checkout session (for new subscription OR plan change)
router.post('/create-checkout-session', authMiddleware, async (req, res) => {
  try {
    const { planId } = req.body;
    
    // Validate plan
    const plan = await Plan.findById(planId);
    if (!plan || !plan.isPushedToStripe || !plan.stripePriceId) {
      return res.status(400).json({ 
        success: false, 
        error: 'Invalid plan selected' 
      });
    }

    const user = await User.findById(req.user.id);
    
    // Get or create Stripe customer
    let customerId = user.stripeCustomerId;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        name: user.name,
        metadata: { 
          userId: user._id.toString(),
          userRole: user.role 
        }
      });
      customerId = customer.id;
      user.stripeCustomerId = customerId;
      await user.save();
    }

    // CRITICAL: Cancel old subscription BEFORE creating new checkout
    if (user.stripeSubscriptionId) {
      try {
        await stripe.subscriptions.cancel(user.stripeSubscriptionId);
        
        // Clear old subscription data immediately
        user.stripeSubscriptionId = null;
        user.subscriptionStatus = 'none';
        user.planId = null;
        user.currentPlanName = null;
        user.planPriceId = null;
        user.subscriptionStartDate = null;
        user.subscriptionEndDate = null;
        user.cancelAtPeriodEnd = false;
        await user.save();
      } catch (error) {
        console.error('Error canceling old subscription:', error);
      }
    }

    // Create new checkout session
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ['card'],
      line_items: [{ 
        price: plan.stripePriceId, 
        quantity: 1 
      }],
      mode: 'subscription',
      success_url: `${process.env.FRONTEND_URL}/#/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.FRONTEND_URL}/#/plans`,
      metadata: {
        planId: plan._id.toString(),
        planName: plan.name,
        userId: user._id.toString(),
        userEmail: user.email,
        isChange: user.stripeSubscriptionId ? 'true' : 'false'
      },
      subscription_data: {
        metadata: {
          planId: plan._id.toString(),
          planName: plan.name,
          userId: user._id.toString(),
          userEmail: user.email
        }
      }
    });

    res.json({
      success: true,
      url: session.url,
      sessionId: session.id
    });

  } catch (error) {
    console.error('Checkout error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to create checkout session' 
    });
  }
});

// 4. Verify session after successful payment
router.get('/verify-session/:sessionId', authMiddleware, async (req, res) => {
  try {
    const session = await stripe.checkout.sessions.retrieve(req.params.sessionId);
    
    if (session.payment_status === 'paid') {
      const user = await User.findById(req.user.id).populate('planId');
      
      res.json({
        success: true,
        message: 'Payment successful',
        subscription: {
          status: user.subscriptionStatus,
          planName: user.currentPlanName,
          planDetails: user.planId
        }
      });
    } else {
      res.json({
        success: false,
        message: 'Payment not completed'
      });
    }
  } catch (error) {
    console.error('Verify session error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to verify session' 
    });
  }
});

// 5. Cancel subscription (immediate cancellation)
router.post('/cancel-subscription', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    
    if (!user.stripeSubscriptionId) {
      return res.status(400).json({ 
        success: false, 
        error: 'No active subscription found' 
      });
    }

    // Cancel immediately on Stripe
    await stripe.subscriptions.cancel(user.stripeSubscriptionId);
    
    // Clear all subscription data
    user.stripeSubscriptionId = null;
    user.subscriptionStatus = 'none';
    user.planId = null;
    user.currentPlanName = null;
    user.planPriceId = null;
    user.subscriptionStartDate = null;
    user.subscriptionEndDate = null;
    user.cancelAtPeriodEnd = false;
    await user.save();

    res.json({
      success: true,
      message: 'Subscription canceled successfully. All access has been revoked immediately.'
    });

  } catch (error) {
    console.error('Cancel subscription error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to cancel subscription'
    });
  }
});

// 6. Get billing portal link
router.post('/create-portal-session', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    
    if (!user.stripeCustomerId) {
      return res.status(400).json({ 
        success: false, 
        error: 'No customer found' 
      });
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: user.stripeCustomerId,
      return_url: `${process.env.FRONTEND_URL}/#/plans`,
    });

    res.json({
      success: true,
      url: session.url
    });

  } catch (error) {
    console.error('Portal session error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to create portal session' 
    });
  }
});

module.exports = router;