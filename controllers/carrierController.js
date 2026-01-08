require("dotenv").config();
const User =  require("../models/User")
const Clients = require("../models/clients")
const bcrypt = require("bcrypt")
const Policy = require("../models/policy")
const Carrier = require("../models/carrier");

exports.createCarrier = async (req, res) => {
  try {
    const {
      carrierName,
      phone,
      portalLink,
    } = req.body;

    if (!carrierName || !phone || !portalLink ) {
      return res.status(400).json({
        success: false,
        message: "All fields marked as required must be filled.",
      });
    }

   

    const existingCarrier = await Carrier.findOne({ carrierName });
    if (existingCarrier) {
      return res.status(409).json({
        success: false,
        message: "Carrier with this name already exists.",
      });
    }

  
  

    const newCarrier = new Carrier({
      carrierName,
      phone,
      portalLink,
     
    });

    await newCarrier.save();

    res.status(201).json({
      success: true,
      message: "Carrier created successfully!",
      carrier: newCarrier,
    });
  } catch (error) {
    console.error("Error creating Carrier:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};


//update carrier
exports.updateCarrier = async (req, res) => {
  try {
    const carrierId = req.params.id;

    const {
      carrierName,
    
      phone,
      portalLink,
      
    } = req.body;

  
    if (!carrierName || !phone || !portalLink ) {
      return res.status(400).json({
        success: false,
        message: "All fields marked as required must be filled.",
      });
    }




    const nameExists = await Carrier.findOne({
      carrierName,
      _id: { $ne: carrierId },
    });

    if (nameExists) {
      return res.status(409).json({
        success: false,
        message: "Carrier with this name already exists.",
      });
    }

  
  
    const updatedCarrier = await Carrier.findByIdAndUpdate(
      carrierId,
      {
        carrierName,
        phone,
        portalLink,
        
      },
      { new: true, runValidators: true }
    );

    if (!updatedCarrier) {
      return res.status(404).json({
        success: false,
        message: "Carrier not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Carrier updated successfully!",
      carrier: updatedCarrier,
    });
  } catch (error) {
    console.error("Error updating Carrier:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};


exports.getCarrierTable= async(req,res) =>{
  try {
    const carriers= await Carrier.find()
     .sort({ createdAt: -1 });
      res.json(carriers);
  } catch (err) {
    console.error("error fetching carrier table", err)
    res.status(500).json({error : err.message})
  }
}
//get ccarier to policy and client table 
exports.getCarrierForOtherForm = async (req, res) => {
  try {
    const carriers = await Carrier.find().select("carrierName");
    res.status(200).json({ success: true, carriers });
  } catch (err) {
    console.error("Error fetching carriers:", err);
    res.status(500).json({ message: err.message });
  }
};
