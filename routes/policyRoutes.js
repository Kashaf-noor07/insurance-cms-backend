const express= require("express");
const router = express.Router();
const roleMiddleware = require("../middleware/roleMiddleware")
const authMiddleware = require("../middleware/authMiddleware")
const requireActivePlan  = require("../middleware/stripeMiddleware");
const policyController = require("../controllers/policyController");

router.post(
  "/add-policy",
  authMiddleware,
  roleMiddleware("agent"),
  requireActivePlan,
  policyController.addPolicy 
);

// router.post("/add-policy" ,authMiddleware, roleMiddleware("agent"), policyController.addPolicy);
router.get("/policy-limit-status" ,authMiddleware, roleMiddleware("agent"), policyController.getPolicyLimitCheck);

router.get("/policy-table", authMiddleware , roleMiddleware("agent"), policyController.getPolicyTable);

router.get("/client-policies", authMiddleware, roleMiddleware("agent"), policyController.getPolicyForClientForm);

router.get("/today-policies-renewal", authMiddleware, roleMiddleware("agent"), policyController.getTodaysPolicyRenewals);

router.get("/thirty-days-policies", authMiddleware, roleMiddleware("agent"), policyController.getUpcomingPolicyRenewalsStats);

router.get("/policy-details/:id", authMiddleware, roleMiddleware("agent"), policyController.getPolicyDetails);
 
router.put("/update-policy/:id", authMiddleware,  roleMiddleware("agent"), policyController.updatePolicy);

router.put("/toggle-premium/:id" ,authMiddleware, roleMiddleware("agent"), policyController.togglePolicyPremium);



module.exports =router;