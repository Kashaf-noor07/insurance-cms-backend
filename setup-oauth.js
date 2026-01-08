const { google } = require('googleapis');
const readline = require('readline');
const fs = require('fs');
require('dotenv').config(); 

// 1. VERIFY YOUR ENV IS LOADING
console.log('🔍 Checking environment...');
console.log('Client ID (first/last 10 chars):', 
  process.env.GOOGLE_CLIENT_ID?.substring(0, 10) + '...' + 
  process.env.GOOGLE_CLIENT_ID?.substring(process.env.GOOGLE_CLIENT_ID.length - 10));
console.log('Redirect URI:', process.env.GOOGLE_REDIRECT_URI);

if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
  console.error('❌ ERROR: Missing Google credentials in .env file');
  console.log('Make sure your .env file contains:');
  console.log('GOOGLE_CLIENT_ID=your_client_id');
  console.log('GOOGLE_CLIENT_SECRET=your_client_secret');
  console.log('GOOGLE_REDIRECT_URI=http://localhost:3000/oauth2callback');
  process.exit(1);
}

// 2. CREATE OAUTH CLIENT WITH CORRECT SETTINGS
const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI 
);

// 3. GENERATE THE CORRECT AUTHORIZATION URL
const authUrl = oauth2Client.generateAuthUrl({
  access_type: 'offline',
  scope: ['https://www.googleapis.com/auth/calendar'],
  prompt: 'consent',
  // CRITICAL: Include redirect_uri parameter explicitly
  redirect_uri: process.env.GOOGLE_REDIRECT_URI
});

console.log('\n🔥 FOLLOW THESE STEPS CAREFULLY:');
console.log('================================');
console.log('1. COPY this URL and open in Chrome/Firefox:');
console.log('\n' + authUrl);
console.log('\n2. Sign in with: kashafn842@gmail.com (your test user)');
console.log('3. You\'ll see "This app isn\'t verified" → Click "Advanced"');
console.log('4. Click "Go to Appointment Calendar Integration (unsafe)"');
console.log('5. Click "Allow"');
console.log('6. You\'ll be redirected to a localhost page');
console.log('7. LOOK at the URL in your address bar - find the "code=..." part');
console.log('================================\n');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

rl.question('Paste the FULL "code=" value from the URL: ', (code) => {
  rl.close();
  
  // Exchange the code for tokens
  oauth2Client.getToken(code, (err, tokens) => {
    if (err) {
      console.error('❌ Token exchange failed:', err.message);
      if (err.response?.data) {
        console.log('Error details:', JSON.stringify(err.response.data, null, 2));
      }
      console.log('\n💡 TROUBLESHOOTING:');
      console.log('- Code expires in 10 minutes - get a fresh one');
      console.log('- Make sure .env GOOGLE_REDIRECT_URI matches Google Console exactly');
      console.log('- Try incognito/private browsing mode');
      return;
    }
    
    // Save the tokens
    fs.writeFileSync('token.json', JSON.stringify(tokens, null, 2));
    console.log('\n✅ SUCCESS! Tokens saved to token.json');
    console.log('Access Token:', tokens.access_token?.substring(0, 20) + '...');
    console.log('Refresh Token exists:', !!tokens.refresh_token);
    
    // Test calendar access
    const calendar = google.calendar({ version: 'v3', auth: oauth2Client });
    calendar.calendarList.list({ maxResults: 1 }, (err, res) => {
      if (err) {
        console.log('⚠️  Calendar test failed (but tokens are saved):', err.message);
      } else {
        console.log('✅ Calendar access verified!');
        console.log('\n🎉 SETUP COMPLETE! Your appointments will now:');
        console.log('1. Save to your database');
        console.log('2. Create Google Calendar events');
        console.log('3. Send email invites to agent & client');
        console.log('4. Show on admin\'s calendar');
        console.log('5. Appear on agent/client calendars when accepted');
      }
    });
  });
});