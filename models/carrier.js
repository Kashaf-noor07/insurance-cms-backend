const mongoose = require("mongoose");

const carrierSchema = new mongoose.Schema(
  {
    carrierName: { type: String, required: true },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    portalLink: {
      type: String,
      required: true,
      validate: {
        validator: (v) =>
          /^https?:\/\/[\w.-]+\.[a-z]{2,}/i.test(v),
        message: (props) => `${props.value} is not a valid URL!`,
      },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Carrier", carrierSchema);
