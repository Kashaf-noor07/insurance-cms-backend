const express= require("express");
const router = express.Router();
const roleMiddleware = require("../middleware/roleMiddleware")
const authMiddleware = require("../middleware/authMiddleware")
const policyController = require("../controllers/policyController")
const carrierController = require("../controllers/carrierController")

router.post("/add-carrier", authMiddleware,roleMiddleware("agent"),  carrierController.createCarrier);

router.get("/carrier-table" , authMiddleware, roleMiddleware("agent"), carrierController.getCarrierTable);

router.get("/carrier-policy" , authMiddleware, roleMiddleware("agent"), carrierController.getCarrierForOtherForm)

router.put("/update/:id" , authMiddleware, roleMiddleware("agent"), carrierController.updateCarrier);

module.exports =router;