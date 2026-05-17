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

    // Змінна для збереження результатів
    let announcements = [];
    let total = 0;

    // Визначаємо напрямок сортування
    const orderBy = {
      createdAt: sort === 'oldest' ? 'asc' : 'desc'
    };

    // Перевіряємо, чи є пошуковий запит
    if (search && search.trim() !== '') {
      const searchString = search.trim().toLowerCase();

      // Отримуємо ВСІ оголошення для фільтрації на рівні JS (найбільш надійний варіант для SQLite + кирилиця)
      const allAnnouncements = await prisma.announcement.findMany({
        orderBy
      });

      // Фільтруємо незалежно від регістру (працює і для англійських, і для українських літер)
      const filtered = allAnnouncements.filter(item => 
        item.title.toLowerCase().includes(searchString)
      );

      total = filtered.length;
      // Робимо пагінацію масиву вручну (імітуємо skip та take)
      announcements = filtered.slice(skip, skip + perPage);
    } else {
      // Якщо пошуку немає — робимо звичайний швидкий запит до бази з пагінацією
      announcements = await prisma.announcement.findMany({
        orderBy,
        skip,
        take: perPage
      });

      total = await prisma.announcement.count();
    }

    const totalPages = Math.ceil(total / perPage);

    // Render main view
    res.render('index', {
      title: 'Головна сторінка - Дошка оголошень',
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

// 2. GET: Show the creation form
app.get('/announcements', (req, res) => {
  res.render('new', { 
    title: 'Створити оголошення', 
    errors: {}, 
    data: null 
  });
});

// 3. POST: Process the form submission with server-side validation
app.post('/announcements', async (req, res, next) => {
  try {
    const { title, description, price, category, contactInfo } = req.body;
    const errors = {};

    // Title validation
    if (!title || title.trim().length < 5) {
      errors.title = 'Назва має бути не менше 5 символів';
    } else if (title.trim().length > 100) {
      errors.title = 'Назва не повинна перевищувати 100 символів';
    }

    // Description validation
    if (!description || description.trim().length < 10) {
      errors.description = 'Опис має бути не менше 10 символів';
    }

    // Category validation
    const validCategories = ['sale', 'service', 'job', 'other'];
    if (!category || !validCategories.includes(category)) {
      errors.category = 'Оберіть коректну категорію з переліку';
    }

    // Price validation
    const parsedPrice = parseFloat(price);
    if (!price || isNaN(parsedPrice) || parsedPrice <= 0) {
      errors.price = 'Ціна має бути додатним числом';
    }

    // Contact info validation
    if (!contactInfo || contactInfo.trim().length < 5) {
      errors.contactInfo = 'Контактна інформація має бути не менше 5 символів';
    }

    // If validations fail, re-render the form with old data and errors
    if (Object.keys(errors).length > 0) {
      return res.render('new', {
        title: 'Створити оголошення',
        errors,
        data: req.body
      });
    }

    // Database insertion if pristine
    const newAnnouncement = await prisma.announcement.create({
      data: {
        title: title.trim(),
        description: description.trim(),
        price: parsedPrice,
        category,
        contactInfo: contactInfo.trim()
      }
    });

    res.redirect(`/announcements/${newAnnouncement.id}`);
  } catch (error) {
    next(error);
  }
});

// 4. Show a single announcement details page
app.get('/announcements/:id', async (req, res, next) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(404).render('404', { title: 'Оголошення не знайдено' });
    }

    const announcement = await prisma.announcement.findUnique({ where: { id } });
    
    if (!announcement) {
      return res.status(404).render('404', { title: 'Оголошення не знайдено' });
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
    
    const existing = await prisma.announcement.findUnique({ where: { id } });
    
    if (!existing) {
      return res.status(204).end(); 
    }

    await prisma.announcement.delete({ where: { id } });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

// Error Handlers
app.use((req, res) => {
  res.status(404).render('404', { title: 'Сторінку не знайдено' });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render('error', { title: 'Внутрішня помилка сервера' });
});

app.listen(PORT, () => {
  console.log(`Server running: http://localhost:${PORT}`);
});
