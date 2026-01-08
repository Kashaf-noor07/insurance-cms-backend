const express= require("express");
const router = express.Router();
const authController = require("../controllers/authController")
const roleMiddleware = require("../middleware/roleMiddleware")
const authMiddleware = require("../middleware/authMiddleware")



router.post("/signup" , authController.signup )

router.post("/login" , authController.login )

router.post("/forget-password" , authController.forgetPassword )

router.get("/monthly-approved-agents" , authMiddleware ,roleMiddleware("admin"),authController.getTotalApprovedAgents)
router.get("/monthly-denied-agents" , authMiddleware ,roleMiddleware("admin"),authController.getTotalDeniedAgents)
router.get("/monthly-suspended-agents" , authMiddleware ,roleMiddleware("admin"),authController.getTotalSuspendedAgents)
router.get("/appointment-agent" ,authMiddleware, roleMiddleware("agent"),  authController.getAgentsForAppointmentForm )

router.get("/approved-agents" ,authMiddleware, roleMiddleware("admin"),  authController.getApprovedAgents)
router.get("/denied-agents" ,authMiddleware, roleMiddleware("admin"),  authController.getDeniedAgents)

router.get("/suspended-agents" ,authMiddleware, roleMiddleware("admin"),  authController.getSuspendedAgents)

router.patch('/toggle-agent-active/:id',authMiddleware, roleMiddleware("admin" , "agent"),  authController.toggleAgentStatus);

router.post("/reset-password/:token" , authController.resetPassword )

router.get("/get-user-profile",authMiddleware, roleMiddleware("admin" , "agent"), authController.getUserInfo);

router.put("/edit-user-profile" , authMiddleware,roleMiddleware("admin" , "agent"), authController.editUserInfo)

router.put("/update-user-password" , authMiddleware , roleMiddleware("admin" , "agent"),  authController.updateUserPassword)

//new agents route
router.get("/agent-table-admin" ,authMiddleware,roleMiddleware("admin"), authController.getAgents)

router.put('/approve-agent-status/:id',authMiddleware,roleMiddleware("admin"), authController.approveAgent);
router.put('/deny-agent-status/:id', authMiddleware, roleMiddleware("admin"),authController.denyAgent);
router.get("/total-invite-agents" ,authMiddleware, roleMiddleware("admin"),authController.getTotalInvitations)

module.exports = router;