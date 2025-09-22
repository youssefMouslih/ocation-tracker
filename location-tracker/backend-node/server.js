import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import morgan from 'morgan';
import dotenv from 'dotenv';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { Low } from 'lowdb';
import { JSONFile } from 'lowdb/node';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 8000; // keep 8000 to match frontend config

// Middleware
app.use(helmet());
app.use(cors({ origin: '*'})); // In production, restrict origins
app.use(express.json());
app.use(morgan('dev'));

// Static serving for uploaded images
const UPLOADS_DIR = path.resolve('./uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}
app.use('/uploads', express.static(UPLOADS_DIR));

// Multer configuration for optional image uploads
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const base = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    cb(null, `${base}${ext}`);
  },
});
const upload = multer({ storage });

// POST /api/photos/ - upload only a photo with metadata passed via headers
// Required headers: deviceId or device_id, latitude, longitude
// Body: multipart/form-data with field 'image' (file)
app.post('/api/photos/', limiter, upload.single('image'), async (req, res) => {
  const devId = req.header('device_id') || req.header('deviceid') || req.header('deviceId');
  const latH = req.header('latitude');
  const lonH = req.header('longitude');
  const lat = latH != null ? parseFloat(String(latH)) : NaN;
  const lon = lonH != null ? parseFloat(String(lonH)) : NaN;

  if (!req.file) {
    return res.status(400).json({ error: 'Missing image file. Send multipart/form-data with field name "image".' });
  }
  if (!devId || Number.isNaN(lat) || Number.isNaN(lon) || !isValidLat(lat) || !isValidLng(lon)) {
    return res.status(400).json({
      error: 'Invalid headers. Require deviceId/device_id, latitude [-90..90], longitude [-180..180].',
      hint: 'Send metadata in headers and the image as multipart/form-data under field "image".'
    });
  }

  const ts = new Date().toISOString();
  const id = (db.data._meta?.lastId || 0) + 1;
  const created_at = new Date().toISOString();
  const image_url = `/uploads/${req.file.filename}`;

  const row = { id, device_id: devId, latitude: lat, longitude: lon, timestamp: ts, created_at, image_url };
  db.data.locations.push(row);
  db.data._meta.lastId = id;
  await db.write();
  res.status(201).json(row);
});

// Rate limiting for POSTs
const limiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 120, // max 120 requests per minute per IP
});

// Database setup (JSON file using lowdb)
const DB_PATH = process.env.JSON_PATH || './location_tracker.json';
const adapter = new JSONFile(DB_PATH);
const db = new Low(adapter, { locations: [], _meta: { lastId: 0 } });
await db.read();
db.data ||= { locations: [], _meta: { lastId: 0 } };
await db.write();

// Helpers
const isValidLat = (lat) => typeof lat === 'number' && lat >= -90 && lat <= 90;
const isValidLng = (lng) => typeof lng === 'number' && lng >= -180 && lng <= 180;

// Health
app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// POST /api/locations/
app.post('/api/locations/', limiter, upload.single('image'), async (req, res) => {
  const { latitude, longitude, /* timestamp (ignored) */ device_id, deviceId } = req.body;
  // Support both device_id and deviceId
  const devId = device_id || deviceId;

  // Coerce latitude/longitude if sent as strings
  const lat = typeof latitude === 'string' ? parseFloat(latitude) : latitude;
  const lon = typeof longitude === 'string' ? parseFloat(longitude) : longitude;

  if (!devId || !isValidLat(lat) || !isValidLng(lon) || Number.isNaN(lat) || Number.isNaN(lon)) {
    return res.status(400).json({
      error: 'Invalid payload. Require device_id, latitude [-90..90], longitude [-180..180].',
      hint: 'Ensure Content-Type: application/json and latitude/longitude are numbers (or numeric strings).',
      received: { device_id: devId, latitude, longitude }
    });
  }
  // Timestamp is assigned by the server (ignore client-provided timestamps)
  const ts = new Date().toISOString();

  const id = (db.data._meta?.lastId || 0) + 1;
  const created_at = new Date().toISOString();
  // If an image was uploaded, expose it via /uploads/filename
  let image_url = null;
  if (req.file && req.file.filename) {
    image_url = `/uploads/${req.file.filename}`;
  }
  const row = { id, device_id: devId, latitude: lat, longitude: lon, timestamp: ts, created_at, image_url };
  db.data.locations.push(row);
  db.data._meta.lastId = id;
  await db.write();
  res.status(201).json(row);
});

// GET /api/locations/
app.get('/api/locations/', async (req, res) => {
  const { device_id, deviceId, start_date, end_date, limit } = req.query;
  const devId = device_id || deviceId || null;
  const lim = Math.min(parseInt(limit || '1000', 10) || 1000, 5000);

  const sd = start_date ? String(start_date) : null;
  const ed = end_date ? String(end_date) : null;
  const startIso = sd ? (sd.length === 10 ? `${sd}T00:00:00.000Z` : sd) : null;
  const endIso = ed ? (ed.length === 10 ? `${ed}T23:59:59.999Z` : ed) : null;

  let rows = db.data.locations.slice();
  if (devId) rows = rows.filter(r => r.device_id === devId);
  if (startIso) rows = rows.filter(r => r.timestamp >= startIso);
  if (endIso) rows = rows.filter(r => r.timestamp <= endIso);
  rows.sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
  res.json(rows.slice(0, lim));
});

// GET /api/devices/
app.get('/api/devices/', (_req, res) => {
  const set = new Set(db.data.locations.map(r => r.device_id));
  const arr = Array.from(set).sort();
  res.json(arr);
});

app.listen(PORT, () => {
  console.log(`Location Tracker Node backend running on http://localhost:${PORT}`);
});
