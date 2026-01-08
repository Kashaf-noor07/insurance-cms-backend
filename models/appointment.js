const mongoose = require("mongoose");

const AppointmentSchema = new mongoose.Schema(
  {
    appointmentName: {type:String , required:true},
    agentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: "Clients", required: true },
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    duration: { type: Number }, 
    type: {
      type: String,
      enum: ["Phone Call", "Home Visit","Seminar"],
      required: true,
    },
    location: { type: String, required: true },
    status: {
      type: String,
      enum: ["Pending", "Scheduled", "Completed","Canceled"],
      default: "Pending",
      required: true,
    },
    notes: { type: [String], default: [] }, 
    confirmed: {type :Boolean , default: true},
    
  
    googleEventId: { type: String }, 
    calendarSynced: { type: Boolean, default: false }, 
    calendarLink: { type: String }, 
  },
  { timestamps: true }
);

module.exports = mongoose.model("Appointment", AppointmentSchema);