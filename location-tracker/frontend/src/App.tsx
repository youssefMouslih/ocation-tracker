import React, { useState, useEffect, useCallback } from 'react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import { Box, AppBar, Toolbar, Typography, Drawer, List, ListItemButton, ListItemIcon, ListItemText, Divider, IconButton, Select, MenuItem, FormControl, InputLabel, TextField, Button, Paper, Switch, FormControlLabel, ImageList, ImageListItem, ImageListItemBar } from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import MapIcon from '@mui/icons-material/Map';
import TimelineIcon from '@mui/icons-material/Timeline';
import TableChartIcon from '@mui/icons-material/TableChart';
import SettingsIcon from '@mui/icons-material/Settings';
import PhotoLibraryIcon from '@mui/icons-material/PhotoLibrary';
import AddAPhotoIcon from '@mui/icons-material/AddAPhoto';
import { format, subDays } from 'date-fns';
import { MapContainer, TileLayer, Marker, Popup, Polyline, Tooltip, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.heat';
import 'leaflet-polylinedecorator';
import axios from 'axios';

// Fix for default marker icons in Leaflet
import L from 'leaflet';
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
  iconUrl: icon,
  shadowUrl: iconShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:8000';
const TILE_URL = process.env.REACT_APP_TILES_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIB = process.env.REACT_APP_TILES_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// Define types
interface Location {
  id: number;
  device_id: string;
  latitude: number;
  longitude: number;
  timestamp: string;
  created_at: string;
  image_url?: string | null;
}

const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: {
      main: '#90caf9',
    },
    secondary: {
      main: '#f48fb1',
    },
  },
});

function App() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [locations, setLocations] = useState<Location[]>([]);
  const [devices, setDevices] = useState<string[]>([]);
  const [selectedDevice, setSelectedDevice] = useState<string>('');
  const [startDate, setStartDate] = useState<string>(format(subDays(new Date(), 7), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [activeTab, setActiveTab] = useState(0); // 0=Map, 1=Table, 2=Stats, 3=Photos, 4=Map with Photos
  const [isLoading, setIsLoading] = useState(false);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [showPath, setShowPath] = useState(true);

  // Fetch devices on component mount
  useEffect(() => {
    fetchDevices();
  }, []);

  

  const fetchDevices = async () => {
    try {
      const response = await axios.get(`${API_URL}/api/devices/`);
      setDevices(response.data);
      if (response.data.length > 0) {
        setSelectedDevice(response.data[0]);
      }
    } catch (error) {
      console.error('Error fetching devices:', error);
    }
  };

  const fetchLocations = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = {
        device_id: selectedDevice,
        start_date: startDate,
        end_date: endDate,
      };
      const response = await axios.get(`${API_URL}/api/locations/`, { params });
      setLocations(response.data);
    } catch (error) {
      console.error('Error fetching locations:', error);
    } finally {
      setIsLoading(false);
    }
  }, [selectedDevice, startDate, endDate]);

  // Fetch locations when filters change (after fetchLocations is declared)
  useEffect(() => {
    if (selectedDevice) {
      fetchLocations();
    }
  }, [selectedDevice, fetchLocations]);

  // Export helpers
  const exportJSON = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(locations, null, 2));
    const a = document.createElement('a');
    a.href = dataStr;
    a.download = `locations_${selectedDevice || 'all'}_${startDate}_${endDate}.json`;
    a.click();
  };

  const toCSV = (rows: Location[]) => {
    const header = ['id','device_id','latitude','longitude','timestamp','created_at'];
    const csv = [header.join(',')].concat(
      rows.map(r => [r.id, r.device_id, r.latitude, r.longitude, r.timestamp, r.created_at]
        .map(v => typeof v === 'string' && v.includes(',') ? `"${v.replaceAll('"','""')}"` : String(v))
        .join(','))
    );
    return csv.join('\n');
  };

  const renderMapWithPhotos = () => {
    const photoLocs = locations.filter(l => !!l.image_url);
    if (photoLocs.length === 0) {
      return <div>No photo locations in the current selection</div>;
    }
    const positions = photoLocs.map(loc => [loc.latitude, loc.longitude] as [number, number]);
    const center = positions[0] || [0, 0];
    return (
      <div style={{ height: '70vh', width: '100%' }}>
        <MapContainer center={center} zoom={13} style={{ height: '100%', width: '100%' }}>
          <TileLayer url={TILE_URL} attribution={TILE_ATTRIB} />
          {positions.map((pos, idx) => (
            <Marker key={photoLocs[idx].id} position={pos}>
              <Tooltip direction="top" offset={[0, -20]} permanent>
                {format(new Date(photoLocs[idx].timestamp), 'HH:mm')}
              </Tooltip>
              <Popup>
                Device: {photoLocs[idx].device_id}<br />
                {photoLocs[idx].timestamp}<br />
                {pos[0].toFixed(6)}, {pos[1].toFixed(6)}
                {photoLocs[idx].image_url ? (
                  <div style={{ marginTop: 8 }}>
                    <img
                      src={`${API_URL}${photoLocs[idx].image_url}`}
                      alt="photo"
                      style={{ maxWidth: 240, maxHeight: 180, borderRadius: 8 }}
                      loading="lazy"
                    />
                  </div>
                ) : null}
              </Popup>
            </Marker>
          ))}
          <Polyline positions={positions} color="orange" />
        </MapContainer>
      </div>
    );
  };

  const renderPhotos = () => {
    const items = locations.filter(l => !!l.image_url);
    if (items.length === 0) {
      return <Typography sx={{ mt: 2 }}>No photos in the current selection.</Typography>;
    }
    return (
      <ImageList variant="masonry" cols={3} gap={8} sx={{ maxHeight: '70vh', overflowY: 'auto' }}>
        {items.map((loc) => (
          <ImageListItem key={loc.id}>
            <img
              src={`${API_URL}${loc.image_url}`}
              alt={`${new Date(loc.timestamp).toLocaleString()}`}
              loading="lazy"
              style={{ borderRadius: 8 }}
            />
            <ImageListItemBar
              title={new Date(loc.timestamp).toLocaleString()}
              subtitle={`${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)} • ${loc.device_id}`}
              position="below"
            />
          </ImageListItem>
        ))}
      </ImageList>
    );
  };

  const exportCSV = () => {
    const blob = new Blob([toCSV(locations)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `locations_${selectedDevice || 'all'}_${startDate}_${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Stats: total distance (haversine)
  const haversine = (lat1:number, lon1:number, lat2:number, lon2:number) => {
    const toRad = (d:number) => d * Math.PI / 180;
    const R = 6371e3; // meters
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat/2)**2 + Math.cos(toRad(lat1))*Math.cos(toRad(lat2))*Math.sin(dLon/2)**2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c; // meters
  };

  const totalDistanceMeters = React.useMemo(() => {
    if (locations.length < 2) return 0;
    let dist = 0;
    for (let i=1;i<locations.length;i++) {
      const a = locations[i-1];
      const b = locations[i];
      dist += haversine(a.latitude, a.longitude, b.latitude, b.longitude);
    }
    return dist;
  }, [locations]);

  // (tabs changed via drawer buttons)

  // Bearing helpers for direction labels
  const computeBearing = (lat1:number, lon1:number, lat2:number, lon2:number) => {
    const toRad = (d:number) => d * Math.PI / 180;
    const toDeg = (r:number) => r * 180 / Math.PI;
    const φ1 = toRad(lat1), φ2 = toRad(lat2);
    const Δλ = toRad(lon2 - lon1);
    const y = Math.sin(Δλ) * Math.cos(φ2);
    const x = Math.cos(φ1)*Math.cos(φ2)*Math.cos(Δλ) + Math.sin(φ1)*Math.sin(φ2);
    const θ = Math.atan2(y, x);
    const brng = (toDeg(θ) + 360) % 360; // 0..360
    return brng;
  };

  const bearingToCompass = (b:number) => {
    // 8-wind compass with arrows
    const dirs = [
      { min: 337.5, max: 360, label: 'N', arrow: '↑' },
      { min: 0, max: 22.5, label: 'N', arrow: '↑' },
      { min: 22.5, max: 67.5, label: 'NE', arrow: '↗' },
      { min: 67.5, max: 112.5, label: 'E', arrow: '→' },
      { min: 112.5, max: 157.5, label: 'SE', arrow: '↘' },
      { min: 157.5, max: 202.5, label: 'S', arrow: '↓' },
      { min: 202.5, max: 247.5, label: 'SW', arrow: '↙' },
      { min: 247.5, max: 292.5, label: 'W', arrow: '←' },
      { min: 292.5, max: 337.5, label: 'NW', arrow: '↖' },
    ];
    for (const d of dirs) {
      if ((b >= d.min && b < d.max) || (d.min > d.max && (b >= d.min || b < d.max))) {
        return `${d.arrow} ${d.label}`;
      }
    }
    return '•';
  };

  // Heatmap layer component using leaflet.heat
  const HeatmapLayer: React.FC<{ points: [number, number, number?][] }> = ({ points }) => {
    const map = useMap();
    React.useEffect(() => {
      if (!showHeatmap) return;
      // @ts-ignore: leaflet.heat extends L
      const layer = (L as any).heatLayer(points, { radius: 25, blur: 15, maxZoom: 17 });
      layer.addTo(map);
      return () => {
        map.removeLayer(layer);
      };
    }, [map, points, showHeatmap]);
    return null;
  };

  const renderMap = () => {
    if (locations.length === 0) {
      return <div>No location data available</div>;
    }

    const positions = locations.map(loc => [loc.latitude, loc.longitude] as [number, number]);
    const center = positions[0] || [0, 0];

    // Inline arrows layer to show direction of travel using leaflet-polylinedecorator
    const ArrowsLayer: React.FC<{ positions: [number, number][] }> = ({ positions }) => {
      const map = useMap();
      React.useEffect(() => {
        if (!showPath || positions.length < 2) return;
        // @ts-ignore: polyline decorator types not present
        const decorator = (L as any).polylineDecorator(positions, {
          patterns: [
            {
              offset: '3%',
              repeat: '6%',
              // @ts-ignore
              symbol: (L as any).Symbol.arrowHead({
                pixelSize: 12,
                pathOptions: { color: '#ff5252', weight: 2, opacity: 0.9 },
              }),
            },
          ],
        });
        decorator.addTo(map);
        return () => {
          map.removeLayer(decorator);
        };
      }, [map, positions, showPath]);
      return null;
    };

    return (
      <div style={{ height: '70vh', width: '100%' }}>
        <MapContainer
          center={center}
          zoom={13}
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          />
          {showHeatmap && (
            <HeatmapLayer points={positions.map(p => [p[0], p[1], 0.5])} />
          )}
          {positions.map((pos, idx) => {
            // Determine direction at this point: previous->current (or current->next if first)
            let bearingLabel = '';
            let bearingDeg: number | null = null;
            const curr = locations[idx];
            if (idx > 0) {
              const prev = locations[idx-1];
              const b = computeBearing(prev.latitude, prev.longitude, curr.latitude, curr.longitude);
              bearingDeg = Math.round(b);
              bearingLabel = bearingToCompass(b);
            } else if (idx < locations.length - 1) {
              const next = locations[idx+1];
              const b = computeBearing(curr.latitude, curr.longitude, next.latitude, next.longitude);
              bearingDeg = Math.round(b);
              bearingLabel = bearingToCompass(b);
            }
            return (
              <Marker key={idx} position={pos}>
                <Tooltip direction="top" offset={[0, -20]} permanent>
                  {`${format(new Date(locations[idx].timestamp), 'HH:mm')} • ${bearingDeg !== null ? `${bearingDeg}°` : ''} ${bearingLabel}`.trim()}
                </Tooltip>
              <Popup>
                Device: {selectedDevice}<br />
                {locations[idx].timestamp}<br />
                {pos[0].toFixed(6)}, {pos[1].toFixed(6)}
                {locations[idx].image_url ? (
                  <div style={{ marginTop: 8 }}>
                    <img
                      src={`${API_URL}${locations[idx].image_url}`}
                      alt="location"
                      style={{ maxWidth: 240, maxHeight: 180, borderRadius: 8 }}
                      loading="lazy"
                    />
                  </div>
                ) : null}
              </Popup>
              </Marker>
            );
          })}
          {showPath && <Polyline positions={positions} color="red" />}
          {showPath && <ArrowsLayer positions={positions} />}
        </MapContainer>
      </div>
    );
  };

  const renderTable = () => (
    <Paper sx={{ width: '100%', overflow: 'hidden', mt: 2 }}>
      <Box sx={{ maxHeight: '70vh', overflow: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ backgroundColor: '#1e1e1e' }}>
              <th style={{ padding: '12px', textAlign: 'left' }}>Timestamp</th>
              <th style={{ padding: '12px', textAlign: 'left' }}>Latitude</th>
              <th style={{ padding: '12px', textAlign: 'left' }}>Longitude</th>
            </tr>
          </thead>
          <tbody>
            {locations.map((loc) => (
              <tr key={loc.id} style={{ borderBottom: '1px solid #333' }}>
                <td style={{ padding: '12px' }}>{new Date(loc.timestamp).toLocaleString()}</td>
                <td style={{ padding: '12px' }}>{loc.latitude.toFixed(6)}</td>
                <td style={{ padding: '12px' }}>{loc.longitude.toFixed(6)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Box>
    </Paper>
  );

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box sx={{ display: 'flex' }}>
        <AppBar position="fixed" sx={{ zIndex: (theme) => theme.zIndex.drawer + 1 }}>
          <Toolbar>
            <IconButton
              color="inherit"
              aria-label="open drawer"
              edge="start"
              onClick={() => setDrawerOpen(!drawerOpen)}
              sx={{ mr: 2 }}
            >
              <MenuIcon />
            </IconButton>
            <Typography variant="h6" noWrap component="div">
              Location Tracker
            </Typography>
          </Toolbar>
        </AppBar>

        <Drawer
          variant="temporary"
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          sx={{
            width: 240,
            flexShrink: 0,
            '& .MuiDrawer-paper': {
              width: 240,
              boxSizing: 'border-box',
            },
          }}
        >
          <Toolbar />
          <Box sx={{ overflow: 'auto' }}>
            <List>
              <ListItemButton selected={activeTab === 0} onClick={() => setActiveTab(0)}>
                <ListItemIcon><MapIcon /></ListItemIcon>
                <ListItemText primary="Map" />
              </ListItemButton>
              <ListItemButton selected={activeTab === 1} onClick={() => setActiveTab(1)}>
                <ListItemIcon><TableChartIcon /></ListItemIcon>
                <ListItemText primary="Table View" />
              </ListItemButton>
              <ListItemButton selected={activeTab === 2} onClick={() => setActiveTab(2)}>
                <ListItemIcon><TimelineIcon /></ListItemIcon>
                <ListItemText primary="Statistics" />
              </ListItemButton>
              <ListItemButton selected={activeTab === 3} onClick={() => setActiveTab(3)}>
                <ListItemIcon><PhotoLibraryIcon /></ListItemIcon>
                <ListItemText primary="Photos" />
              </ListItemButton>
              <ListItemButton selected={activeTab === 4} onClick={() => setActiveTab(4)}>
                <ListItemIcon><AddAPhotoIcon /></ListItemIcon>
                <ListItemText primary="Map with Photos" />
              </ListItemButton>
            </List>
            <Divider />
            <List>
              <ListItemButton>
                <ListItemIcon><SettingsIcon /></ListItemIcon>
                <ListItemText primary="Settings" />
              </ListItemButton>
            </List>
          </Box>
        </Drawer>

        <Box component="main" sx={{ flexGrow: 1, p: 3, mt: 8 }}>
          <Box sx={{ display: 'flex', gap: 2, mb: 3, flexWrap: 'wrap', alignItems: 'center' }}>
            <FormControl sx={{ minWidth: 200 }} size="small">
              <InputLabel id="device-select-label">Device</InputLabel>
              <Select
                labelId="device-select-label"
                value={selectedDevice}
                label="Device"
                onChange={(e) => setSelectedDevice(e.target.value as string)}
              >
                {devices.map((device) => (
                  <MenuItem key={device} value={device}>
                    {device}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            
            <TextField
              label="Start Date"
              type="date"
              size="small"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              InputLabelProps={{
                shrink: true,
              }}
            />
            
            <TextField
              label="End Date"
              type="date"
              size="small"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              InputLabelProps={{
                shrink: true,
              }}
            />
            
            <Button 
              variant="contained" 
              onClick={fetchLocations}
              disabled={isLoading}
            >
              {isLoading ? 'Loading...' : 'Refresh'}
            </Button>

            <FormControlLabel
              control={<Switch checked={showHeatmap} onChange={(_, v) => setShowHeatmap(v)} />}
              label="Heatmap"
            />
            <FormControlLabel
              control={<Switch checked={showPath} onChange={(_, v) => setShowPath(v)} />}
              label="Show Path"
            />

            <Button variant="outlined" onClick={exportCSV}>Export CSV</Button>
            <Button variant="outlined" onClick={exportJSON}>Export JSON</Button>
          </Box>

          {isLoading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
              <Typography>Loading location data...</Typography>
            </Box>
          ) : activeTab === 0 ? (
            renderMap()
          ) : activeTab === 1 ? (
            renderTable()
          ) : activeTab === 2 ? (
            <Box sx={{ mt: 4 }}>
              <Typography variant="h6" gutterBottom>
                Statistics
              </Typography>
              <Typography>Total locations: {locations.length}</Typography>
              <Typography>Total distance: {(totalDistanceMeters/1000).toFixed(2)} km</Typography>
            </Box>
          ) : activeTab === 3 ? (
            renderPhotos()
          ) : (
            renderMapWithPhotos()
          )}
        </Box>
      </Box>
    </ThemeProvider>
  );
}

export default App;
