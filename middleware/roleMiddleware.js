

const roleMiddleware = (...allowedRoles) => {
 return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ 
        success: false,
        error: "Unauthorized" 
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ 
        success: false,
        error: "Forbidden",
        message: `Role ${req.user.role} is not authorized to access this resource`
      });
    }
    
    next();
  };
}

module.exports = roleMiddleware ;