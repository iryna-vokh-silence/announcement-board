import express from 'express';
import { PrismaClient } from '@prisma/client';

const app = express();
const prisma = new PrismaClient();
const PORT = 3000;

app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));
app.set('view engine', 'ejs');

// ================= ROUTES =================

// 1. Homepage: List with search, sort, and pagination
app.get('/', async (req, res, next) => {
  try {
    // Extract parameters with defaults as per criteria
    const { search, sort = 'newest', page = '1' } = req.query;
    const pageNum = parseInt(page, 10) || 1;
    const perPage = 10;
    const skip = (pageNum - 1) * perPage;

    // Build dynamic where clause for case-insensitive search
    const where = {};
    if (search && search.trim() !== '') {
      where.title = {
        contains: search.trim(),
      };
    }

    // Define sorting direction
    const orderBy = {
      createdAt: sort === 'oldest' ? 'asc' : 'desc'
    };

    // Fetch filtered and paginated records
    const announcements = await prisma.announcement.findMany({
      where,
      orderBy,
      skip,
      take: perPage
    });

    // Count total records for pagination links
    const total = await prisma.announcement.count({ where });
    const totalPages = Math.ceil(total / perPage);

    // Render main view
    res.render('index', {
      title: 'Announcement Board',
      announcements,
      search: search || '',
      sort,
      currentPage: pageNum,
      totalPages
    });
  } catch (error) {
    next(error);
  }
});

// 2. Show creation form
app.get('/announcements', (req, res) => {
  res.render('new', { title: 'Create Announcement', errors: {}, data: null });
});

// 3. Handle form submission with strict server-side validation
app.post('/announcements', async (req, res, next) => {
  const { title, description, price, category, contactInfo } = req.body;
  const errors = {};

  // Criteria validation checks
  if (!title || title.trim().length < 5) errors.title = 'Назва має бути не менше 5 символів';
  if (!description || description.trim().length < 10) errors.description = 'Опис має бути не менше 10 символів';
  if (!contactInfo || contactInfo.trim().length < 5) errors.contactInfo = 'Контактна інформація має бути не менше 5 символів';
  
  if (!['sale', 'service', 'job', 'other'].includes(category)) {
    errors.category = 'Оберіть категорію';
  }

  if (!price || isNaN(price) || Number(price) <= 0) {
    errors.price = 'Ціна має бути додатним числом';
  }

  // If validation fails, re-render form with errors and preserve input data
  if (Object.keys(errors).length > 0) {
    return res.render('new', {
      title: 'Create Announcement',
      errors,
      data: req.body
    });
  }

  try {
    const newAnnouncement = await prisma.announcement.create({
      data: {
        title: title.trim(),
        description: description.trim(),
        price: parseFloat(price),
        category,
        contactInfo: contactInfo.trim()
      }
    });

    // Redirect to the newly created announcement page
    res.redirect(`/announcements/${newAnnouncement.id}`);
  } catch (error) {
    next(error);
  }
});

// 4. View specific announcement details
app.get('/announcements/:id', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return next();

    const announcement = await prisma.announcement.findUnique({ where: { id } });
    
    if (!announcement) {
      return res.status(404).render('404', { title: 'Announcement Not Found' });
    }

    res.render('announcement', { title: announcement.title, announcement });
  } catch (error) {
    next(error);
  }
});

// 5. Delete announcement endpoint
app.delete('/announcements/:id', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    
    // Перевіряємо, чи взагалі існує таке оголошення перед тим як видаляти
    const existing = await prisma.announcement.findUnique({ where: { id } });
    
    if (!existing) {
      console.log(`Оголошення з ID ${id} не знайдено або вже видалено`);
      return res.status(204).end(); // Повертаємо успіх, ніби його й так немає
    }

    await prisma.announcement.delete({ where: { id } });
    console.log(`Оголошення з ID ${id} успішно видалено з бази`);
    res.status(204).end();
  } catch (error) {
    console.error('Помилка Prisma при видаленні:', error);
    // Повертаємо статус 500 клієнту, але НЕ упускаємо сервер!
    res.status(500).json({ error: 'Не вдалося видалити оголошення' });
  }
});

// Error Handlers
app.use((req, res) => { res.status(404).render('404', { title: 'Page Not Found' }); });
app.use((err, req, res, next) => {
  console.error('SERVER ERROR:', err);
  res.status(500).render('error', { title: 'Internal Server Error' });
});

app.listen(PORT, () => { console.log(`Server running: http://localhost:${PORT}`); });
