const express = require('express');
const cors = require('cors');
require('dotenv').config();
const connectDB = require('./config/db');

const authRoutes = require('./routes/authRoutes');
const roleRoutes = require('./routes/roleRoutes');
const policyRoutes = require('./routes/policyRoutes');
const clientRoutes = require('./routes/clientRoutes');
const appointmentRoutes = require('./routes/appointmentRoutes');
const carrierRoutes = require('./routes/carrierRoutes');
const stripeRoutes = require('./routes/stripeRoutes');
const adminPlanRoutes = require('./routes/adminPlanRoutes');
const { handleWebhook } = require('./controllers/stripeWebhookController');

const app = express();

// CORS
app.use(cors({
  origin: process.env.FRONTEND_URL,
  credentials: true,
}));

// ✅ IMPORTANT: Stripe webhook route MUST come BEFORE json middleware
// If using simple version:
app.post('/api/stripe/webhook', 
  express.raw({type: 'application/json'}),
  handleWebhook
);

// ✅ Now add JSON middleware for all other routes
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Normal routes
app.use('/auth', authRoutes);
app.use('/role', roleRoutes);

app.use('/policy', policyRoutes);
app.use('/client', clientRoutes);
app.use('/appointment', appointmentRoutes);
app.use('/carrier', carrierRoutes);
app.use('/admin/plan', adminPlanRoutes);
app.use('/stripe', stripeRoutes); // This contains other stripe routes

// DB
connectDB();

// Health check
app.get('/', (req, res) => {
  res.send('Backend is running...');
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Stripe Webhook: http://localhost:${PORT}/api/stripe/webhook`);
});