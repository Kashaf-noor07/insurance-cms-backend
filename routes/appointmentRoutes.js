const express= require("express");
const router = express.Router();
const roleMiddleware = require("../middleware/roleMiddleware")
const authMiddleware = require("../middleware/authMiddleware")
const appointmentController = require("../controllers/appointmentController")

router.post("/add-appointment" , authMiddleware ,roleMiddleware("agent"),  appointmentController.createAppointment);

router.get("/appointment-table" ,authMiddleware,roleMiddleware("agent"),  appointmentController.getAppointmentTable);

router.get("/appointment-chart-dashboard" ,authMiddleware,roleMiddleware("agent"),  appointmentController.getAppointmentsStatsDashboard);

router.get("/week-appointments", authMiddleware , roleMiddleware("agent"), appointmentController.getUpcomingAppointmentsStats)

router.get("/today-appointments", authMiddleware , roleMiddleware("agent"), appointmentController.getTodaysAppointments)

router.put("/update-appointment-status/:id",authMiddleware,roleMiddleware("agent"), appointmentController.updateAppointmentStatus)

router.put("/update-appointment/:id" , authMiddleware, roleMiddleware("agent"), appointmentController.updateAppointment)

router.get("/appointment-details/:id", authMiddleware, roleMiddleware("agent"), appointmentController.getAppointmentDetails);
 
module.exports= router;