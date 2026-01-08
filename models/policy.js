const mongoose = require("mongoose");

const PolicySchema = new mongoose.Schema({
    agentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  policyName: { type: String, unique:true, required: true },
  policyNumber: { type: Number,unique:true, required: true },
  effectiveDate : {type  :Date , required: true},
  renewalDate : {type  :Date , required: true},
  policyPlan:  {type: String,enum: ["Individual Health" , "Family Health" ,"Medicare", "Dental", "Vision"]  ,required: true,},
  isPremium :  { type: Boolean, default: false },
  premiumAmount:{type:Number ,default : 0},
  carrierId : { type: mongoose.Schema.Types.ObjectId,ref: "Carrier", required: true},
}, { timestamps: true }); 

module.exports = mongoose.model("Policy", PolicySchema); 

