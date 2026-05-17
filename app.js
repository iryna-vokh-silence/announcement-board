import express from 'express';
import { PrismaClient } from '@prisma/client';

const app = express();
const prisma = new PrismaClient();
const PORT = 3000;

app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));
app.set('view engine', 'ejs');

// Regular expressions for validation
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^\+?[0-9]{10,15}$/;

// ================= ROUTES =================

// Route: Get all announcements (supports partial updates via HTMX)
app.get('/', async (req, res, next) => {
  try {
    const { category } = req.query;
    
    const whereClause = category && ['sale', 'service', 'job', 'other'].includes(category)
      ? { category }
      : {};

    const announcements = await prisma.announcement.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
    });

    // HTMX check: If request comes from HTMX, render ONLY the announcements grid partially
    if (req.headers['hx-request']) {
      return res.render('partials/announcements-grid', { announcements });
    }

    // Standard initial page load
    res.render('index', { 
      title: 'Announcement Board', 
      announcements, 
      selectedCategory: category || 'all' 
    });
  } catch (error) {
    next(error);
  }
});

// Route: Show form
app.get('/new', (req, res) => {
  res.render('new', { title: 'Create Announcement', errors: {}, values: {} });
});

// Route: Handle form submission with full server-side validation
app.post('/new', async (req, res, next) => {
  const { title, description, price, category, phone, email } = req.body;
  const errors = {};

  // 1. Mandatory fields validation
  if (!title || title.trim().length < 3) errors.title = 'Title must be at least 3 characters long.';
  if (!description || description.trim().length < 10) errors.description = 'Description must be at least 10 characters long.';
  if (!price || parseFloat(price) <= 0) errors.price = 'Price must be a positive number greater than 0.';
  if (!category) errors.category = 'Please select a valid category.';
  
  // 2. Format validation (Email and Phone)
  if (!email || !EMAIL_REGEX.test(email)) errors.email = 'Please provide a valid email address (e.g., name@domain.com).';
  if (!phone || !PHONE_REGEX.test(phone)) errors.phone = 'Please provide a valid phone number (10-15 digits, e.g., +380991234567).';

  // If there are validation errors, re-render the form with error messages and old values
  if (Object.keys(errors).length > 0) {
    return res.render('new', { 
      title: 'Create Announcement', 
      errors, 
      values: req.body 
    });
  }

  try {
    await prisma.announcement.create({
      data: {
        title: title.trim(),
        description: description.trim(),
        price: parseFloat(price),
        category,
        phone: phone.trim(),
        email: email.trim(),
      },
    });

    res.redirect('/');
  } catch (error) {
    next(error);
  }
});

app.get('/announcement/:id', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return next();

    const announcement = await prisma.announcement.findUnique({ where: { id } });
    if (!announcement) return res.status(404).render('404', { title: 'Announcement Not Found' });

    res.render('announcement', { title: announcement.title, announcement });
  } catch (error) {
    next(error);
  }
});

// Error Handlers
app.use((req, res) => { res.status(404).render('404', { title: 'Page Not Found' }); });
app.use((err, req, res, next) => {
  console.error('SERVER ERROR:', err);
  res.status(500).render('error', { title: 'Internal Server Error' });
});

app.listen(PORT, () => { console.log(`Server running: http://localhost:${PORT}`); });
