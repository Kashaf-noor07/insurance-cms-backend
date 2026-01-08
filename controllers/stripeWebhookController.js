// controllers/stripeWebhookController.js
const User = require('../models/User');
const Plan = require('../models/plans');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

const handleWebhook = async (req, res) => {
  const sig = req.headers['stripe-signature'];
  
  try {
    const event = stripe.webhooks.constructEvent(
      req.body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
    
    switch (event.type) {
      case 'checkout.session.completed':
        await handleCheckoutCompleted(event.data.object);
        break;
      case 'customer.subscription.created':
        await handleSubscriptionCreated(event.data.object);
        break;
      case 'customer.subscription.updated':
        await handleSubscriptionUpdated(event.data.object);
        break;
      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(event.data.object);
        break;
      case 'invoice.payment_succeeded':
        await handlePaymentSucceeded(event.data.object);
        break;
      case 'invoice.payment_failed':
        await handlePaymentFailed(event.data.object);
        break;
    }

    res.json({ received: true });
  } catch (error) {
    console.error('Webhook error:', error.message);
    res.status(400).send(`Webhook Error: ${error.message}`);
  }
}; 

const handleCheckoutCompleted = async (session) => {
  try {
    if (!session.metadata?.userId) {
      return;
    }

    const user = await User.findById(session.metadata.userId);
    if (!user) {
      return;
    }

    // Find the plan from metadata
    const plan = await Plan.findById(session.metadata.planId);
    
    // Update customer ID
    if (session.customer) {
      user.stripeCustomerId = session.customer;
    }

    // Update subscription
    if (session.subscription) {
      user.stripeSubscriptionId = session.subscription;
      user.subscriptionStatus = 'active';
      
      // Link to plan
      if (plan) {
        user.planId = plan._id;
        user.currentPlanName = plan.name;
        user.planPriceId = plan.stripePriceId;
      }
      
      // Get subscription details
      try {
        const subscription = await stripe.subscriptions.retrieve(session.subscription);
        
        user.subscriptionStatus = subscription.status;
        user.cancelAtPeriodEnd = subscription.cancel_at_period_end || false;
        
        // Get period dates
        const periodStart = subscription.current_period_start || 
                          subscription.items?.data?.[0]?.current_period_start ||
                          subscription.billing_cycle_anchor;
        const periodEnd = subscription.current_period_end || 
                        subscription.items?.data?.[0]?.current_period_end;
        
        if (periodStart) {
          user.subscriptionStartDate = new Date(periodStart * 1000);
        }
        
        if (periodEnd) {
          user.subscriptionEndDate = new Date(periodEnd * 1000);
        } else if (user.subscriptionStartDate && plan) {
          // Calculate end date from plan interval
          const endDate = new Date(user.subscriptionStartDate);
          if (plan.interval === 'month') {
            endDate.setMonth(endDate.getMonth() + plan.intervalCount);
          } else if (plan.interval === 'year') {
            endDate.setFullYear(endDate.getFullYear() + plan.intervalCount);
          }
          user.subscriptionEndDate = endDate;
        }
        
      } catch (error) {
        // Set default dates if retrieval fails
        user.subscriptionStartDate = new Date();
        const endDate = new Date();
        endDate.setMonth(endDate.getMonth() + 1);
        user.subscriptionEndDate = endDate;
      }
    }

    await user.save();
    
  } catch (error) {
    console.error('Error in handleCheckoutCompleted:', error);
  }
};

const handleSubscriptionCreated = async (subscription) => {
  try {
    // Find user by customer ID or metadata
    let user = await User.findOne({ stripeCustomerId: subscription.customer });
    
    if (!user && subscription.metadata?.userId) {
      user = await User.findById(subscription.metadata.userId);
    }
    
    if (!user) {
      return;
    }

    // Find plan
    const plan = await Plan.findById(subscription.metadata.planId);
    
    // Update subscription details
    user.stripeSubscriptionId = subscription.id;
    user.stripeCustomerId = subscription.customer;
    user.subscriptionStatus = subscription.status;
    user.cancelAtPeriodEnd = subscription.cancel_at_period_end || false;
    
    // Link to plan
    if (plan) {
      user.planId = plan._id;
      user.currentPlanName = plan.name;
      user.planPriceId = plan.stripePriceId;
    }
    
    // Get period dates
    const periodStart = subscription.current_period_start || 
                      subscription.items?.data?.[0]?.current_period_start;
    const periodEnd = subscription.current_period_end || 
                    subscription.items?.data?.[0]?.current_period_end;
    
    if (periodStart) {
      user.subscriptionStartDate = new Date(periodStart * 1000);
    }
    
    if (periodEnd) {
      user.subscriptionEndDate = new Date(periodEnd * 1000);
    } else if (user.subscriptionStartDate && plan) {
      const endDate = new Date(user.subscriptionStartDate);
      if (plan.interval === 'month') {
        endDate.setMonth(endDate.getMonth() + plan.intervalCount);
      } else if (plan.interval === 'year') {
        endDate.setFullYear(endDate.getFullYear() + plan.intervalCount);
      }
      user.subscriptionEndDate = endDate;
    }
    
    await user.save();
    
  } catch (error) {
    console.error('Error in handleSubscriptionCreated:', error);
  }
};

const handleSubscriptionUpdated = async (subscription) => {
  try {
    // Find user
    let user = await User.findOne({ stripeCustomerId: subscription.customer });
    
    if (!user) {
      user = await User.findOne({ stripeSubscriptionId: subscription.id });
    }
    
    if (!user && subscription.metadata?.userId) {
      user = await User.findById(subscription.metadata.userId);
    }
    
    if (!user) {
      return;
    }

    // Update customer ID if missing
    if (!user.stripeCustomerId && subscription.customer) {
      user.stripeCustomerId = subscription.customer;
    }
    
    // Update subscription status
    user.subscriptionStatus = subscription.status;
    user.cancelAtPeriodEnd = subscription.cancel_at_period_end;
    
    // Get period dates
    const periodEnd = subscription.current_period_end || 
                    subscription.items?.data?.[0]?.current_period_end;
    const periodStart = subscription.current_period_start || 
                      subscription.items?.data?.[0]?.current_period_start;
    
    if (periodEnd) {
      user.subscriptionEndDate = new Date(periodEnd * 1000);
    }
    
    if (periodStart) {
      user.subscriptionStartDate = new Date(periodStart * 1000);
    }
    
    // Update plan if changed
    const priceId = subscription.items.data[0].price.id

const stripePriceId = subscription.items.data[0].price.id
const stripePlan = await Plan.findOne({ stripePriceId })

// If NO pending plan → upgrade case
if (!user.pendingPlanId && stripePlan) {
  user.planId = stripePlan._id
  user.currentPlanName = stripePlan.name
  user.planPriceId = stripePlan.stripePriceId
}


if (
  user.pendingPlanId &&
  user.pendingPlanStartDate &&
  subscription.current_period_start * 1000 >= user.pendingPlanStartDate.getTime()
) {
  const pendingPlan = await Plan.findById(user.pendingPlanId)
  if (pendingPlan) {
    user.planId = pendingPlan._id
    user.currentPlanName = pendingPlan.name
    user.planPriceId = pendingPlan.stripePriceId
  }

  user.pendingPlanId = null
  user.pendingPlanStartDate = null
}


    
    // Handle cancellation statuses
    if (subscription.status === 'canceled') {
      user.currentPlanName = null;
      user.stripeSubscriptionId = null;
      user.planId = null;
      user.planPriceId = null;
      user.cancelAtPeriodEnd = false;
      user.subscriptionStatus = 'canceled';
    } else if (subscription.cancel_at_period_end) {
      user.subscriptionStatus = 'active_canceling';
    } else if (subscription.status === 'active') {
      user.cancelAtPeriodEnd = false;
      user.subscriptionStatus = 'active';
    }
    
    await user.save();
    
  } catch (error) {
    console.error('Error in handleSubscriptionUpdated:', error);
  }
};

const handleSubscriptionDeleted = async (subscription) => {
  try {
    let user = await User.findOne({ stripeCustomerId: subscription.customer });
    
    if (!user && subscription.metadata?.userId) {
      user = await User.findById(subscription.metadata.userId);
    }
    
    if (!user) {
      return;
    }

    // Clear subscription data
    user.subscriptionStatus = 'canceled';
    user.currentPlanName = null;
    user.stripeSubscriptionId = null;
    user.planId = null;
    user.planPriceId = null;
    user.cancelAtPeriodEnd = false;
    
    await user.save();
    
  } catch (error) {
    console.error('Error in handleSubscriptionDeleted:', error);
  }
};
 
const handlePaymentSucceeded = async (invoice) => {
  try {
    let user = await User.findOne({ stripeCustomerId: invoice.customer });
    
    if (!user && invoice.subscription) {
      user = await User.findOne({ stripeSubscriptionId: invoice.subscription });
    }
    
    if (!user && invoice.metadata?.userId) {
      user = await User.findById(invoice.metadata.userId);
    }
    
    if (user) {
      // Update status if was past_due
      if (user.subscriptionStatus === 'past_due') {
        user.subscriptionStatus = 'active';
      }
      
      // Update end date from invoice
      if (invoice.period_end) {
        user.subscriptionEndDate = new Date(invoice.period_end * 1000);
      }
      
      await user.save();
    }
  } catch (error) {
    console.error('Error in handlePaymentSucceeded:', error);
  }
};

const handlePaymentFailed = async (invoice) => {
  try {
    const user = await User.findOne({ stripeCustomerId: invoice.customer });
    
    if (user) {
      user.subscriptionStatus = 'past_due';
      await user.save();
    }
  } catch (error) {
    console.error('Error in handlePaymentFailed:', error);
  }
};

module.exports = {
  handleWebhook,
  handleCheckoutCompleted,
  handleSubscriptionCreated,
  handleSubscriptionUpdated,
  handleSubscriptionDeleted,
  handlePaymentSucceeded,
  handlePaymentFailed
};