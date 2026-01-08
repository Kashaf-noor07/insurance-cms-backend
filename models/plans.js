// models/Plan.js
const mongoose = require('mongoose');

const planSchema = new mongoose.Schema({
  name: { 
    type: String, 
    required: true,
    trim: true
  },
  description: { 
    type: String, 
    required: true 
  },
  
  // Stripe IDs - these will be null until pushed to Stripe
  stripePriceId: { 
    type: String,
    default: null
  },
  stripeProductId: { 
    type: String,
    default: null
  },
  
  // Pricing
  amount: { 
    type: Number, 
    required: true // in cents (e.g., 1000 = $10.00)
  },
  currency: { 
    type: String, 
    default: 'usd',
    lowercase: true
  },
  
  // Billing interval
  interval: { 
    type: String, 
    enum: ['month', 'year'],
    default: 'month'
  },
  intervalCount: { 
    type: Number, 
    default: 1 
  },
  
 feature: [{
  name: {
    type: String,
    default: 'Can add policies',
    immutable: true
  },
  included: {
    type: Boolean,
    default: true,
    immutable: true
  },
  limit: {
    type: Number,
    required: true
  }
}],

  
  // Status flags
  isActive: { 
    type: Boolean, 
    default: false 
  },
  isPushedToStripe: {
    type: Boolean,
    default: false
  },
  

  metadata: { 
    type: Map, 
    of: String 
  },
  

}, { 
  timestamps: true 
});

// Virtual to check if plan can be edited/deleted
planSchema.virtual('isEditable').get(function() {
  return !this.isPushedToStripe;
});

// Ensure virtuals are included in JSON
planSchema.set('toJSON', { virtuals: true });
planSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Plan', planSchema);