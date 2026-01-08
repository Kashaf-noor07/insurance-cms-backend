// models/User.js
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  pnum: { type: Number, required: true },
  password: { type: String, required: true },
  role: { type: String, enum: ["admin", "agent"], default: "agent" },
  passwordChangedAt: { type: Date },
  isUserActive: { type: Boolean, default: false },
  isApproved: { type: Boolean, default: false },
  status: { 
    type: String, 
    enum: ["Pending", "Approved", "Denied", "Suspended"], 
    default: "Pending" 
  },
  lastLogin: { type: Date },

  // Stripe subscription fields
  stripeCustomerId: { type: String },
  stripeSubscriptionId: { type: String },
  subscriptionStatus: { 
    type: String, 
    enum: ["active", "canceled", "past_due", "incomplete", "trialing", "unpaid", "none"], 
    default: "none" 
  },
  

  planId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Plan',
    default: null
  },
  

  currentPlanName: { 
    type: String, 
    default: null 
  },
  
  
  planPriceId: { type: String, default: null },


  subscriptionStartDate: { 
    type: Date, 
    default: null 
  },
  subscriptionEndDate: { 
    type: Date, 
    default: null 
  },
  cancelAtPeriodEnd: { 
    type: Boolean, 
    default: false 
  },

}, { timestamps: true });

// Virtual to check if user has active subscription
userSchema.virtual('hasActiveSubscription').get(function() {
  return this.subscriptionStatus === 'active' || 
         this.subscriptionStatus === 'trialing';
});

// Ensure virtuals are included in JSON
userSchema.set('toJSON', { virtuals: true });
userSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model("User", userSchema);