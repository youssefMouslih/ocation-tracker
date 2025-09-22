# Location Tracker

 A full-stack application to receive, store, and visualize device GPS locations. A phone (or any client) periodically POSTs latitude/longitude with a timestamp to the backend. The React dashboard shows points, routes, heatmaps, and stats.

## Architecture

- `backend-node/` — Node.js + Express API (default for local dev; JSON-file storage via lowdb)
- `backend/` — Optional Python FastAPI API (SQLite/PostgreSQL; provided as an alternative)
- `frontend/` — React + Leaflet UI Dashboard

## Key Features

- Map with markers, route polyline, and directional arrows (travel direction)
- Heatmap mode for frequent places
- Date/device filters and table view
- Export current view as CSV or JSON
- Basic stats: total points and total distance (Haversine)
- Simple rate limiting and input validation on backend

## Prerequisites

- Node.js 18+ (tested on Node 23)
- npm 9+
- Optional: PostgreSQL 12+ and PostGIS (if you choose the SQL option later)
- Optional: Python 3.11 (recommended) if you prefer the FastAPI backend

---

## Quick Start (Recommended: Node backend + React frontend)

For a detailed step-by-step run guide (including ngrok and Postman), see: [RUNNING.md](./RUNNING.md)

1) Start the backend (Node/Express)
   ```bash
   cd backend-node
   npm install
   npm run start
   # API available at http://localhost:8000
   ```

2) Start the frontend (React)
   ```bash
   cd ../frontend
   npm install
   npm start
   # UI available at http://localhost:3000
   ```

3) Open the dashboard and view data
   - Visit http://localhost:3000
   - Initially there are no points; send a few using the API (see below), then select the device from the dropdown and click "Refresh".

---

## API (Node backend)
Base URL: `http://localhost:8000`

- POST `/api/locations/`
  - Body (JSON):
    ```json
    {
      "deviceId": "phone-1",            // or use "device_id"
      "latitude": 51.5074,               // number, -90..90 (string also accepted)
      "longitude": -0.1278               // number, -180..180 (string also accepted)
      // timestamp is assigned by the server; any client-provided value is ignored
    }
    ```
  - Or send as `multipart/form-data` to include an optional image file:
    - Fields:
      - `deviceId` or `device_id`
      - `latitude`
      - `longitude`
      - `image` (file, optional; JPEG/PNG/etc.)
    - If provided, the image will be stored locally and exposed at `/uploads/<filename>`; the response includes `image_url`.
  - Response (201):
    ```json
    {
      "id": 123,
      "device_id": "phone-1",
      "latitude": 51.5074,
      "longitude": -0.1278,
      "timestamp": "2025-01-01T12:00:00.000Z",
      "created_at": "2025-01-01T12:00:01.234Z",
      "image_url": "/uploads/1700000000000_ab12cd.jpg"  // present only if an image was uploaded
    }
    ```

- GET `/api/locations/`
  - Query parameters:
    - `device_id` or `deviceId` (optional): filter by device
    - `start_date` (optional): `YYYY-MM-DD` or ISO string
    - `end_date` (optional): `YYYY-MM-DD` or ISO string
    - `limit` (optional): default 1000, max 5000
  - Example:
    ```
    GET /api/locations/?device_id=phone-1&start_date=2025-01-01&end_date=2025-01-02
    ```

- GET `/api/devices/`
  - Returns array of known device IDs.

- GET `/health`
  - Health check `{ status: "ok" }`.

### Photo-only upload endpoint
- POST `/api/photos/`
  - Purpose: upload a photo and set metadata in headers. Creates a location with `image_url` and server timestamp.
  - Headers (required):
    - `deviceId` or `device_id`
    - `latitude`
    - `longitude`
  - Body: `multipart/form-data` with field `image` (file)
  - Example:
    ```bash
    curl -X POST http://localhost:8000/api/photos/ \
      -H "deviceId: phone-1" \
      -H "latitude: 51.5074" \
      -H "longitude: -0.1278" \
      -F image=@/full/path/to/photo.jpg
    ```

### Rate limiting and validation
- POST `/api/locations/` is rate limited (e.g., 120 req/min/IP by default).
- Backend validates `latitude` and `longitude` ranges and requires a device ID.

### cURL examples
```bash
# Create one point
curl -X POST http://localhost:8000/api/locations/ \
  -H "Content-Type: application/json" \
  -d '{"deviceId":"phone-1","latitude":"51.5074","longitude":"-0.1278"}'

# Create one point with an image (multipart/form-data)
curl -X POST http://localhost:8000/api/locations/ \
  -F deviceId=phone-1 \
  -F latitude=51.5074 \
  -F longitude=-0.1278 \
  -F image=@/full/path/to/photo.jpg

# Get latest points for device
curl "http://localhost:8000/api/locations/?device_id=phone-1&start_date=2025-09-20&end_date=2025-09-20"

# List devices
curl http://localhost:8000/api/devices/
```

---

## UI Dashboard (React + Leaflet)
Path: `frontend/`

- Map: markers for each point; red polyline connects them in time order.
- Direction: arrowheads along the path; each marker tooltip shows local time and bearing (e.g., `14:32 • 72° ↗ NE`).
- Heatmap: toggle to visualize density.
- Filters: device and date range; click "Refresh" after changes.
- Export: CSV/JSON of the currently loaded points.
- Stats: total locations and total distance.
- Photos: gallery tab showing images in the current selection.
- Map with Photos: a dedicated map showing only locations that have images (orange path), with images in popups.

If you don’t see data, send a few points (see cURL examples) and click Refresh. Ensure the date filters cover your points.

---

## Optional: Python FastAPI backend
Path: `backend/`

This project also includes a FastAPI reference backend. For easiest setup, use Python 3.11 to avoid native build issues with modern `pydantic-core`.

1) Create and activate venv
```bash
cd backend
python3.11 -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

2) Run
```bash
uvicorn app.main:app --reload --port 8000
```

3) Configure DB
- Default is local SQLite (`location_tracker.db`).
- To use PostgreSQL, set `DATABASE_URL` in `.env`:
  ```env
  DATABASE_URL=postgresql://username:password@localhost/location_tracker
  ```
- On first run, tables are created automatically.

4) API docs (FastAPI): http://localhost:8000/docs

> Note: The React app points to `http://localhost:8000`. You can run either backend-node or FastAPI on port 8000.

---

## Optional: PostgreSQL + PostGIS schema
If you switch to PostgreSQL and want geospatial indexing:

```sql
CREATE DATABASE location_tracker;
\c location_tracker;
CREATE EXTENSION postgis;

CREATE TABLE locations (
  id SERIAL PRIMARY KEY,
  device_id TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  geom geometry(Point, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)
  ) STORED
);

CREATE INDEX idx_locations_device ON locations(device_id);
CREATE INDEX idx_locations_timestamp ON locations(timestamp);
CREATE INDEX idx_locations_geom ON locations USING GIST (geom);
```

---

## Data Model
Common fields returned by both backends:
- `id`: numeric primary key
- `device_id`: string (device identifier)
- `latitude`: number
- `longitude`: number
- `timestamp`: ISO-8601 string (UTC)
- `created_at`: ISO-8601 string (server time)

---

## Environment Variables
- Node backend (`backend-node/.env`, optional):
  - `PORT` (default 8000)
  - `JSON_PATH` (path to JSON storage file; default `./location_tracker.json`)
- FastAPI backend (`backend/.env`):
  - `DATABASE_URL` (e.g., `sqlite:///./location_tracker.db` or PostgreSQL URL)
  - `SECRET_KEY`, `ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES` (reserved for future auth)

---

## Security and HTTPS
- Local development runs over HTTP. For HTTPS locally, use a reverse proxy such as Caddy or Nginx with a self-signed or mkcert certificate.
- Example Caddyfile for local TLS and reverse proxying to both backend and frontend:
  ```
  localhost:443 {
    tls internal
    reverse_proxy /api/* localhost:8000
    reverse_proxy localhost:3000
  }
  ```

---

## Seeding/Test Data
You can quickly post random sample data for testing.

- Using shell (Node backend):
  ```bash
  # 3 example points
  curl -X POST http://localhost:8000/api/locations/ -H 'Content-Type: application/json' -d '{"device_id":"phone-1","latitude":51.5074,"longitude":-0.1278,"timestamp":"2025-09-20T18:50:00Z"}'
  curl -X POST http://localhost:8000/api/locations/ -H 'Content-Type: application/json' -d '{"device_id":"phone-1","latitude":51.5081,"longitude":-0.1283,"timestamp":"2025-09-20T18:55:00Z"}'
  curl -X POST http://localhost:8000/api/locations/ -H 'Content-Type: application/json' -d '{"device_id":"phone-1","latitude":51.5090,"longitude":-0.1300,"timestamp":"2025-09-20T19:00:00Z"}'
  ```

- Or write your own small script/app to periodically POST from your phone.

---

## Troubleshooting
- UI loads but no devices:
  - Ensure you’ve POSTed at least one location.
  - Set date filters to include your timestamps and click "Refresh".
- 400 from POST `/api/locations/`:
  - Check payload fields and ranges; `deviceId`/`device_id`, `latitude` (-90..90), `longitude` (-180..180).
- Port conflicts:
  - Change backend port via `PORT` and update `API_URL` in `frontend/src/App.tsx`.
- FastAPI install issues:
  - Prefer Python 3.11 to get prebuilt wheels for `pydantic-core` and avoid Rust toolchain builds.

---

## Roadmap (ideas)
- Token-based device auth (API keys/JWT)
- Batch ingest endpoint
- Dwell time and hotspot analytics
- GPX export, segmenting by day
- Snap-to-road and clustering options

---

## License
MIT

5. Start the FastAPI server:
   ```bash
   uvicorn app.main:app --reload
   ```

The API will be available at `http://localhost:8000`

## Database Setup

1. Create a new PostgreSQL database:
   ```sql
   CREATE DATABASE location_tracker;
   ```

2. Connect to your database and enable PostGIS:
   ```sql
   \c location_tracker
   CREATE EXTENSION postgis;
   ```

3. The FastAPI application will automatically create the necessary tables on startup.

## Frontend Setup

1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the development server:
   ```bash
   npm start
   ```

The frontend will be available at `http://localhost:3000`

## Sending Location Data

To send location data from a device, make a POST request to `http://localhost:8000/api/locations/` with the following JSON body:

```json
{
  "device_id": "your-device-id",
  "latitude": 51.5074,
  "longitude": -0.1278,
  "timestamp": "2023-01-01T12:00:00Z"
}
```

## API Endpoints

- `POST /api/locations/` - Create a new location entry
- `GET /api/locations/` - Get location history with optional filtering
- `GET /api/devices/` - Get list of unique device IDs

## Environment Variables

### Backend (`.env`)

```
DATABASE_URL=postgresql://username:password@localhost/location_tracker
SECRET_KEY=your-secret-key
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=1440
```

## Development

### Running Tests

```bash
# Run backend tests
cd backend
pytest

# Run frontend tests
cd frontend
npm test
```

### Building for Production

```bash
# Build frontend
cd frontend
npm run build

# The built files will be in the `build` directory
```

## License

MIT
