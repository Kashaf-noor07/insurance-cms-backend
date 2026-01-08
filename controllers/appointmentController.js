require("dotenv").config();

const User = require("../models/User");
const Clients = require("../models/clients");
const Appointment = require("../models/appointment")
const CalendarService = require("../services/CalendarService");

exports.createAppointment = async (req, res) => {
  try {
    const { appointmentName, agentId, clientId, startTime, endTime, location, type, notes } = req.body;

    // Validate time
    if (new Date(endTime) <= new Date(startTime)) {
      return res.status(400).json({
        message: "End time must be greater than start time",
      });
    }

    // Calculate duration
    const duration = (new Date(endTime).getTime() - new Date(startTime).getTime()) / 60000;

    // Get agent and client FIRST
    const agent = await User.findById(agentId);
    const client = await Clients.findById(clientId);
    
    if (!agent || !client) {
      return res.status(404).json({ message: 'Agent or client not found' });
    }

    // ✅ Use agent's EXISTING email (from your User schema)
    const agentEmail = agent.email;

    // Create appointment in database
    const appointment = new Appointment({
      appointmentName,
      agentId,
      clientId,
      startTime,
      endTime,
      duration,
      location,
      type,
      notes: Array.isArray(notes) ? notes : notes ? [notes] : [],
    });

    await appointment.save();

    // NOW SYNC TO GOOGLE CALENDAR
    try {
      // ✅ Pass agent's email as organizer
      const calendarResult = await CalendarService.createEvent(
        { 
          appointmentName, 
          location, 
          type, 
          notes, 
          startTime, 
          endTime,
          agentName: agent.name // For description
        },
        agentEmail, // ✅ AGENT'S EXISTING EMAIL
        client.clientEmail
      );

      // Update appointment with Google Calendar info
      appointment.googleEventId = calendarResult.googleEventId;
      appointment.calendarLink = calendarResult.htmlLink;
      appointment.calendarSynced = true;
      appointment.status = 'Scheduled';
      await appointment.save();

      res.status(201).json({
        message: `Appointment created! Invite sent from ${agentEmail}`,
        appointment,
        calendarLink: calendarResult.htmlLink,
        organizer: agentEmail,
        note: 'Client sees invite from their actual agent'
      });

    } catch (calendarError) {
      console.error('Calendar sync failed:', calendarError);
      appointment.calendarSynced = false;
      await appointment.save();
      
      res.status(201).json({
        message: "Appointment created but calendar sync failed",
        appointment,
        warning: "Calendar invite not sent"
      });
    }

  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.updateAppointment = async (req, res) => {
  try {
    const { id } = req.params;
    const {appointmentName, agentId, clientId, startTime, endTime, location, type, notes } = req.body;
    if (new Date(endTime) <= new Date(startTime)) {
      return res.status(400).json({
        message: "End time must be greater than start time",
      });
    }

    // Get existing appointment
    const existingAppointment = await Appointment.findById(id);
    if (!existingAppointment) {
      return res.status(404).json({ message: "Appointment not found" });
    }

   
    const duration = (new Date(endTime).getTime() - new Date(startTime).getTime()) / 60000;

    
    const updated = await Appointment.findByIdAndUpdate(
      id,
      {
        appointmentName,
        agentId,
        clientId,
        startTime,
        endTime,
        duration,
        location,
        type,
        notes: Array.isArray(notes) ? notes : notes ? [notes] : [],
      }, 
      { new: true }
    );

    // UPDATE GOOGLE CALENDAR EVENT IF IT EXISTS
  
if (existingAppointment.googleEventId && existingAppointment.calendarSynced) {
  try {
    const agent = await User.findById(agentId);
    const client = await Clients.findById(clientId);
    
    await CalendarService.updateEvent(
      existingAppointment.googleEventId,
      { 
        appointmentName, 
        location, 
        type, 
        notes, 
        startTime, 
        endTime,
        agentName: agent.name 
      },
      agent.email, 
      client.clientEmail 
    );

    updated.calendarSynced = true; 
    await updated.save();

  } catch (calendarError) {
    console.error('Calendar update failed:', calendarError);
    updated.calendarSynced = false;
    await updated.save();
  }
}

    res.status(200).json({
      message: "Appointment updated successfully",
      appointment: updated,
    });

  } catch (error) {
    console.error("Error updating appointment:", error);
    res.status(500).json({
      message: "Internal server error",
      error: error.message,
    });
  }
};



exports.updateAppointmentStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const { id } = req.params;

    const appointment = await Appointment.findById(id);
    if (!appointment) {
      return res.status(404).json({ message: "Appointment not found" });
    }

    const updated = await Appointment.findByIdAndUpdate(
      id,
      { status },
      { new: true }
    );

    if (appointment.googleEventId && appointment.calendarSynced) {
      try {
        if (status === 'Cancelled') {
        
          console.log(`🗑️  Cancelling event with notifications`);
          await CalendarService.cancelEvent(appointment.googleEventId); 
          
          updated.calendarSynced = false;
          await updated.save();
          
          console.log('✅ Event cancelled, emails sent to attendees');
          
        } else if (status === 'Completed') {
    
          console.log(`✅ Removing completed event silently`);
          await CalendarService.deleteEventSilently(appointment.googleEventId);
          
          updated.calendarSynced = false;
          await updated.save();
          
          console.log('✅ Event removed silently (no emails sent)');
        }
        
      } catch (calendarError) {
        console.error(`Calendar update failed:`, calendarError.message);
      }
    }

    res.json({
      success: true,
      appointment: updated,
      message: status === 'Cancelled' ? 'Appointment cancelled and attendees notified' : 
               status === 'Completed' ? 'Appointment completed (event removed)' :
               'Status updated'
    });
  } catch (err) {
    console.error("Error updating appointment status", err);
    res.status(500).json({ error: err.message });
  }
};


exports.getAppointmentTable = async (req, res) => {
  try {
    const appointments = await Appointment.find()
      .populate("clientId", "clientName clientEmail")
      .populate("agentId", "name email")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      appointments,
    });
  } catch (err) {
    console.error("Error fetching appointments for the table:", err);
    res.status(500).json({ error: err.message });
  }
};

exports.getAppointmentDetails = async (req, res) => {
  try {
    const appointmentId = req.params.id;

    
    const appointment = await Appointment.findById(appointmentId)
    .populate("clientId", "clientName")
    .populate("agentId", "name");

    if (!appointment) {
      return res.status(404).json({ message: "appointment not found" });
    }

    res.json({ appointment });
  } catch (error) {
    console.error("Error fetching appointment details:", error);
    res.status(500).json({ message: "Server error" });
  }
};


//appointmeent widgets for dashboard// Appointments due in next 7 days + monthly aggregation
exports.getUpcomingAppointmentsStats = async (req, res) => {
  try {
    const now = new Date();
    const next7Days = new Date();
    next7Days.setDate(now.getDate() + 7);

    const upcomingAppointments = await Appointment.find({
      startTime: { $gte: now, $lte: next7Days },
      status: { $nin: ['Cancelled', 'Completed'] },
    })
      .populate('agentId', 'name email')
      .populate('clientId', 'clientName clientEmail')
      .sort({ startTime: 1 });

    const totalUpcoming = upcomingAppointments.length;

   const monthlyAggregation = await Appointment.aggregate([
  {
    $match: {
      startTime: { $gte: now, $lte: next7Days },
      status: { $nin: ['Cancelled', 'Completed'] },
    },
  },
  {
    $group: {
      _id: { $month: '$startTime' },
      count: { $sum: 1 },
    },
  },
]);


    const monthlyAppointments = Array(12).fill(0);
    monthlyAggregation.forEach((item) => {
      monthlyAppointments[item._id - 1] = item.count;
    });

    res.json({
      totalUpcomingAppointments: totalUpcoming,
      upcomingAppointments,
      monthlyAppointments,
    });
  } catch (err) {
    console.error('Error fetching appointment stats', err);
    res.status(500).json({ message: 'Server Error' });
  }
};

//for todays appointments // Appointments due today
exports.getTodaysAppointments = async (req, res) => {
  try {
    const startOfDay = new Date()
    startOfDay.setHours(0, 0, 0, 0)

    const endOfDay = new Date()
    endOfDay.setHours(23, 59, 59, 999)

    const totalTodayAppointments = await Appointment.countDocuments({
      startTime: { $gte: startOfDay, $lte: endOfDay },
      status: { $ne: 'Cancelled' },
    })

    res.json({
      totalTodayAppointments,
    })
  } catch (err) {
    console.error('Error fetching today appointment stats', err)
    res.status(500).json({ message: 'Server Error' })
  }
}


// getting appointment status chart for dashboard
exports.getAppointmentsStatsDashboard= async (req, res) => {
  try {
    const appointments = await Appointment.find({})
    
    const statusCounts = {
      Completed: 0,
      Cancelled: 0,
      Scheduled: 0,
      Pending: 0
    }

    const typeCounts = {
      "Phone Call": 0,
      "Home Visit": 0,
      "Seminar": 0
    }

    appointments.forEach(appointment => {
      // Count by status
      const status = appointment.status
      if (statusCounts.hasOwnProperty(status)) {
        statusCounts[status]++
      }
      
      // Count by type
      const type = appointment.type
      if (typeCounts.hasOwnProperty(type)) {
        typeCounts[type]++
      }
    })

    res.json({
      success: true,
      stats: {
        byStatus: statusCounts,
        byType: typeCounts,
        total: appointments.length
      }
    })
  } catch (error) {
    console.error('Error fetching appointment stats:', error)
    res.status(500).json({
      success: false,
      message: 'Error fetching appointment statistics'
    })
  }
}