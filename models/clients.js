const mongoose = require("mongoose");

const clientSchema = new mongoose.Schema({
  clientName: { type: String, required: true },
  clientEmail: { type: String, required: true, unique: true },
  dob: { type: Date },
  clientNumber: { type: String, required: true },
  clientAddress: { type: String },
  policyId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Policy',
    default: null 
  },
  carrierId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Carrier',
    default: null 
  },

}, { timestamps: true }); 

module.exports = mongoose.model("Clients", clientSchema);
