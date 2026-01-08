const PLAN_LEVELS = {
  free: 0,
  silver: 1,
  gold: 2,
  platinum: 3,
};

const PRICE_ID_TO_PLAN = {
  [process.env.STRIPE_SILVER_PRICE_ID]: "silver",
  [process.env.STRIPE_GOLD_PRICE_ID]: "gold",
  [process.env.STRIPE_PLATINUM_PRICE_ID]: "platinum",
};

module.exports = { PLAN_LEVELS, PRICE_ID_TO_PLAN };
