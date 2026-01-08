// config/stripe.js
const Stripe = require('stripe');
const stripe = Stripe(process.env.STRIPE_SECRET_KEY);

// Plan configuration
const PLANS = {
  silver: {
    name: "Silver Plan",
    price: 1000, // $10.00 in cents
    priceId: process.env.STRIPE_SILVER_PRICE_ID || "price_silver_monthly",
    features: ["Can have client page"]
  },
  gold: {
    name: "Gold Plan",
    price: 2000, // $20.00
    priceId: process.env.STRIPE_GOLD_PRICE_ID || "price_gold_monthly",
    features: ["Can Add Clients", "Can Add policies"]
  },
  platinum: {
    name: "Platinum Plan",
    price: 3000, // $30.00
    priceId: process.env.STRIPE_PLATINUM_PRICE_ID || "price_platinum_monthly",
    features: ["All Gold Features", "Can fix Appointments", "Add Carriers"]
  }
};

module.exports = { stripe, PLANS };