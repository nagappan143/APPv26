require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const connectDB = require('./config/database');
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY); // Add this line

// Import routes
const menuRoutes = require('./routes/menuRoutes');
const orderRoutes = require('./routes/orderRoutes');
const customerRoutes = require('./routes/customerRoutes');
const restaurantRoutes = require('./routes/restaurantRoutes');

// Initialize app
const app = express();

// Connect MongoDB
connectDB();

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ✅ Serve static images (so frontend can access them)
app.use('/public', express.static(path.join(__dirname, 'public')));

// Root route
app.get('/', (req, res) => {
  res.json({
    message: '🍴 Restaurant Order Management API',
    version: '1.0.0',
    endpoints: {
      menu: '/api/menu',
      orders: '/api/orders',
      customers: '/api/customers',
      restaurants: '/api/restaurants',
      stripe: '/api/create-checkout-session',
    },
  });
});

// Health check endpoint (add this)
app.get('/api/health', (req, res) => {
  res.status(200).json({ 
    success: true,
    status: 'Backend server is running',
    timestamp: new Date().toISOString()
  });
});

// ✅ Add Stripe Checkout Route (add this new route)
app.post('/api/create-checkout-session', async (req, res) => {
  try {
    const { items, email } = req.body;
    
    console.log('🛒 Creating checkout session for:', email);
    console.log('📦 Items:', items.length);

    // Validate input
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No items provided for checkout'
      });
    }

    if (!email) {
      return res.status(400).json({
        success: false,
        error: 'Email is required'
      });
    }

    // Transform items for Stripe
    const transformedItems = items.map(item => ({
      quantity: item.qty || 1,
      price_data: {
        currency: 'inr',
        unit_amount: Math.round(item.price * 100), // Convert to paise
        product_data: {
          name: item.title,
          description: item.description || 'Delicious food item',
          images: item.image ? [item.image] : ['/img/default-food.jpg'],
        },
      },
    }));

    // Create Stripe checkout session
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      shipping_address_collection: {
        allowed_countries: ['IN', 'US', 'CA'],
      },
      line_items: transformedItems,
      mode: 'payment',
      success_url: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.FRONTEND_URL || 'http://localhost:3000'}/cart`,
      customer_email: email,
      metadata: {
        email,
        items: JSON.stringify(items.map(item => ({
          id: item._id,
          title: item.title,
          quantity: item.qty,
          price: item.price
        })))
      },
    });

    console.log('✅ Stripe session created:', session.id);
    
    res.status(200).json({ 
      success: true,
      id: session.id 
    });
    
  } catch (error) {
    console.error('❌ Stripe error:', error);
    res.status(500).json({ 
      success: false,
      error: 'Payment session creation failed',
      message: error.message 
    });
  }
});

// Routes
app.use('/api/menu', menuRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/restaurants', restaurantRoutes);

// 404 Not Found Middleware
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Route not found',
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('🔥 Server Error:', err.stack);
  res.status(500).json({
    success: false,
    error: 'Internal Server Error',
    message: err.message,
  });
});

// Start Server
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📍 Health check: http://localhost:${PORT}/api/health`);
  console.log(`💳 Stripe endpoint: http://localhost:${PORT}/api/create-checkout-session`);
});