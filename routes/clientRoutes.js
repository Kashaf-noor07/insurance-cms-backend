const express= require("express");
const router = express.Router();
const roleMiddleware = require("../middleware/roleMiddleware")
const authMiddleware = require("../middleware/authMiddleware")
const clientController = require("../controllers/ClientController")
const stripeMiddleware = require("../middleware/stripeMiddleware")

router.post("/add-client" , authMiddleware , roleMiddleware( "agent"), clientController.addClient)
// router.post('/add/client', authMiddleware,
//   stripeMiddleware.requirePermission('canAccessClients'),
//   (req, res) => {
//     res.json({ 
//       success: true, 
//       message: 'Client data',
//       hasPermission: req.user.permissions.canAccessClients
//     });
//   }
// );
router.get("/client-table",authMiddleware, roleMiddleware("agent"), clientController.getClientTable);

router.get("/total-client" , authMiddleware, roleMiddleware("agent"), clientController.getTotalClients)

router.get("/client-with-policy" , authMiddleware, roleMiddleware("agent"), clientController.getClientsHavingPolicy)

router.get("/appointment-client" ,authMiddleware, roleMiddleware("agent"), clientController.getClientForAppointmentForm)

router.get("/client-details/:id", authMiddleware,roleMiddleware("agent") ,clientController.getClientWithPolicy);
 
router.put("/update-client/:id", authMiddleware,roleMiddleware("agent"),  clientController.updateClient);

module.exports =router;