import React, { useState, useEffect, useRef, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import { 
  Siren, 
  Plus, 
  Trash2, 
  Play, 
  Square, 
  MapPin, 
  Navigation, 
  Gauge, 
  Ambulance, 
  Shield, 
  Activity,
  ArrowLeft,
  Settings2,
  ChevronLeft,
  Zap,
  Menu
} from 'lucide-react'
import { startTrip, updateLocation, endTrip, getRoute } from '../services/api'
import { useToasts } from '../components/Toasts'
import { useTheme } from '../components/ThemeProvider'

const makeMarker = (label, bg, pulseColor) => {
  let svgIcon = '';
  const cleanLabel = (label || '').toLowerCase();
  
  if (cleanLabel === 'a' || cleanLabel === 'ambulance') {
    // Medical Cross
    svgIcon = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" style="display:block;"><path d="M19 10.5h-5.5V5h-3v5.5H5v3h5.5V19h3v-5.5H19v-3z"/></svg>`;
  } else if (cleanLabel === 'f' || cleanLabel === 'fire_truck') {
    // Flame Icon
    svgIcon = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="display:block;"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>`;
  } else if (cleanLabel === 'p' || cleanLabel === 'police') {
    // Security Shield
    svgIcon = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="display:block;"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>`;
  } else if (cleanLabel === 'o') {
    // Origin - clean dot
    svgIcon = `<div style="width: 8px; height: 8px; background: #fff; border-radius: 50%;"></div>`;
  } else if (cleanLabel === 'd') {
    // Destination - neat location pin
    svgIcon = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" style="display:block;"><path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/></svg>`;
  } else if (cleanLabel === '•' || cleanLabel === 'dot') {
    svgIcon = `<div style="width: 6px; height: 6px; background: #fff; border-radius: 50%;"></div>`;
  } else {
    // Default text
    svgIcon = `<span style="font-weight:900;font-size:12px;">${label}</span>`;
  }

  // Generate high-end premium gradient backgrounds based on type
  let gradientBg = bg;
  if (cleanLabel === 'a' || cleanLabel === 'ambulance') {
    gradientBg = 'linear-gradient(135deg, #ef4444, #b91c1c)';
  } else if (cleanLabel === 'f' || cleanLabel === 'fire_truck') {
    gradientBg = 'linear-gradient(135deg, #f97316, #c2410c)';
  } else if (cleanLabel === 'p' || cleanLabel === 'police') {
    gradientBg = 'linear-gradient(135deg, #3b82f6, #1d4ed8)';
  } else if (cleanLabel === 'o') {
    gradientBg = 'linear-gradient(135deg, #374151, #111827)';
  } else if (cleanLabel === 'd') {
    gradientBg = 'linear-gradient(135deg, #10b981, #047857)';
  }

  return L.divIcon({
    className: 'animated-vehicle-marker',
    html: `
      ${pulseColor ? `<div class="vehicle-marker-pulse" style="background:${pulseColor}15; color:${pulseColor}; border:1.5px solid ${pulseColor}40;"></div>` : ''}
      <div class="vehicle-marker-core" style="background:${gradientBg}; box-shadow: 0 0 15px ${pulseColor || bg}80, inset 0 0 6px rgba(255,255,255,0.45);">
        ${svgIcon}
      </div>
    `,
    iconAnchor: [18, 18],
    popupAnchor: [0, -20],
  })
}

const VEHICLE_ICONS = {
  ambulance: makeMarker('ambulance', '#ff3b3b', '#ff3b3b'),
  fire_truck: makeMarker('fire_truck', '#ff7c2a', '#ff7c2a'),
  police: makeMarker('police', '#2979ff', '#2979ff'),
}

const ORIGIN_ICON = makeMarker('O', '#111520')
const DEST_ICON = makeMarker('D', '#00e676')

const QUICK_LOCATIONS = [
  { name: 'Jewel Chowk', lat: 32.7303, lon: 74.8569 },
  { name: 'Bikram Chowk', lat: 32.7196, lon: 74.8681 },
  { name: 'Gandhi Nagar', lat: 32.7095, lon: 74.8732 },
  { name: 'Janipur', lat: 32.7544, lon: 74.8427 },
  { name: 'Trikuta Nagar', lat: 32.7032, lon: 74.8812 },
  { name: 'Railway Station', lat: 32.7075, lon: 74.8795 },
  { name: 'SMGS Hospital', lat: 32.7297, lon: 74.8668 },
  { name: 'Bakshi Nagar', lat: 32.7384, lon: 74.8465 },
]

function MapClickHandler({ onMapClick }) {
  useMapEvents({
    click: (e) => {
      onMapClick(e.latlng.lat, e.latlng.lng)
    },
  })
  return null
}

export default function DemoMode() {
  const { addToast, ToastContainer } = useToasts()
  const { isDark } = useTheme()
  const [vehicles, setVehicles] = useState([])
  const [selectedVehicleId, setSelectedVehicleId] = useState(null)
  const [isSimulating, setIsSimulating] = useState(false)
  const [settingMode, setSettingMode] = useState(null) // 'origin' | 'destination'
  
  const simulationIntervalRef = useRef(null)
  const activeTripsRef = useRef({}) // { vehicleId: { route, currentIndex, speedMultiplier } }

  const addVehicle = () => {
    if (vehicles.length >= 30) {
      addToast({ level: 'warning', title: 'Limit Reached', message: 'Maximum 30 simulated vehicles allowed.' })
      return
    }
    const type = vehicles.length % 3 === 0 ? 'ambulance' : vehicles.length % 3 === 1 ? 'police' : 'fire_truck'
    const id = `DEMO-${type.substring(0, 3).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`
    
    const newVehicle = {
      id,
      type,
      speed: 'normal', // slow, normal, fast
      origin: null,
      destination: null,
      status: 'idle',
      currentPos: null,
      route: null,
      progress: 0,
    }
    setVehicles([...vehicles, newVehicle])
    setSelectedVehicleId(id)
  }

  const removeVehicle = (id) => {
    if (isSimulating) {
      endTrip(id).catch(() => {})
    }
    setVehicles(vehicles.filter(v => v.id !== id))
    if (selectedVehicleId === id) setSelectedVehicleId(null)
    delete activeTripsRef.current[id]
  }

  const updateVehicleConfig = (id, updates) => {
    setVehicles(prev => prev.map(v => v.id === id ? { ...v, ...updates } : v))
  }

  const handleMapClick = (lat, lon) => {
    if (!selectedVehicleId || !settingMode) return
    const pos = { lat, lon, name: `Manual (${lat.toFixed(4)}, ${lon.toFixed(4)})` }
    if (settingMode === 'origin') {
      updateVehicleConfig(selectedVehicleId, { origin: pos, currentPos: [lat, lon] })
    } else {
      updateVehicleConfig(selectedVehicleId, { destination: pos })
    }
    setSettingMode(null)
  }

  const startSimulation = async () => {
    console.log("Demo Simulation Start Requested. Current Vehicles:", vehicles);
    
    try {
      const validVehicles = (vehicles || []).filter(v => v.origin?.lat && v.origin?.lon && v.destination?.lat && v.destination?.lon)
      
      if (validVehicles.length === 0) {
        addToast('Please configure at least one vehicle with valid origin and destination.', 'error')
        return
      }

      setIsSimulating(true)
      addToast(`Launching simulation for ${validVehicles.length} vehicles...`, 'info')

      const newActiveTrips = {}

      for (const v of validVehicles) {
        try {
          const res = await startTrip(v.id, {
            vehicle_type: v.type || 'ambulance',
            driver_name: `Demo Driver (${v.id})`,
            origin_name: v.origin.name,
            origin_lat: v.origin.lat,
            origin_lon: v.origin.lon,
            dest_name: v.destination.name,
            dest_lat: v.destination.lat,
            dest_lon: v.destination.lon,
            is_demo: true
          })

          const routeData = res?.data?.route
          if (!routeData || !routeData.polyline || !Array.isArray(routeData.polyline) || routeData.polyline.length === 0) {
            console.error(`Invalid route for vehicle ${v.id}:`, routeData)
            addToast(`Could not generate route for ${v.id}. Skipping.`, 'warning')
            continue
          }

          newActiveTrips[v.id] = {
            route: routeData.polyline,
            currentIndex: 0,
            speedMultiplier: v.speed === 'fast' ? 3 : v.speed === 'normal' ? 2 : 1,
            status: 'on_route'
          }
          
          updateVehicleConfig(v.id, { status: 'on_route', route: routeData.polyline })
        } catch (err) {
          console.error(`Failed to start trip for ${v.id}:`, err)
          addToast(`Failed to initialize ${v.id}. Connection error.`, 'error')
        }
      }

      if (Object.keys(newActiveTrips).length === 0) {
        setIsSimulating(false)
        addToast('No vehicles could be initialized. Simulation aborted.', 'error')
        return
      }

      activeTripsRef.current = newActiveTrips

      // Clear any existing interval before starting a new one
      if (simulationIntervalRef.current) clearInterval(simulationIntervalRef.current)

      simulationIntervalRef.current = setInterval(async () => {
        try {
          const currentTrips = activeTripsRef.current
          if (!currentTrips || Object.keys(currentTrips).length === 0) return

          const updates = []

          for (const [vId, trip] of Object.entries(currentTrips)) {
            if (!trip || trip.status === 'arrived' || !trip.route || trip.route.length === 0) continue

            let nextIdx = trip.currentIndex + (trip.speedMultiplier || 1)
            if (nextIdx >= trip.route.length - 1) {
              nextIdx = trip.route.length - 1
              trip.status = 'arrived'
            }
            trip.currentIndex = nextIdx

            const pos = trip.route[nextIdx]
            if (!pos || pos.length < 2) continue
            
            const [lat, lon] = pos
            
            // Push update to backend
            updates.push(updateLocation(vId, { lat, lon, speed: (trip.speedMultiplier || 1) * 20 }))

            // Update local state for map rendering
            setVehicles(prev => (prev || []).map(v => 
              v.id === vId ? { 
                ...v, 
                currentPos: [lat, lon], 
                progress: Math.round((nextIdx / (trip.route.length - 1)) * 100),
                status: trip.status
              } : v
            ))
          }

          if (updates.length > 0) {
            await Promise.all(updates).catch(err => console.warn('Simulation update batch error:', err))
          }

          if (Object.values(currentTrips).every(t => t.status === 'arrived')) {
            clearInterval(simulationIntervalRef.current)
            setIsSimulating(false)
            addToast('Simulation completed. All vehicles arrived.', 'success')
          }
        } catch (loopErr) {
          console.error('Simulation loop internal error:', loopErr)
        }
      }, 2000)
    } catch (startErr) {
      console.error('Failed to start simulation pipeline:', startErr)
      setIsSimulating(false)
      addToast('Critical simulation error. Check console for details.', 'error')
    }
  }

  const stopSimulation = () => {
    clearInterval(simulationIntervalRef.current)
    setIsSimulating(false)
    vehicles.forEach(v => endTrip(v.id).catch(() => {}))
    setVehicles(vehicles.map(v => ({ ...v, status: 'idle', progress: 0 })))
    activeTripsRef.current = {}
    addToast('Simulation stopped.', 'info')
  }

  useEffect(() => {
    return () => {
      if (simulationIntervalRef.current) clearInterval(simulationIntervalRef.current)
    }
  }, [])

  const selectedVehicle = useMemo(() => vehicles.find(v => v.id === selectedVehicleId), [vehicles, selectedVehicleId])

  const [sidebarWidth, setSidebarWidth] = useState(380)
  const [isSidebarDragging, setIsSidebarDragging] = useState(false)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)

  useEffect(() => {
    if (!isSidebarDragging) return

    const handleMouseMove = (e) => {
      let newWidth = e.clientX
      if (newWidth < 150) {
        newWidth = 0
      } else if (newWidth > 600) {
        newWidth = 600
      }
      setSidebarWidth(newWidth)
    }

    const handleMouseUp = () => {
      setIsSidebarDragging(false)
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }
  }, [isSidebarDragging])

  const startSidebarResize = (e) => {
    e.preventDefault()
    setIsSidebarDragging(true)
  }

  return (
    <>
    <div className={`mobile-overlay ${isMobileSidebarOpen ? 'open' : ''}`} onClick={() => setIsMobileSidebarOpen(false)} />
    <div className="demo-layout" style={{ userSelect: isSidebarDragging ? 'none' : 'auto' }}>
      <aside className={`demo-sidebar ${isMobileSidebarOpen ? 'open' : ''}`} style={{ width: sidebarWidth === 0 ? '0px' : `${sidebarWidth}px`, overflowX: 'hidden' }}>
        <div style={{ minWidth: '380px', opacity: sidebarWidth < 100 ? 0 : 1, transition: 'opacity 0.2s', display: 'flex', flexDirection: 'column', height: '100%' }}>
          <div className="sidebar-hdr">
          <Link to="/" className="back-link">
            <ArrowLeft size={16} />
          </Link>
          <Zap size={20} color="var(--accent-cyan)" />
          <span style={{ fontWeight: 800, fontSize: 18 }}>Demo Simulator</span>
        </div>

        <div className="sidebar-actions">
          <button className="btn btn-primary w-full" onClick={addVehicle} disabled={isSimulating}>
            <Plus size={16} /> Add Vehicle
          </button>
          {isSimulating ? (
            <button className="btn btn-secondary w-full" style={{ borderColor: 'var(--accent-red)', color: 'var(--accent-red)' }} onClick={stopSimulation}>
              <Square size={16} /> Stop Simulation
            </button>
          ) : (
            <button 
              className="btn btn-primary w-full" 
              style={{ background: 'var(--accent-green)', borderColor: 'var(--accent-green)' }} 
              onClick={startSimulation} 
              disabled={vehicles.length === 0 || !vehicles.some(v => v.origin?.lat && v.destination?.lat)}
              title={vehicles.length === 0 || !vehicles.some(v => v.origin?.lat && v.destination?.lat) ? "Please configure at least one vehicle with an origin and destination." : ""}
            >
              <Play size={16} /> Start Simulation
            </button>
          )}
        </div>

        <div className="vehicle-list">
          {vehicles.map(v => (
            <div 
              key={v.id} 
              className={`vehicle-card ${selectedVehicleId === v.id ? 'active' : ''}`}
              onClick={() => setSelectedVehicleId(v.id)}
            >
              <div className="v-card-hdr">
                <div className={`v-icon-wrap ${v.type}`}>
                  {v.type === 'ambulance' ? <Ambulance size={14} /> : v.type === 'police' ? <Shield size={14} /> : <Activity size={14} />}
                </div>
                <div className="v-info">
                  <div className="v-id">{v.id}</div>
                  <div className="v-status">{v.status} • {v.progress}%</div>
                </div>
                <button className="v-remove" onClick={(e) => { e.stopPropagation(); removeVehicle(v.id); }}>
                  <Trash2 size={14} />
                </button>
              </div>
              {v.status === 'on_route' && (
                <div className="v-progress-bar">
                  <div className="v-progress-fill" style={{ width: `${v.progress}%` }} />
                </div>
              )}
            </div>
          ))}
          {vehicles.length === 0 && (
            <div className="empty-state">
              <Settings2 size={32} />
              <p>Add a vehicle to start simulating</p>
            </div>
          )}
        </div>

        {selectedVehicle && !isSimulating && (
          <div className="config-panel anim-slide-up">
            <h4 className="config-title">Configure {selectedVehicle.id}</h4>
            
            <div className="config-group">
              <label>Vehicle Type</label>
              <div className="type-toggle">
                {['ambulance', 'police', 'fire_truck'].map(t => (
                  <button 
                    key={t}
                    className={selectedVehicle.type === t ? 'active' : ''}
                    onClick={() => updateVehicleConfig(selectedVehicle.id, { type: t })}
                  >
                    {t.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            <div className="config-group">
              <label>Simulated Speed</label>
              <div className="type-toggle">
                {['slow', 'normal', 'fast'].map(s => (
                  <button 
                    key={s}
                    className={selectedVehicle.speed === s ? 'active' : ''}
                    onClick={() => updateVehicleConfig(selectedVehicle.id, { speed: s })}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="config-group">
              <label>Origin</label>
              <div className="loc-box" onClick={() => setSettingMode('origin')} style={{ borderColor: settingMode === 'origin' ? 'var(--accent-blue)' : '' }}>
                <MapPin size={14} color="var(--accent-blue)" />
                <span>{selectedVehicle.origin?.name || 'Click map or pick below'}</span>
              </div>
              <div className="quick-picks">
                {QUICK_LOCATIONS.slice(0, 4).map(loc => (
                  <button key={loc.name} onClick={() => updateVehicleConfig(selectedVehicle.id, { origin: loc, currentPos: [loc.lat, loc.lon] })}>
                    {loc.name}
                  </button>
                ))}
              </div>
            </div>

            <div className="config-group">
              <label>Destination</label>
              <div className="loc-box" onClick={() => setSettingMode('destination')} style={{ borderColor: settingMode === 'destination' ? 'var(--accent-orange)' : '' }}>
                <Navigation size={14} color="var(--accent-orange)" />
                <span>{selectedVehicle.destination?.name || 'Click map or pick below'}</span>
              </div>
              <div className="quick-picks">
                {QUICK_LOCATIONS.slice(4).map(loc => (
                  <button key={loc.name} onClick={() => updateVehicleConfig(selectedVehicle.id, { destination: loc })}>
                    {loc.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        </div>
      </aside>

      <div 
        className={`sidebar-resizer ${isSidebarDragging ? 'dragging' : ''}`}
        onMouseDown={startSidebarResize}
      >
        <div 
          className="resizer-toggle" 
          onClick={(e) => { e.stopPropagation(); setSidebarWidth(sidebarWidth === 0 ? 380 : 0); }}
        >
          {sidebarWidth === 0 ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
        </div>
      </div>

      <main className="demo-map">
        <button className="hamburger-btn" onClick={() => setIsMobileSidebarOpen(true)} style={{ position: 'absolute', top: 14, right: 14, zIndex: 1000 }}>
          <Menu size={20} />
        </button>
        <MapContainer center={[32.7262, 74.855]} zoom={13} style={{ height: '100%', width: '100%' }}>
          <TileLayer 
            key={isDark ? 'dark' : 'light'} 
            url={isDark ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png' : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'} 
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' 
          />
          <MapClickHandler onMapClick={handleMapClick} />
          
          {vehicles.map(v => (
            <React.Fragment key={v.id}>
              {v.origin && <Marker position={[v.origin.lat, v.origin.lon]} icon={ORIGIN_ICON}><Popup>Origin: {v.id}</Popup></Marker>}
              {v.destination && <Marker position={[v.destination.lat, v.destination.lon]} icon={DEST_ICON}><Popup>Dest: {v.id}</Popup></Marker>}
              {v.currentPos && <Marker position={v.currentPos} icon={VEHICLE_ICONS[v.type] || VEHICLE_ICONS.ambulance}><Popup>{v.id} ({v.status})</Popup></Marker>}
              {v.route && <Polyline positions={v.route} color="var(--accent-blue)" weight={3} opacity={0.5} />}
            </React.Fragment>
          ))}
        </MapContainer>
        {settingMode && (
          <div className="map-overlay-hint">
            Click on the map to set {settingMode} for {selectedVehicleId}
          </div>
        )}
      </main>

      <style>{`
        .demo-layout {
          display: flex;
          height: 100%;
          background: var(--bg-surface);
        }
        .demo-sidebar {
          display: flex;
          flex-direction: column;
          background: var(--bg-card);
          z-index: 10;
          flex-shrink: 0;
        }
        .demo-sidebar::-webkit-scrollbar {
          width: 0px;
          background: transparent;
        }
        .sidebar-resizer {
          width: 4px;
          background: var(--border);
          cursor: col-resize;
          z-index: 50;
          transition: background 0.2s, width 0.2s;
          position: relative;
        }
        .sidebar-resizer:hover, .sidebar-resizer.dragging {
          background: var(--accent-blue);
          width: 6px;
        }
        .resizer-toggle {
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          width: 32px;
          height: 32px;
          background: var(--bg-surface);
          border: 1px solid var(--border);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          color: var(--text-secondary);
          z-index: 100;
          box-shadow: 0 2px 4px rgba(0,0,0,0.1);
          transition: color 0.2s, background 0.2s;
        }
        .resizer-toggle:hover {
          color: var(--accent-blue);
          border-color: var(--accent-blue);
        }
        .sidebar-hdr {
          padding: 20px;
          border-bottom: 1px solid var(--border);
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .back-link {
          color: var(--text-secondary);
          display: flex;
          align-items: center;
          justify-content: center;
          width: 32px;
          height: 32px;
          border-radius: 50%;
          transition: background 0.2s;
        }
        .back-link:hover { background: var(--bg-hover); color: var(--text-primary); }

        .sidebar-actions {
          padding: 20px;
          display: flex;
          flex-direction: column;
          gap: 10px;
          border-bottom: 1px solid var(--border);
        }

        .vehicle-list {
          flex: 1;
          overflow-y: auto;
          padding: 10px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .vehicle-card {
          background: var(--bg-hover);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          padding: 12px;
          cursor: pointer;
          transition: all 0.2s;
        }
        .vehicle-card:hover { border-color: var(--border-med); }
        .vehicle-card.active { border-color: var(--accent-blue); background: var(--bg-card); }

        .v-card-hdr {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .v-icon-wrap {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .v-icon-wrap.ambulance { background: rgba(255,59,59,0.1); color: var(--accent-red); }
        .v-icon-wrap.police { background: rgba(41,121,255,0.1); color: var(--accent-blue); }
        .v-icon-wrap.fire_truck { background: rgba(255,152,0,0.1); color: var(--accent-orange); }

        .v-info { flex: 1; }
        .v-id { font-size: 13px; font-weight: 700; }
        .v-status { font-size: 11px; color: var(--text-muted); text-transform: capitalize; }
        .v-remove { 
          color: var(--text-muted); 
          background: none; border: none; 
          padding: 4px; cursor: pointer; 
          opacity: 0.5; transition: 0.2s; 
        }
        .v-remove:hover { color: var(--accent-red); opacity: 1; }

        .v-progress-bar { height: 4px; background: var(--border); border-radius: 2px; margin-top: 10px; overflow: hidden; }
        .v-progress-fill { height: 100%; background: var(--accent-green); transition: width 0.5s; }

        .empty-state {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 40px 20px;
          color: var(--text-muted);
          text-align: center;
          gap: 12px;
        }
        .empty-state p { font-size: 13px; }

        .config-panel {
          padding: 20px;
          background: var(--bg-hover);
          border-top: 1px solid var(--border);
        }
        .config-title { margin: 0 0 16px; font-size: 14px; font-weight: 800; }
        .config-group { margin-bottom: 16px; }
        .config-group label { display: block; font-size: 11px; font-weight: 700; color: var(--text-muted); text-transform: uppercase; margin-bottom: 8px; }

        .type-toggle { display: flex; gap: 4px; background: var(--bg-card); padding: 4px; border-radius: var(--radius-md); border: 1px solid var(--border); }
        .type-toggle button {
          flex: 1; padding: 6px; border: none; border-radius: 4px;
          background: none; color: var(--text-secondary); font-size: 11px;
          font-weight: 600; cursor: pointer; transition: 0.2s;
          text-transform: capitalize;
        }
        .type-toggle button.active { background: var(--accent-blue); color: white; }

        .loc-box {
          display: flex; align-items: center; gap: 10px;
          padding: 10px 14px; background: var(--bg-card);
          border: 1px solid var(--border); border-radius: var(--radius-md);
          font-size: 13px; cursor: pointer; transition: 0.2s;
        }
        .loc-box:hover { border-color: var(--border-med); }
        .loc-box span { 
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis; 
          color: var(--text-primary); font-weight: 500;
        }

        .quick-picks { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin-top: 6px; }
        .quick-picks button {
          padding: 6px; font-size: 10px; background: var(--bg-card);
          border: 1px solid var(--border); border-radius: 4px;
          color: var(--text-secondary); cursor: pointer; text-align: left;
          white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .quick-picks button:hover { border-color: var(--border-med); color: var(--text-primary); }

        .demo-map { flex: 1; position: relative; }
        .map-overlay-hint {
          position: absolute; top: 20px; left: 50%; transform: translateX(-50%);
          z-index: 1000; background: var(--bg-overlay); color: white;
          padding: 8px 16px; border-radius: 99px; font-size: 12px;
          font-weight: 600; box-shadow: 0 4px 12px rgba(0,0,0,0.2);
          pointer-events: none; backdrop-filter: blur(8px);
        }

        @media (max-width: 768px) {
          .demo-sidebar {
            position: fixed !important;
            top: 56px;
            bottom: 0;
            left: -100%;
            height: calc(100vh - 56px) !important;
            z-index: 2000;
            width: 85% !important;
            max-width: 320px;
            transition: left 0.3s cubic-bezier(0.4, 0, 0.2, 1) !important;
            box-shadow: var(--shadow-lg);
          }
          .demo-sidebar.open {
            left: 0;
          }
          .sidebar-resizer { display: none !important; }
        }
      `}</style>
      <ToastContainer />
    </div>
    </>
  )
}
