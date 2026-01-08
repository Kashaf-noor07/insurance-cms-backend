require("dotenv").config();
const User =  require("../models/User")
const Clients = require("../models/clients")
const bcrypt = require("bcrypt")
const Policy = require("../models/policy")
const Carrier = require ("../models/carrier")


exports.addClient = async (req, res) => {
  try {
    const {
      clientName,
      clientEmail,
      dob,
      clientNumber,
      clientAddress,
      policyId,
      carrierId
    } = req.body;

    const existingUser = await Clients.findOne({ clientEmail });
    if (existingUser) {
      return res.status(400).json({ message: "Email already registered" });
    }

    // Check if policyId exists and is valid
    if (policyId && policyId.trim() !== "") {
      const policyExists = await Policy.findById(policyId);
      if (!policyExists) {
        return res.status(404).json({ message: "Policy not found." });
      }
    }

    // Check if carrierId exists and is valid
    if (carrierId && carrierId.trim() !== "") {
      const carrierExists = await Carrier.findById(carrierId);
      if (!carrierExists) {
        return res.status(404).json({ message: "Carrier not found." });
      }
    }

    const newClient = new Clients({
      clientName,
      clientEmail,
      dob,
      clientNumber,
      clientAddress,
      policyId: policyId && policyId.trim() !== "" ? policyId : null,
      carrierId: carrierId && carrierId.trim() !== "" ? carrierId : null,
    });

    await newClient.save();
    res.status(201).json({ 
      message: "Client added successfully", 
      client: newClient 
    });
  } catch (err) {
    console.error("Error in adding client", err);
    
    // More specific error messages
    if (err.name === 'CastError') {
      return res.status(400).json({ 
        message: "Invalid ID format provided for policy or carrier" 
      });
    }
    
    res.status(500).json({ 
      message: "Server error while adding client",
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}
//fetch policies
exports.getClientTable = async (req, res) => {
  try {
    const clients = await Clients.find() 
     .populate("policyId", "policyName ")
     .populate("carrierId", "carrierName ")
     .sort({ createdAt: -1 });
      res.json(clients);
  } catch (err) {
    console.error("Error fetching clients for the table:", err);
    res.status(500).json({ error: err.message });
  }
};

exports.updateClient = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      clientName,
      clientEmail,
      dob,
      clientNumber,
      clientAddress,
      policyId,
      carrierId,
    } = req.body;

    // Find the existing client
    const client = await Clients.findById(id);
    if (!client) {
      return res.status(404).json({ message: "Client not found" });
    }

    // Check if policyId is provided and valid (not empty string)
    if (policyId && policyId.trim() !== "") {
      const policyExists = await Policy.findById(policyId);
      if (!policyExists) {
        return res.status(404).json({ message: "Policy not found." });
      }
    }

    // Check if carrierId is provided and valid (not empty string)
    if (carrierId && carrierId.trim() !== "") {
      const carrierExists = await Carrier.findById(carrierId);
      if (!carrierExists) {
        return res.status(404).json({ message: "Carrier not found." });
      }
    }

    // Prepare update object, converting empty strings to null
    const updateData = {
      clientName,
      clientEmail,
      dob,
      clientNumber,
      clientAddress,
      // Convert empty string to null for ObjectId fields
      policyId: policyId && policyId.trim() !== "" ? policyId : null,
      carrierId: carrierId && carrierId.trim() !== "" ? carrierId : null,
    };

    // Filter out undefined/null values to avoid overwriting with null when not provided
    const filteredUpdateData = Object.fromEntries(
      Object.entries(updateData).filter(([_, value]) => value !== undefined)
    );

    const updatedClient = await Clients.findByIdAndUpdate(
      id,
      filteredUpdateData,
      { new: true }
    ).populate('policyId').populate('carrierId');

    if (!updatedClient) {
      return res.status(404).json({ message: "Client not found" });
    }

    res.status(200).json({
      message: "Client updated successfully",
      client: updatedClient,
    });
  } catch (error) {
    console.error("Error updating client:", error);
    
    // Provide better error messages
    if (error.name === 'CastError') {
      if (error.path === 'policyId' || error.path === 'carrierId') {
        return res.status(400).json({ 
          message: `Invalid ${error.path} format. Please select a valid option.` 
        });
      }
      return res.status(400).json({ 
        message: "Invalid ID format provided." 
      });
    }
    
    res.status(500).json({ 
      message: "Server error while updating client",
      error: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
};
  //clientDetails page
exports.getClientWithPolicy = async (req, res) => {
  try {
    const clientId = req.params.id;

    // populate policy
    const client = await Clients.findById(clientId)
    .populate("policyId", "policyName policyPlan effectiveDate renewalDate isPremium" )
    .populate("carrierId", "carrierName phone portalLink" );

    if (!client) {
      return res.status(404).json({ message: "Client not found" });
    }

    res.json({ client });
  } catch (error) {
    console.error("Error fetching client details:", error);
    res.status(500).json({ message: "Server error" });
  }
};

//to get clients in the appointment form
exports.getClientForAppointmentForm = async (req, res) => {
  try {
    const clients = await Clients.find().select("clientName clientEmail");
    res.status(200).json({ success: true, clients });
  } catch (err) {
    console.error("Error fetching Clients for Appointment Form :", err);
    res.status(500).json({ message: err.message });
  }
};


// Get total clients and monthly clients
exports.getTotalClients = async (req, res) => {
  try {
    
   
    const totalClients = await Clients.countDocuments();

    
    const monthlyClientsAggregation = await Clients.aggregate([
      {
        $group: {
          _id: { $month: "$createdAt" }, 
          count: { $sum: 1 },
        },
      },
    ]);

    
    const monthlyClients = Array(12).fill(0);

    // Fill counts from aggregation
    monthlyClientsAggregation.forEach((item) => {
      monthlyClients[item._id - 1] = item.count; 
    });

    res.json({ totalClients, monthlyClients });
  } catch (err) {
    console.error("Error fetching total clients", err);
    res.status(500).json({ message: "Server Error" });
  }
};

//clients that have policy 
exports.getClientsHavingPolicy = async (req, res) => {
  try {
    // Correct way to query for ObjectId field that's not empty/null
    const clientsWithPolicyCount = await Clients.countDocuments({
      $and: [
        { policyId: { $exists: true } },
        { 
          $or: [
            { policyId: { $ne: null } },
            { policyId: { $type: "objectId" } } // Only ObjectId type
          ]
        }
      ]
    });

    res.json({
      success: true,
      clientsWithPolicyCount,
      message: `Found ${clientsWithPolicyCount} clients with policies`
    });
  } catch (error) {
    console.error("Error fetching clients having policy count:", error);
    res.status(500).json({
      success: false,
      message: "Server error while fetching clients having policy data"
    });
  }
};