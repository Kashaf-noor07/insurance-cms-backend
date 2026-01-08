const jwt = require("jsonwebtoken");
const User = require("../models/User");
require("dotenv").config();


async function authMiddleware(req, res, next) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];
  
  if (!token) {
    return res.status(401).json({ 
      success: false,
      error: "Access denied, token missing" 
    });
  }

  try {
    const verified = jwt.verify(token, process.env.SECRET_KEY);
    
    // Find user
    const user = await User.findById(verified.id);
    
    if (!user) {
      return res.status(404).json({ 
        success: false,
        error: "User not found" 
      });
    }

    
    // 1. Check status
    if (user.status !== "Approved") {
      return res.status(403).json({ 
        success: false,
        error: "Account not authorized",
        message: `Your account status is ${user.status}. Please contact administrator.`,
        code: "INVALID_STATUS"
      });
    }

    // 2. Check isApproved
    if (!user.isApproved) {
      return res.status(403).json({ 
        success: false,
        error: "Account not approved",
        message: "Your account requires approval to access this resource.",
        code: "NOT_APPROVED"
      });
    }

    // 3. Check isUserActive
    if (!user.isUserActive) {
      return res.status(403).json({ 
        success: false,
        error: "Account deactivated",
        message: "Your account has been deactivated. Please contact administrator.",
        code: "DEACTIVATED"
      });
    }

    // Check token expiration due to password change
    if (user.passwordChangedAt && verified.iat * 1000 < user.passwordChangedAt.getTime()) {
      return res.status(401).json({ 
        success: false,
        error: "Session expired",
        message: "Password has been changed. Please login again." 
      });
    } 

    // Attach user info to request
    req.user = { 
      id: user._id, 
      email: user.email, 
      role: user.role, 
      name: user.name,
      isApproved: user.isApproved,
      isUserActive: user.isUserActive,
      status: user.status
    };
    
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ 
        success: false,
        error: "Token expired",
        message: "Please login again." 
      });
    }
    if (err.name === 'JsonWebTokenError') {
      return res.status(401).json({ 
        success: false,
        error: "Invalid token",
        message: "Authentication failed. Please login again." 
      });
    }
    
    return res.status(401).json({ 
      success: false,
      error: "Authentication failed",
      message: "Unable to authenticate user." 
    });
  }
}


module.exports = authMiddleware

// async function authMiddleware(req, res, next) {
//   const authHeader = req.headers["authorization"];
//   const token = authHeader && authHeader.split(" ")[1];
  
//   if (!token) return res.status(401).json({ error: "Access denied, token missing" });

//   try {
//     const verified = jwt.verify(token, process.env.SECRET_KEY);
    
//     // Find user and check if still active and approved
//     const user = await User.findById(verified.id);
    
//     if (!user) {
//       return res.status(404).json({ error: "User not found" });
//     }

//     // Check if user is still approved and active
//     if (!user.isApproved || !user.isUserActive) {
//       return res.status(403).json({ 
//         error: "Account access revoked",
//         message: "Your account is no longer authorized. Please contact administrator."
//       });
//     }

//     // Check token expiration due to password change
//     if (user.passwordChangedAt && verified.iat * 1000 < user.passwordChangedAt.getTime()) {
//       return res.status(401).json({ 
//         error: "Session expired. Please login again." 
//       });
//     }

//     req.user = { 
//       id: user._id, 
//       email: user.email, 
//       role: user.role, 
//       userName: user.name,
//       isApproved: user.isApproved,
//       isUserActive: user.isUserActive
//     };
    
//     next();
//   } catch (err) {
//     if (err.name === 'TokenExpiredError') {
//       return res.status(401).json({ error: "Token expired. Please login again." });
//     }
//     if (err.name === 'JsonWebTokenError') {
//       return res.status(401).json({ error: "Invalid token" });
//     }
//     res.status(401).json({ error: "Authentication failed" });
//   }
// }



