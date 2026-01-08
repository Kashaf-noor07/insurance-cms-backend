
const { google } = require('googleapis');
const fs = require('fs').promises;

class CalendarService {
  constructor() {
    this.oAuth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_REDIRECT_URI
    );
    this.loadCredentials();
  }

  async loadCredentials() {
    try {
      const token = await fs.readFile('token.json');
      const tokens = JSON.parse(token);
      
      this.oAuth2Client.setCredentials(tokens);
      
      // CRITICAL: Auto-refresh when token expires
      this.oAuth2Client.on('tokens', (newTokens) => {
        if (newTokens.refresh_token) {
          // Save new refresh token if provided
          tokens.refresh_token = newTokens.refresh_token;
        }
        tokens.access_token = newTokens.access_token;
        fs.writeFile('token.json', JSON.stringify(tokens));
      });
      
    } catch (err) {
      console.error('❌ Failed to load token.json');
      console.log('💡 Run: node setup-oauth.js');
      throw err;
    }
  }


// services/CalendarService.js - UPDATE createEvent method
async createEvent(appointmentData, agentGoogleEmail, clientEmail) {
  const calendar = google.calendar({ version: 'v3', auth: this.oAuth2Client });
  
  const event = {
    summary: appointmentData.appointmentName,
    location: appointmentData.location,
    description: `Agent: ${appointmentData.agentName}\nType: ${appointmentData.type}\nNotes: ${appointmentData.notes?.join(', ')}`,
    start: { 
      dateTime: new Date(appointmentData.startTime).toISOString(),
      timeZone: 'Asia/Karachi'
    },
    end: { 
      dateTime: new Date(appointmentData.endTime).toISOString(),
      timeZone: 'Asia/Karachi'
    },
    attendees: [
      { 
        email: agentGoogleEmail, 
        organizer: true, // 🎯 AGENT IS ORGANIZER
        responseStatus: 'accepted' // Agent auto-accepts
      },
      { email: clientEmail }
    ],
    guestsCanInviteOthers: false,
    guestsCanModify: false,
    guestsCanSeeOtherGuests: false,
  };

  try {
    const response = await calendar.events.insert({
      calendarId: 'primary', // Your service account's calendar
      resource: event,
      sendUpdates: 'all',
    });
    
    return {
      googleEventId: response.data.id,
      htmlLink: response.data.htmlLink,
      organizer: agentGoogleEmail
    };
  } catch (error) {
    console.error('Google Calendar API Error:', error);
    throw error;
  }
}



async updateEvent(googleEventId, updatedData, agentEmail, clientEmail) {
  const calendar = google.calendar({ version: 'v3', auth: this.oAuth2Client });
  
  const event = {
    summary: updatedData.appointmentName,
    location: updatedData.location,
    description: `Agent: ${updatedData.agentName}\nType: ${updatedData.type}\nNotes: ${updatedData.notes?.join(', ')}`,
    start: { 
      dateTime: new Date(updatedData.startTime).toISOString(),
      timeZone: 'Asia/Karachi'
    },
    end: { 
      dateTime: new Date(updatedData.endTime).toISOString(),
      timeZone: 'Asia/Karachi'
    },
  
    attendees: [
      { 
        email: agentEmail, 
        organizer: true,
        responseStatus: 'accepted'
      },
      { email: clientEmail }
    ],
  };

  const response = await calendar.events.update({
    calendarId: 'primary',
    eventId: googleEventId,
    resource: event,
    sendUpdates: 'all',
  });
  
  return response.data;
}


  async cancelEvent(googleEventId) {
    const calendar = google.calendar({ version: 'v3', auth: this.oAuth2Client });
    
    await calendar.events.delete({
      calendarId: 'primary',
      eventId: googleEventId,
      sendUpdates: 'all', 
    });
  }

  // Add this method to your CalendarService class
async deleteEventSilently(googleEventId) {
  try {
    const calendar = google.calendar({ version: 'v3', auth: this.oAuth2Client });
    
 
    
   
    await calendar.events.delete({
      calendarId: 'primary',
      eventId: googleEventId,
      sendUpdates: 'none',  
    });
    
    
    return { success: true, message: 'Event removed without notifications' };
    
  } catch (error) {
    console.error('❌ Error deleting event silently:', error.message);
    
    // Check if error is because event doesn't exist anymore
    if (error.message.includes('notFound') || error.message.includes('404')) {
      console.log('⚠️  Event already deleted from Google Calendar');
      return { success: true, message: 'Event already removed' };
    }
    
    throw error;
  }
}
}

module.exports = new CalendarService();