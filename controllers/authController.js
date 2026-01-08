const User =  require("../models/User")
require("dotenv").config();
const bcrypt = require("bcrypt")
const jwt = require("jsonwebtoken")
const nodemailer = require("nodemailer")
const mongoose = require("mongoose")
const { sendEmail } = require("../utils.js/sendEmail");



exports.signup = async (req, res) => {
  try {
    const { name, email, pnum, password, role } = req.body;

    // Validate required fields
    if (!name || !email || !pnum || !password) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required fields: name, email, phone number, and password"
      });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address" 
      });
    }

    // Validate phone number (basic validation)
    if (pnum.toString().length < 12) {
      return res.status(400).json({
        success: false,
        message: "Phone number should be at least 12 digits"
      });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "User with this email already exists"
      });
    }

    // Check if this is the first user (will be admin)
    const userCount = await User.countDocuments();
    const isFirstUser = userCount === 0;

    // Determine user role and status based on whether it's the first user
    let userRole = role || "agent";
    let userStatus = "Pending";
    let isUserActive = false;
    let isApproved = false;

    // If this is the first user, make them admin with approved status
    if (isFirstUser) {
      userRole = "admin";
      userStatus = "Approved";
      isUserActive = true;
      isApproved = true;
      console.log("First user created as admin with auto-approved status");
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Create new user
    const newUser = new User({
      name,
      email,
      pnum,
      password: hashedPassword,
      role: userRole,
      status: userStatus,
      isUserActive,
      isApproved,
      passwordChangedAt: Date.now()
    });

   
    await newUser.save();

    
    const userResponse = newUser.toObject();
    delete userResponse.password;
    let message = "User registered successfully";
    if (isFirstUser) {
      message = "Admin user created successfully. You can now log in.";
    } else {
      message = "User registered successfully. Please wait for admin approval.";
    }

    return res.status(201).json({
      success: true,
      message,
      data: userResponse,
      requiresApproval: !isFirstUser
    });

  } catch (error) {
    console.error("Signup error:", error);


    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "User with this email already exists"
      });
    }

    if (error instanceof mongoose.Error.ValidationError) {
      const errors = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: "Validation error",
        errors
      });
    }

    return res.status(500).json({
      success: false,
      message: "Internal server error during signup",
      error: process.env.NODE_ENV === "development" ? error.message : undefined
    });
  }
};







exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    
    // Validate input
    if (!email || !password) {
      return res.status(400).json({ 
        success: false,
        error: "Email and password are required" 
      });
    }

    // Find user by email
    const user = await User.findOne({ email }).select('+password');
    
    // Check if user exists
    if (!user) {
      return res.status(401).json({ 
        success: false,
        error: "Invalid email or password" 
      });
    }

    // ✅ **ALL THREE CHECKS MUST PASS FOR LOGIN**
    
    // 1. Check if status is "Approved"
    if (user.status !== "Approved") {
      let errorMessage = "Account not approved";
      let details = "";
      
      switch (user.status) {
        case "Pending":
          errorMessage = "Account pending approval";
          details = "Your account is waiting for admin approval. Please contact administrator.";
          break;
        case "Denied":
          errorMessage = "Account denied";
          details = "Your account registration has been denied. Please contact administrator.";
          break;
        case "Suspended":
          errorMessage = "Account suspended";
          details = "Your account has been suspended. Please contact administrator for assistance.";
          break;
        default:
          details = "Your account status does not allow login.";
      }
      
      return res.status(403).json({ 
        success: false,
        error: errorMessage,
        message: details,
        code: "ACCOUNT_STATUS_" + user.status.toUpperCase(),
        status: user.status
      });
    }

    // 2. Check if isApproved is true
    if (!user.isApproved) {
      return res.status(403).json({ 
        success: false,
        error: "Account not approved",
        message: "Your account requires admin approval before you can login.",
        code: "ACCOUNT_NOT_APPROVED"
      });
    }

    // 3. Check if isUserActive is true
    if (!user.isUserActive) {
      return res.status(403).json({ 
        success: false,
        error: "Account deactivated",
        message: "Your account has been deactivated. Please contact administrator.",
        code: "ACCOUNT_DEACTIVATED"
      });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password);
    if (!isPasswordValid) {
      return res.status(401).json({ 
        success: false,
        error: "Invalid email or password" 
      });
    }
    
    // Update last login
    user.lastLogin = new Date();
    await user.save();

    // Generate JWT token
    const tokenPayload = {
      id: user._id,
      email: user.email,
      role: user.role,
      name: user.name,
      isApproved: user.isApproved,
      isUserActive: user.isUserActive,
      status: user.status
    };

    const token = jwt.sign(
      tokenPayload, 
      process.env.SECRET_KEY, 
      { expiresIn: process.env.JWT_EXPIRES_IN || "10h" }
    );

    // Send response
    res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          isApproved: user.isApproved,
          isUserActive: user.isUserActive,
          status: user.status
        }
      },
      token 
    });

  } catch (err) {
    console.error("Login error:", err);
    
    if (err.name === 'ValidationError') {
      return res.status(400).json({ 
        success: false,
        error: "Validation error",
        details: err.message 
      });
    }
    
    res.status(500).json({ 
      success: false,
      error: "Internal server error",
      message: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
};


exports.forgetPassword= async(req,res) =>{
  try {
    const {email} =  req.body;
    if(!email || email.trim() === ""){
      return res.status(400).json({ message : "Plz enter your email"})
    }
    const user = await User.findOne({email})
    if(!user){
      return res.status(404).json({ message : "User not found"})
    }

    const resetToken = jwt.sign({id : user._id}, process.env.SECRET_KEY , {expiresIn :"15m"})
    const link =   `${process.env.FRONTEND_URL}/#/reset-password/${resetToken}`

    const transporter = nodemailer.createTransport({
      service  : "gmail" ,
      auth :{
         user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      }
    });
        await transporter.sendMail({
      from: `"Ibex Stack globalsmtp2024@gmail.com"`,
      to: email,
      subject: "Password Reset Link",
      html: `
       <p>Hello ${user.name},</p>
        <p>Click the link below to reset your password:</p>
        <a href="${link}">${link}</a>
        <p>This link will expire in 15 minutes.</p>
       `,
    });
    res.status(200).json({ message: "Reset Link send successfully" });
    
  } catch (err) {
    console.error("Something went wrong with forget process", err);
    res.status(500).json({ error: err.message });
  }
}

exports.resetPassword = async (req, res) => {
  try {
    const { token } = req.params;
    const { password } = req.body;

    const decoded = jwt.verify(token, process.env.SECRET_KEY);
    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    const isSamePassword = await bcrypt.compare(password , user.password);
    if(isSamePassword){
      return res.status(400).json({ message: "New password cannot be same as old password." });
    }
    const hashed = await bcrypt.hash(password, 10);
    user.password = hashed;
    user.passwordChangedAt = new Date();
    await user.save();
    res.status(200).json({ message: "Password reset successful. Please login again." });
  } catch (err) {
    console.error("Error in updating password", err);
    res.status(500).json({ error: err.message });
  }
};

exports.getUserInfo = async(req,res) => {
try {
  const user =await User.findById(req.user.id).select("name email role")
  if(!user){
     return res.status(404).json({ message: "User not found" });
  }
  return res.status(200).json({user})
} catch (err) {
   console.error("Error fetching user data", err);
    res.status(500).json({ error: err.message });
}
}


//for editing user data
exports.editUserInfo= async (req,res) => {
  try {
    const userId = req.user.id;
    const {name , email} = req.body;

    if(!name || !email){
          return res.status(400).json({ message: "Name and Email is required" });
    }
    
    const emailExists = await User.findOne({email , _id :{$ne : userId}})
    if(emailExists){
       return res.status(400).json({ message: "Email is alraedy Exists" });
    }
    const updateUser = await User.findByIdAndUpdate(userId ,
      { name , email },
      {new : true}
    )
    if (!updateUser){
       return res.status(404).json({ message: "User not found" });
    }
   return res.status(200).json({
  message: "User updated successfully",
  user: {
    id: updateUser._id,
    name: updateUser.name,
    email: updateUser.email,
    role: updateUser.role,
  },
});
  } catch (err) {
     console.error("Error in editing data", err);
    res.status(500).json({ error: err.message });
  }
}




exports.updateUserPassword = async (req, res) => {
  try {
    const userId = req.user.id 
    const { oldPassword, newPassword, confirmPassword } = req.body

  
    if (!oldPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({ message: 'All fields are required.' })
    }

  
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ message: 'Passwords do not match.' })
    }

  
    const user = await User.findById(userId)
    if (!user) {
      return res.status(404).json({ message: 'User not found.' })
    }


    const isMatch = await bcrypt.compare(oldPassword, user.password)
    if (!isMatch) {
      return res.status(400).json({ message: 'Old password is incorrect.' })
    }

   
    const salt = await bcrypt.genSalt(10)
    user.password = await bcrypt.hash(newPassword, salt)
    await user.save()

    res.json({ message: 'Password changed successfully.' })
  } catch (error) {
    console.error('Password change error:', error)
    res.status(500).json({ message: 'Server error.' })
  }
}


exports.getAgents = async (req, res) => {
  try {
    const agents = await User.find({
      role: 'agent',
      status: { $in: ['Pending', 'Denied'] },
    })
      .select('name email status pnum isUserActive createdAt')
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: agents.length,
      agents,
    });
  } catch (err) {
    console.error('Error fetching agents:', err);
    res.status(500).json({
      success: false,
      message: 'Server error',
    });
  } 
};




exports.approveAgent = async (req, res) => {
  try {
    const agentId = req.params.id;

    const agent = await User.findById(agentId);
    if (!agent) {
      return res.status(404).json({ 
        success: false,
        message: "Agent not found" 
      });
    }

    // Check if already approved
    if (agent.status === "Approved") {
      return res.status(400).json({ 
        success: false,
        message: "Agent is already approved" 
      });
    }
    

    
    // Check if email already exists in system (active users)
    const existingUser = await User.findOne({ 
      email: agent.email,
      status: "Approved"
    });
    if (existingUser && existingUser._id.toString() !== agentId) {
      return res.status(400).json({
        success: false,
        message: "A user with this email already exists"
      });
    }

    // Update all three fields
    agent.isApproved = true;
    agent.isUserActive = true;
    agent.status = "Approved";
    // agent.approvedAt = new Date(); // Add this field to track when approved
    // agent.approvedBy = req.user.id; // Track who approved

    await agent.save();

   
    sendApprovalEmail(agent).catch(err => 
      console.error("Email sending failed:", err)
    );

    res.status(200).json({
      success: true,
      message: "Agent approved successfully",
      data: {
        id: agent._id,
        name: agent.name,
        email: agent.email,
        status: agent.status,
        isApproved: agent.isApproved,
        isUserActive: agent.isUserActive,
        approvedAt: agent.approvedAt
      }
    });

  } catch (error) {
    console.error("Approve agent error:", error);
    res.status(500).json({ 
      success: false,
      message: "Server error while approving agent"
    });
  }
};

// Email function (runs async)
const sendApprovalEmail = async (agent) => {
  const signupLink = `${process.env.FRONTEND_URL}/#/login`;
  
  await sendEmail(
    agent.email,
    "✅ Your Agent Account Has Been Approved!",
    `
    <div style="font-family: Arial, Helvetica, sans-serif; max-width: 520px; margin: 0 auto; padding: 20px; border: 1px solid #e6e6e6; border-radius: 8px; background: #ffffff;">
      
      <h2 style="color: #28a745; text-align: center; margin-bottom: 20px;">Welcome Aboard!</h2>

      <p style="font-size: 15px; color: #333; line-height: 1.6;">
        Dear <strong>${agent.name}</strong>,
      </p>

      <p style="font-size: 15px; color: #555; line-height: 1.6;">
        Great news! Your agent account has been <strong style="color:#28a745;">approved</strong>.  
        You can now log in to the system using your credentials.
      </p>

      <p style="font-size: 15px; color: #555; line-height: 1.6;">
        Please click the button below to log in and access your dashboard.
      </p>

      <div style="margin: 25px 0; text-align: center;">
        <a href="${signupLink}"
          style="background: #28a745; color: #fff; padding: 12px 24px; text-decoration: none; border-radius: 5px; font-size: 15px; font-weight: bold;">
          Login to Dashboard
        </a>
      </div>

      <p style="font-size: 14px; color: #555; line-height: 1.6; background: #f8f9fa; padding: 12px; border-radius: 5px;">
        <strong>Login Details:</strong><br>
        Email: ${agent.email}<br>
        Use the password you set during registration
      </p>

      <p style="font-size: 14px; color: #888; text-align: center; margin-top: 25px;">
        We're excited to have you with us.<br>
        <strong>${process.env.COMPANY_NAME || 'Your Company Team'}</strong>
      </p>

    </div>
    `
  );
};



exports.denyAgent = async (req, res) => {
  try {
    const agentId = req.params.id;
    const { reason } = req.body; // Optional reason for denial

    const agent = await User.findById(agentId);
    if (!agent) {
      return res.status(404).json({ 
        success: false,
        message: "Agent not found" 
      });
    }

    // Check if already denied
    if (agent.status === "Denied") {
      return res.status(400).json({ 
        success: false,
        message: "Agent is already denied" 
      });
    }

    // Check if already approved
    if (agent.status === "Approved") {
      return res.status(400).json({ 
        success: false,
        message: "Cannot deny an approved agent. Suspend instead." 
      });
    }


    // Check if already approved
    if (agent.status === "Suspended") {
      return res.status(400).json({ 
        success: false,
        message: "Cannot deny a Suspended agent" 
      });
    }

    // Update all three fields
    agent.isApproved = false;
    agent.isUserActive = false;
    agent.status = "Denied";
    // agent.deniedAt = new Date(); // Track when denied
    // agent.deniedBy = req.user.id; // Track who denied
    if (reason) agent.denialReason = reason; // Store reason if provided

    await agent.save();

    // Send denial email (async)
    sendDenialEmail(agent, reason).catch(err => 
      console.error("Email sending failed:", err)
    ); 

    res.status(200).json({
      success: true,
      message: "Agent denied successfully",
      data: {
        id: agent._id,
        name: agent.name,
        email: agent.email,
        status: agent.status,
        isApproved: agent.isApproved,
        isUserActive: agent.isUserActive,
        deniedAt: agent.deniedAt
      }
    });

  } catch (error) {
    console.error("Deny agent error:", error);
    res.status(500).json({ 
      success: false,
      message: "Server error while denying agent" 
    });
  }
};

// Email function (runs async)
const sendDenialEmail = async (agent, reason) => {
  await sendEmail(
    agent.email,
    "❌ Your Agent Application Update",
    `
    <div style="font-family: Arial, Helvetica, sans-serif; max-width: 520px; margin: 0 auto; padding: 20px; border: 1px solid #e6e6e6; border-radius: 8px; background: #ffffff;">
      
      <h2 style="color: #d9534f; text-align: center; margin-bottom: 20px;">Application Status Update</h2>

      <p style="font-size: 15px; color: #333; line-height: 1.6;">
        Dear <strong>${agent.name}</strong>,
      </p>

      <p style="font-size: 15px; color: #555; line-height: 1.6;">
        After careful review of your application, we regret to inform you that your agent invitation request has been <strong style="color:#d9534f;">declined</strong>.
      </p>

      ${reason ? `
      <p style="font-size: 15px; color: #555; line-height: 1.6; background: #f8f9fa; padding: 12px; border-radius: 5px;">
        <strong>Reason for denial:</strong><br>
        ${reason}
      </p>
      ` : ''}

      <p style="font-size: 15px; color: #555; line-height: 1.6;">
        This decision does not reflect your abilities or potential. You may consider reapplying in the future or contact our support team for more information.
      </p>

      <div style="margin: 25px 0; text-align: center;">
        <a href="mailto:${process.env.SUPPORT_EMAIL || 'support@example.com'}" 
          style="background: #6c757d; color: #fff; padding: 10px 22px; text-decoration: none; border-radius: 5px; font-size: 14px;">
          Contact Support
        </a>
      </div>

      <p style="font-size: 14px; color: #888; text-align: center; margin-top: 25px;">
        Thank you for your understanding.<br>
        <strong>${process.env.COMPANY_NAME || 'Your Company Team'}</strong>
      </p>

    </div>
    `
  );
};







// to get agents to the appointment form 
exports.getAgentsForAppointmentForm = async (req, res) => {
  try {
    const agents = await User.find({ role: "agent" }) 
      .select("name email");                           

    res.status(200).json({ success: true, agents });
  } catch (err) {
    console.error("Error fetching agents for Appointment Form:", err);
    res.status(500).json({ message: err.message });
  }
};



// get total invites for admin invitation table (AGENTS ONLY)
exports.getTotalInvitations = async (req, res) => {
  try {
  
    const totalInvites = await User.countDocuments({ role: 'agent' });

    // Monthly agent invitations
    const monthlyInvitesAggregation = await User.aggregate([
      {
        $match: {
          role: 'agent',
        },
      },
      {
        $group: {
          _id: { $month: '$createdAt' },
          count: { $sum: 1 },
        },
      },
      {
        $sort: { _id: 1 },
      },
    ]);

    // Prepare monthly array
    const monthlyInvites = Array(12).fill(0);
    monthlyInvitesAggregation.forEach((item) => {
      monthlyInvites[item._id - 1] = item.count;
    });

    res.status(200).json({
      success: true,
      totalInvites,
      monthlyInvites,
    });
  } catch (err) {
    console.error('Error fetching total invites', err);
    res.status(500).json({
      success: false,
      message: 'Server Error',
    });
  }
};







//approved agents 
exports.getApprovedAgents = async (req, res) => {
  try {
  
    const query = {
      role: "agent",
      status: "Approved",
      isUserActive: true,
      isApproved: true 
    };
    const approvedAgents = await User.find(query)
      .select("name email role status pnum isUserActive createdAt updatedAt") 
      .sort({ name: 1 }) 
      .lean();
    const response = {
      success: true,
      count: approvedAgents.length,
      data: approvedAgents,
      timestamp: new Date().toISOString()
    };

    return res.status(200).json(response);

  } catch (err) {
    console.error("Error in getApprovedAgents:", err);
    if (err.name === 'CastError') {
      return res.status(400).json({
        success: false,
        error: "Invalid query parameters"
      });
    }
    return res.status(500).json({
      success: false,
      error: "Server error while fetching agents",
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
}

exports.getTotalApprovedAgents = async (req, res) => {
  try {
    // Build match query
    const matchQuery = {
      status: "Approved",
      role :"agent"
      // isUserActive: true 
    };
    const totalApprovedAgents = await User.countDocuments(matchQuery);
    const monthlyApprovedAgentAggregation = await User.aggregate([
      {
        $match: matchQuery
      },
      {
        $group: {
          _id: { 
            month: { $month: "$createdAt" },
            year: { $year: "$createdAt" } 
          }, 
          count: { $sum: 1 },
        },
      },
      {
        $sort: { "_id.year": 1, "_id.month": 1 }
      }
    ]);

    const currentYear = new Date().getFullYear();
    const monthlyApprovedAgents = Array(12).fill(0);
    monthlyApprovedAgentAggregation.forEach((item) => {
      if (item._id.year === currentYear) {
        monthlyApprovedAgents[item._id.month - 1] = item.count;
      }
    });

    // Additional stats
    const today = new Date();
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const startOfYear = new Date(today.getFullYear(), 0, 1);

    const approvedThisMonth = await User.countDocuments({
      ...matchQuery,
      createdAt: { $gte: startOfMonth }
    });

    const approvedThisYear = await User.countDocuments({
      ...matchQuery,
      createdAt: { $gte: startOfYear }
    });

    res.json({ 
      success: true,
      data: {
        total: totalApprovedAgents,
        thisMonth: approvedThisMonth,
        thisYear: approvedThisYear,
        monthlyData: monthlyApprovedAgents,
        monthlyAggregation: monthlyApprovedAgentAggregation 
      },
      timestamp: new Date().toISOString()
    });

  } catch (err) {
    console.error("Error fetching total approved agents", err);
    res.status(500).json({ 
      success: false,
      message: "Server Error",
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
};



//suspendid agents 
exports.getSuspendedAgents = async (req, res) => {
  try {
  
    const query = {
      role: "agent",
      status: "Suspended",
      isUserActive: false,
      isApproved: true 
    };
    const suspendedAgents = await User.find(query)
      .select("name email role status pnum isUserActive createdAt updatedAt") 
      .sort({ name: 1 }) 
      .lean();
    const response = {
      success: true,
      count: suspendedAgents.length,
      data: suspendedAgents,
      timestamp: new Date().toISOString()
    };

    return res.status(200).json(response);

  } catch (err) {
    console.error("Error in suspendedAgents:", err);
    if (err.name === 'CastError') {
      return res.status(400).json({
        success: false,
        error: "Invalid query parameters"
      });
    }
    return res.status(500).json({
      success: false,
      error: "Server error while fetching agents",
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
};

exports.getTotalSuspendedAgents = async (req, res) => {
  try {
    // Build match query
    const matchQuery = {
      status: "Suspended",
      role :"agent"
      // isUserActive: true 
    };
    const totalSuspendedAgents = await User.countDocuments(matchQuery);
    const monthlySuspendedAgentAggregation = await User.aggregate([
      {
        $match: matchQuery
      },
      {
        $group: {
          _id: { 
            month: { $month: "$createdAt" },
            year: { $year: "$createdAt" } 
          }, 
          count: { $sum: 1 },
        },
      },
      {
        $sort: { "_id.year": 1, "_id.month": 1 }
      }
    ]);

    const currentYear = new Date().getFullYear();
    const monthlySuspendedAgents = Array(12).fill(0);
    monthlySuspendedAgentAggregation.forEach((item) => {
      if (item._id.year === currentYear) {
        monthlySuspendedAgents[item._id.month - 1] = item.count;
      }
    });

    // Additional stats
    const today = new Date();
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const startOfYear = new Date(today.getFullYear(), 0, 1);

    const suspendedThisMonth = await User.countDocuments({
      ...matchQuery,
      createdAt: { $gte: startOfMonth }
    });

    const suspendedThisYear = await User.countDocuments({
      ...matchQuery,
      createdAt: { $gte: startOfYear }
    });

    res.json({ 
      success: true,
      data: {
        totalSuspended: totalSuspendedAgents,
        thisMonth: suspendedThisMonth,
        thisYear: suspendedThisYear,
        monthlyDataSuspended: monthlySuspendedAgents,
        monthlyAggregation:monthlySuspendedAgentAggregation 
      },
      timestamp: new Date().toISOString()
    });

  } catch (err) {
    console.error("Error fetching total suspended agents", err);
    res.status(500).json({ 
      success: false,
      message: "Server Error",
      error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
};

//denied agents 
exports.getDeniedAgents = async (req, res) => {
  try {
  
    const query = {
     role: "agent",
      status: "Denied",
      isUserActive: false,
      isApproved: false 
    };

    const deniedAgents = await User.find(query)
      .select("name email role pnum status isUserActive createdAt updatedAt") 
      .sort({ name: 1 }) 
      .lean();
    
    const response = {
      success: true,
      count: deniedAgents.length,
      data: deniedAgents,
      timestamp: new Date().toISOString()
    };

    return res.status(200).json(response);

  } catch (err) {
    console.error("Error in deniedAgents:", err);
    if (err.name === 'CastError') {
      return res.status(400).json({
        success: false,
        error: "Invalid query parameters"
      });
    }
    return res.status(500).json({
      success: false,
      error: "Server error while fetching agents",
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
};


exports.getTotalDeniedAgents = async (req, res) => {
  try {
     // Build match query
     const matchQuery = {
      status: "Denied",
      role :"agent",
      isUserActive: false ,
      isApproved: false
     };
     const totalDeniedAgents = await User.countDocuments(matchQuery);
     const monthlyDeniedAgentAggregation = await User.aggregate([
       {
         $match: matchQuery
       },
       {
         $group: {
           _id: { 
             month: { $month: "$createdAt" },
             year: { $year: "$createdAt" } 
           }, 
           count: { $sum: 1 },
         },
       },
       {
         $sort: { "_id.year": 1, "_id.month": 1 }
       }
     ]);
 
     const currentYear = new Date().getFullYear();
     const monthlyDeniedAgents = Array(12).fill(0);
     monthlyDeniedAgentAggregation.forEach((item) => {
       if (item._id.year === currentYear) {
         monthlyDeniedAgents[item._id.month - 1] = item.count;
       }
     });
 
     // Additional stats
     const today = new Date();
     const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
     const startOfYear = new Date(today.getFullYear(), 0, 1);
 
     const deniedThisMonth = await User.countDocuments({
       ...matchQuery,
       createdAt: { $gte: startOfMonth }
     });
 
     const deniedThisYear = await User.countDocuments({
       ...matchQuery,
       createdAt: { $gte: startOfYear }
     });
 
     res.json({ 
       success: true,
       data: {
         totalDenied: totalDeniedAgents,
         thisMonth: deniedThisMonth,
         thisYear: deniedThisYear,
         monthlyDataDenied: monthlyDeniedAgents,
         monthlyAggregation:monthlyDeniedAgentAggregation 
       },
       timestamp: new Date().toISOString()
     });
 
   } catch (err) {
     console.error("Error fetching total denied agents", err);
     res.status(500).json({ 
       success: false,
       message: "Server Error",
       error: process.env.NODE_ENV === 'development' ? err.message : undefined
     });
   }
};

//for toggel active and inactive // Toggle agent active status with confirmation check
exports.toggleAgentStatus = async (req, res) => {
  try {
    
    const agentId = req.params.id; 
    
  
    const { isUserActive, confirm } = req.body;

 

    // Validate input
    if (typeof isUserActive !== 'boolean') {
      return res.status(400).json({
        success: false,
        error: "isUserActive must be a boolean value"
      });
    }

    // Validate agentId is a valid MongoDB ObjectId
    if (!mongoose.Types.ObjectId.isValid(agentId)) {
      return res.status(400).json({
        success: false,
        error: "Invalid agent ID format",
        details: `Received: ${agentId}`
      });
    }

    // Find the agent by ID
    const agent = await User.findById(agentId);
    
    
    
    if (!agent) {
      return res.status(404).json({
        success: false,
        error: "Agent not found",
        debug: {
          searchedId: agentId,
          isObjectIdValid: mongoose.Types.ObjectId.isValid(agentId)
        }
      });
    }

    // Check if the found user is actually an agent
    if (agent.role !== "agent") {
      return res.status(400).json({
        success: false,
        error: "User is not an agent",
        details: `User role is: ${agent.role}`
      });
    }

    // Check if already in the desired state
    if (agent.isUserActive === isUserActive) {
      const status = isUserActive ? "already active" : "already suspended";
      return res.status(400).json({
        success: false,
        error: `Agent is ${status}`,
        currentStatus: agent.isUserActive
      });
    }

    // Prepare updates
    const updates = {
      isUserActive: isUserActive,
      status: isUserActive ? "Approved" : "Suspended"
    };

    // If activating, ensure isApproved is true
    if (isUserActive) {
      updates.isApproved = true;
    }

    // Update the agent
    const updatedAgent = await User.findByIdAndUpdate(
      agentId,
      updates,
      { 
        new: true, // Return updated document
        runValidators: true
      }
    ).select("-password -passwordChangedAt");

    // Action message
    const action = isUserActive ? "activated" : "suspended";

    return res.status(200).json({
      success: true,
      message: `Agent ${action} successfully`,
      data: updatedAgent
    });

  } catch (err) {
    console.error("Error toggling agent status:", err);
    
    if (err.name === 'CastError') {
      return res.status(400).json({
        success: false,
        error: "Invalid agent ID format"
      });
    }
    
    return res.status(500).json({
      success: false,
      error: "Failed to update agent status",
      details: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }
};

