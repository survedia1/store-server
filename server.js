const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// =========================================================
// ⭐️ منطقة التصحيح واختبار الاتصال ⭐️
// =========================================================

// 1. طباعة المتغير للتأكد من قراءته (مؤقت للاختبار فقط)
console.log('Attempting to connect with URL:', process.env.DATABASE_URL ? '✅ URL loaded' : '❌ DATABASE_URL is missing!');

// الاتصال بـ Neon
const pool = new Pool({
  // 🔑 التصحيح الأهم: إزالة علامات التنصيص حول process.env.DATABASE_URL
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false }
});

// 2. اختبار الاتصال المباشر بقاعدة البيانات
pool.connect()
  .then(client => {
    console.log('🎉 Successfully connected to Neon PostgreSQL database!');
    client.release(); // إرجاع العميل إلى الـ pool
  })
  .catch(err => {
    console.error('❌ FATAL DB CONNECTION ERROR:', err.message);
    // يمكنك إنهاء الخادم إذا فشل الاتصال بالقاعدة الأساسية
    // process.exit(1); 
  });

// =========================================================
// ... (بقية ملف server.js)

// 1. جلب كل التطبيقات (للـ Flutter + Admin)
app.get('/apps', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM apps ORDER BY created_at DESC');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. جلب تقييمات تطبيق معين
app.get('/reviews/:appId', async (req, res) => {
  try {
    const { appId } = req.params;
    const result = await pool.query(
      'SELECT * FROM reviews WHERE app_id = $1 ORDER BY created_at DESC',
      [appId]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. إضافة تقييم جديد
app.post('/reviews', async (req, res) => {
  const { appId, userName, rating, comment } = req.body;
  try {
    // إضافة التقييم
    const reviewResult = await pool.query(
      'INSERT INTO reviews (app_id, user_name, rating, comment) VALUES ($1, $2, $3, $4) RETURNING *',
      [appId, userName, rating, comment]
    );

    // تحديث متوسط التقييم في جدول التطبيقات الرئيسي (اختياري ولكنه مفيد للأداء)
    await pool.query(
      `UPDATE apps SET rating = (SELECT AVG(rating) FROM reviews WHERE app_id = $1) WHERE id = $1`,
      [appId]
    );

    res.json(reviewResult.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. إضافة تطبيق (للـ Admin)
app.post('/apps', async (req, res) => {
  const { name, developerName, iconUrl, downloadUrl, packageName, version, size, description, rating } = req.body;
  try {
    const result = await pool.query(
      `INSERT INTO apps (name, developer_name, icon_url, download_url, package_name, version, size, description, rating) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [name, developerName, iconUrl, downloadUrl, packageName, version, size, description, rating]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/apps/:id', async (req, res) => {
  const { id } = req.params;
  const { name, developerName, iconUrl, downloadUrl, packageName, version, size, description, rating, screenshots } = req.body;

  try {
    const result = await pool.query(
      `UPDATE apps 
       SET name = $1, developer_name = $2, icon_url = $3, download_url = $4, package_name = $5, version = $6, size = $7, description = $8, rating = $9, screenshots = $10
       WHERE id = $11 RETURNING *`,
      [name, developerName, iconUrl, downloadUrl, packageName, version, size, description, rating, screenshots, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "التطبيق غير موجود" });
    }

    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(3000, () => console.log('Server running on port 3000'));