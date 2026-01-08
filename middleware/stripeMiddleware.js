// middleware/requireActivePlan.js
const User = require("../models/User");
const Policy = require("../models/policy");

module.exports = async function requireActivePlan(req, res, next) {
  try {
    // Check if user is authenticated first
    if (!req.user || !req.user.id) {
      return res.status(401).json({
        success: false,
        code: "NOT_AUTHENTICATED",
        message: "User not authenticated"
      });
    }

    const user = await User.findById(req.user.id).populate("planId");

    if (!user) {
      return res.status(404).json({
        success: false,
        code: "USER_NOT_FOUND",
        message: "User not found"
      });
    }

    // 1. Check if user has a plan
    if (!user.planId) {
      return res.status(403).json({
        success: false,
        code: "NO_PLAN",
        message: "Please subscribe to a plan first to access this feature"
      });
    }

    // 2. Check if subscription is active
    if (!["active", "trialing"].includes(user.subscriptionStatus)) {
      return res.status(403).json({
        success: false,
        code: "INACTIVE_SUBSCRIPTION",
        message: "Your subscription is not active. Please renew your subscription."
      });
    }

    // 3. Check if subscription has expired
    if (user.subscriptionEndDate && new Date() > user.subscriptionEndDate) {
      return res.status(403).json({
        success: false,
        code: "SUBSCRIPTION_EXPIRED",
        message: "Your subscription has expired. Please renew."
      });
    }

    // 4. Find policy feature in plan
    const policyFeature = user.planId.feature?.find(
      f => f.name === "Can add policies"
    );

    if (!policyFeature) {
      return res.status(403).json({
        success: false,
        code: "FEATURE_NOT_INCLUDED",
        message: "Your plan does not include policy creation feature"
      });
    }

    // 5. Check if feature is included
    if (!policyFeature.included) {
      return res.status(403).json({
        success: false,
        code: "FEATURE_DISABLED",
        message: "Policy creation is not available in your current plan"
      });
    }

    // 6. If no limit or unlimited (-1), allow access
    if (!policyFeature.limit || policyFeature.limit === -1) {
      req.user.remainingPolicyCount = null; // unlimited
      return next();
    }

    // 7. Calculate current policy count
    const currentPolicyCount = await Policy.countDocuments({
      agentId: req.user.id
    });

    req.user.policyLimit = policyFeature.limit;
    req.user.currentPolicyCount = currentPolicyCount;
    req.user.remainingPolicyCount = policyFeature.limit - currentPolicyCount;

    // 8. Check if limit reached
    if (currentPolicyCount >= policyFeature.limit) {
      return res.status(403).json({
        success: false,
        code: "POLICY_LIMIT_REACHED",
        message: `You have reached your policy limit (${policyFeature.limit}). Please upgrade your plan to add more policies.`,
        limit: policyFeature.limit,
        current: currentPolicyCount
      });
    }
 
    next();

  } catch (err) {
    console.error("requireActivePlan error:", err);
    res.status(500).json({ 
      success: false,
      message: "Server error checking subscription status" 
    });
  }
};