# Running the Location Tracker

This guide walks you through running the Node backend and React frontend locally, exposing the backend over the internet with ngrok, and testing with Postman/cURL.

## Prerequisites

- Node.js 18+ and npm 9+
- Optional: ngrok (for a public tunnel)
- Optional: Postman (or use curl)

## 1) Start the Backend (Node/Express)

```bash
cd backend-node
npm install
npm run start
# Backend runs on http://localhost:8000
```

Notes:
- Data is stored in a JSON file at `backend-node/location_tracker.json` (configurable via `JSON_PATH`).
- Uploaded images are saved to `backend-node/uploads/` and served at `http://localhost:8000/uploads/...`.

## 2) Start the Frontend (React)

In a new terminal:
```bash
cd frontend
npm install
npm start
# Frontend runs on http://localhost:3000
```

The frontend is configured to call the backend at `http://localhost:8000`. If your backend is reachable by a different URL (e.g., your ngrok public URL), update the `API_URL` constant in `frontend/src/App.tsx` or let me convert it to an environment variable for you.

## 3) Expose Backend with ngrok (Optional)

Install ngrok (macOS example):
```bash
brew install ngrok/ngrok/ngrok
ngrok config add-authtoken <YOUR_TOKEN>
```
Start a tunnel to the backend:
```bash
ngrok http 8000
```
Copy the HTTPS forwarding URL (e.g., `https://abcd-1234.ngrok-free.app`). Use it for phone clients and Postman.

## 4) Test with Postman / curl

### A. Create a location (JSON, no image)
- URL: `https://YOUR_PUBLIC_URL/api/locations/`
- Headers: `Content-Type: application/json`
- Body:
```json
{
  "deviceId": "my-phone",
  "latitude": "51.5074",
  "longitude": "-0.1278"
}
```
- curl:
```bash
curl -X POST https://YOUR_PUBLIC_URL/api/locations/ \
  -H "Content-Type: application/json" \
  -d '{"deviceId":"my-phone","latitude":"51.5074","longitude":"-0.1278"}'
```

### B. Create a location (multipart/form-data with image)
- URL: `https://YOUR_PUBLIC_URL/api/locations/`
- Body (form-data):
  - deviceId (Text)
  - latitude (Text)
  - longitude (Text)
  - image (File)
- curl:
```bash
curl -X POST https://YOUR_PUBLIC_URL/api/locations/ \
  -F deviceId=my-phone \
  -F latitude=51.5074 \
  -F longitude=-0.1278 \
  -F image=@/full/path/to/photo.jpg
```

### C. Photo-only upload (headers carry metadata)
- URL: `https://YOUR_PUBLIC_URL/api/photos/`
- Headers:
  - deviceId: my-phone
  - latitude: 51.5074
  - longitude: -0.1278
- Body (form-data):
  - image (File)
- curl:
```bash
curl -X POST https://YOUR_PUBLIC_URL/api/photos/ \
  -H "deviceId: my-phone" \
  -H "latitude: 51.5074" \
  -H "longitude: -0.1278" \
  -F image=@/full/path/to/photo.jpg
```

### Verify
```bash
# Devices
curl https://YOUR_PUBLIC_URL/api/devices/
# Locations (adjust dates)
curl "https://YOUR_PUBLIC_URL/api/locations/?device_id=my-phone&start_date=2025-09-20&end_date=2025-09-21&limit=5000"
```

## 5) Using the UI
- Open `http://localhost:3000`
- Select your device from the Device dropdown
- Set date range and click "Refresh"
- Tabs:
  - Map: markers, path, direction arrows, and time labels
  - Photos: gallery of images
  - Map with Photos: map filtered to photo-tagged points, orange path, images in popups
  - Table View: raw data table
  - Statistics: total points and distance

## 6) Security (Recommended when public)
- Add an API key header requirement (e.g., `X-Api-Key`) to `/api/locations/` and `/api/photos/`.
- Restrict CORS origins in production.
- Consider deploying to a host (Render/Railway/Fly/VPS) with TLS termination (Caddy/Nginx).

## 7) Troubleshooting
- No points in UI:
  - Ensure you posted data and the date filters include the timestamps; click Refresh.
- 400 Invalid payload:
  - Check `deviceId`/`device_id`, `latitude` (-90..90), `longitude` (-180..180). For JSON, ensure `Content-Type: application/json`.
- Multipart issues in Postman:
  - Use form-data and do not set Content-Type manually.
- Images not showing:
  - Confirm response has `image_url` and the URL `https://YOUR_PUBLIC_URL` is reachable (or `http://localhost:8000` locally).
