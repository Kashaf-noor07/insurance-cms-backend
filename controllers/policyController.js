require("dotenv").config();
const User =  require("../models/User")
const Clients = require("../models/clients")
const bcrypt = require("bcrypt")
const Policy = require("../models/policy");
const Carrier = require("../models/carrier")

 

exports.addPolicy = async (req, res) => {
  try {
    const {
      policyName,
      policyNumber,
      policyPlan,
      effectiveDate,
      renewalDate,
      premiumAmount,
      carrierId
    } = req.body;

    // Basic required check
    if (!policyName || !carrierId || !policyNumber || !policyPlan || !effectiveDate || !renewalDate) {
      return res.status(400).json({ 
        success: false,
        message: "All required fields must be filled." 
      });
    }

    // Get user with plan details
    const user = await User.findById(req.user.id).populate('planId');
    
    // Check subscription and limit
    if (user.planId) {
      const policyFeature = user.planId.feature?.find(
        f => f.name === "Can add policies"
      );

      if (policyFeature && policyFeature.included && policyFeature.limit !== -1) {
        const currentCount = await Policy.countDocuments({ agentId: req.user.id });
        
        if (currentCount >= policyFeature.limit) {
          return res.status(403).json({
            success: false,
            code: "POLICY_LIMIT_REACHED",
            message: `Cannot add policy. You have reached your limit of ${policyFeature.limit} policies.`,
            limit: policyFeature.limit,
            current: currentCount
          });
        }
      }
    }

    // Check carrier exists
    const carrierExists = await Carrier.findById(carrierId);
    if (!carrierExists) {
      return res.status(404).json({ 
        success: false,
        message: "Carrier not found." 
      });
    }

    const agentId = req.user.id;

    // Premium logic
    let isPremium = false;
    let finalPremiumAmount = 0;

    if (premiumAmount && Number(premiumAmount) > 0) {
      isPremium = true;
      finalPremiumAmount = Number(premiumAmount);
    }

    // Create policy
    const policy = await Policy.create({
      policyName,
      policyNumber,
      policyPlan,
      effectiveDate,
      renewalDate,
      premiumAmount: finalPremiumAmount,
      isPremium,
      carrierId,
      agentId,
    });

    // Calculate new count and remaining
    const newCount = await Policy.countDocuments({ agentId: req.user.id });
    const policyFeature = user.planId?.feature?.find(f => f.name === "Can add policies");
    const remaining = policyFeature?.limit === -1 
      ? null 
      : (policyFeature?.limit || 0) - newCount;

    res.status(201).json({
      success: true,
      message: "Policy added successfully",
      data: policy,
      policyCount: newCount,
      remainingPolicyCount: remaining,
      limitInfo: {
        limit: policyFeature?.limit,
        current: newCount,
        isUnlimited: policyFeature?.limit === -1
      }
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({
        success: false,
        message: "Policy name or policy number already exists.",
      });
    }

    res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

exports.getPolicyLimitCheck = async (req, res) => {
  try {
    // console.log("=== getPolicyLimitCheck called ===");
    // console.log("User ID from req.user:", req.user?.id);
    // console.log("User object:", req.user);
    
    const user = await User.findById(req.user.id).populate('planId');
    // console.log("User found in DB:", user?.email);
    // console.log("User planId:", user?.planId);
    // console.log("User subscriptionStatus:", user?.subscriptionStatus);

    // Check if user has a plan
    if (!user.planId) {
      // console.log("No plan found for user");
      return res.json({
        success: true,
        hasPlan: false,
        message: "No subscription plan found"
      });
    }

    // Check subscription status
    if (!["active", "trialing"].includes(user.subscriptionStatus)) {
      // console.log("Subscription not active:", user.subscriptionStatus);
      return res.json({
        success: true,
        hasPlan: true,
        hasActiveSubscription: false,
        subscriptionStatus: user.subscriptionStatus,
        message: "Subscription is not active"
      });
    }

    // Check subscription end date
    if (user.subscriptionEndDate && new Date() > user.subscriptionEndDate) {
      // console.log("Subscription expired:", user.subscriptionEndDate);
      return res.json({
        success: true,
        hasPlan: true,
        hasActiveSubscription: false,
        subscriptionStatus: 'expired',
        message: "Subscription has expired"
      });
    }

    // Find policy feature
    const policyFeature = user.planId.feature?.find(
      f => f.name === "Can add policies"
    );
    // console.log("Policy feature found:", policyFeature);

    if (!policyFeature || !policyFeature.included) {
      // console.log("No policy feature or not included");
      return res.json({
        success: true,
        hasPlan: true,
        hasActiveSubscription: true,
        canAddPolicies: false,
        message: "Your plan doesn't include policy creation"
      });
    }

    // Calculate current count
    const currentPolicyCount = await Policy.countDocuments({ 
      agentId: req.user.id 
    });
    // console.log("Current policy count:", currentPolicyCount);

    const response = {
      success: true,
      hasPlan: true,
      hasActiveSubscription: true,
      canAddPolicies: true,
      planName: user.planId.name,
      planDescription: user.planId.description,
      policyLimit: policyFeature.limit,
      currentPolicyCount: currentPolicyCount,
      remainingPolicyCount: policyFeature.limit === -1 ? 
        null : 
        policyFeature.limit - currentPolicyCount,
      isUnlimited: policyFeature.limit === -1,
      canAddMore: policyFeature.limit === -1 || 
                 currentPolicyCount < policyFeature.limit,
      subscriptionDetails: {
        status: user.subscriptionStatus,
        startDate: user.subscriptionStartDate,
        endDate: user.subscriptionEndDate,
        isCanceled: user.cancelAtPeriodEnd
      }
    };

    // console.log("Response:", response);
    res.json(response);

  } catch (error) {
    console.error('Policy limit status error:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to get policy limit status',
      details: error.message 
    });
  }
}



//to get policy to table 
exports.getPolicyTable = async (req,res) =>{
    try {
          const policies = await Policy.find({
      agentId: req.user.id, 
    })
          .populate("carrierId", "carrierName ")
        .sort({ createdAt: -1 });
         res.status(200).json({ policies });
    } catch (err) {
        console.error("Error in fetching policies to policy table",err);
        res.status(500).json({message: err.message});
      }
}
//update the policy 
exports.updatePolicy = async (req, res) => {
  try {
    const { id } = req.params;

    const {
      policyName,
      policyNumber,
      policyPlan,
      effectiveDate,
      renewalDate,
      premiumAmount,
      carrierId,
    } = req.body;

    const policy = await Policy.findById(id);
    if (!policy) {
      return res.status(404).json({ message: "Policy not found" });
    }

    // check duplicate policy name (exclude self)
    if (policyName) {
      const existingPolicy = await Policy.findOne({
        policyName,
        _id: { $ne: id },
      });
      if (existingPolicy) {
        return res.status(400).json({
          message: "Policy name is already in use",
        });
      }
    }

    // validate carrier if provided
    if (carrierId) {
      const carrierExists = await Carrier.findById(carrierId);
      if (!carrierExists) {
        return res.status(404).json({ message: "Carrier not found." });
      }
      policy.carrierId = carrierId;
    }

    // premium logic (same as add)
    let isPremium = false;
    let finalPremiumAmount = 0;

    if (premiumAmount && Number(premiumAmount) > 0) {
      isPremium = true;
      finalPremiumAmount = Number(premiumAmount);
    }

    // update fields
    policy.policyName = policyName ?? policy.policyName;
    policy.policyNumber = policyNumber ?? policy.policyNumber;
    policy.policyPlan = policyPlan ?? policy.policyPlan;
    policy.effectiveDate = effectiveDate ?? policy.effectiveDate;
    policy.renewalDate = renewalDate ?? policy.renewalDate;
    policy.isPremium = isPremium;
    policy.premiumAmount = finalPremiumAmount;

    await policy.save();

    res.status(200).json({
      message: "Policy updated successfully",
      policy,
    });

  } catch (err) {
    console.error("Error in updating policy:", err);
    res.status(500).json({ message: err.message });
  }
};


exports.togglePolicyPremium = async (req, res) => {
  try {
    const { premiumAmount } = req.body;

    const policy = await Policy.findById(req.params.id);
    if (!policy) {
      return res.status(404).json({ message: "Policy not found" });
    }

    let isPremium = false;
    let finalPremiumAmount = 0;

    if (premiumAmount && Number(premiumAmount) > 0) {
      isPremium = true;
      finalPremiumAmount = Number(premiumAmount);
    }

    policy.isPremium = isPremium;
    policy.premiumAmount = finalPremiumAmount;

    await policy.save();

    res.status(200).json({
      success: true,
      message: isPremium
        ? "Policy marked as Premium"
        : "Policy marked as Non-Premium",
      policy,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
};


exports.getPolicyForClientForm = async (req, res) => {
  try {
    const policies = await Policy.find().select("policyName policyPlan");
    res.status(200).json({ success: true, policies });
  } catch (err) {
    console.error("Error fetching policies:", err);
    res.status(500).json({ message: err.message });
  }
};


//renewal date is in 30days// Policies whose renewal date is within next 30 days + monthly aggregation
exports.getUpcomingPolicyRenewalsStats = async (req, res) => {
  try {
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    const next30Days = new Date()
    next30Days.setDate(today.getDate() + 30)
    next30Days.setHours(23, 59, 59, 999)

  
    const upcomingPolicies = await Policy.find({
      renewalDate: { $gte: today, $lte: next30Days },
    }).sort({ renewalDate: 1 })

    const totalUpcomingPolicies = upcomingPolicies.length

    
   const monthlyAggregation = await Policy.aggregate([
  {
    $match: {
      renewalDate: { $gte: today, $lte: next30Days },
    },
  },
  {
    $group: {
      _id: { $month: '$renewalDate' },
      count: { $sum: 1 },
    },
  },
])


    const monthlyPolicies = Array(12).fill(0)
    monthlyAggregation.forEach((item) => {
      monthlyPolicies[item._id - 1] = item.count
    })

    res.json({
      totalUpcomingPolicies,
      upcomingPolicies,
      monthlyPolicies,
    })
  } catch (err) {
    console.error('Error fetching policy renewal stats', err)
    res.status(500).json({ message: 'Server Error' })
  }
}

// Policies renewing today (count only)
exports.getTodaysPolicyRenewals = async (req, res) => {
  try {
    const startOfDay = new Date()
    startOfDay.setHours(0, 0, 0, 0)

    const endOfDay = new Date()
    endOfDay.setHours(23, 59, 59, 999)

    const totalTodayPolicyRenewals = await Policy.countDocuments({
      renewalDate: { $gte: startOfDay, $lte: endOfDay },
    })

    res.json({
      totalTodayPolicyRenewals,
    })
  } catch (err) {
    console.error('Error fetching today policy renewals', err)
    res.status(500).json({ message: 'Server Error' })
  }
}

exports.getPolicyDetails =async(req,res) => {
try {
   const policyId = req.params.id;
  
      // populate policy
      const policy = await Policy.findById(policyId).populate(
        "carrierId","carrierName phone portalLink"
      );
  
      if (!policy) {
        return res.status(404).json({ message: "policy not found" });
      }
  
      res.json({ policy });
} catch (err) {
  console.error("error fetching policy deatils" ,err)
  res.status(500).json({ message: 'Server Error' })
}
}