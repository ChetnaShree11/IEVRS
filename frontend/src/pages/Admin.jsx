import React, { useCallback, useEffect, useRef, useState, useMemo } from 'react'
import { useToasts } from '../components/Toasts'
import { MapContainer, Marker, Popup, TileLayer, Polyline, Tooltip, Circle, useMap } from 'react-leaflet'
import L from 'leaflet'
import {
  Activity, Ambulance, AlertTriangle, LayoutDashboard, Search, Filter,
  Wifi, WifiOff, Bell, CheckCircle2, Clock, Car, X, History, MapPin, Gauge, Shield, Navigation,
  ChevronRight, ChevronLeft, Trash2, Radio, Menu, Phone
} from 'lucide-react'
import { getStats, listVehicles, getEvents, createEvent, acknowledgeAssistance, pingVehicle, requestVehicleLocation, deleteEvent, clearAllEvents, getVehicleClearance, deleteVehicle } from '../services/api'
import { useWebSocket } from '../services/websocket'
import { useTheme } from '../components/ThemeProvider'

const JAMMU_CENTER = [32.7266, 74.8691]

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
const DESTINATION_ICON = makeMarker('D', '#00e676')

const getLiveLat = (vehicle) => vehicle?.lat ?? vehicle?.current_lat ?? vehicle?.current?.lat
const getLiveLon = (vehicle) => vehicle?.lon ?? vehicle?.current_lon ?? vehicle?.current?.lon
const getOriginLat = (vehicle) => vehicle?.origin_lat ?? vehicle?.origin?.lat
const getOriginLon = (vehicle) => vehicle?.origin_lon ?? vehicle?.origin?.lon
const getOriginName = (vehicle) => vehicle?.origin_name ?? vehicle?.origin?.name
const getDestinationLat = (vehicle) => vehicle?.dest_lat ?? vehicle?.destination?.lat
const getDestinationLon = (vehicle) => vehicle?.dest_lon ?? vehicle?.destination?.lon
const getDestinationName = (vehicle) => vehicle?.dest_name ?? vehicle?.destination?.name

const normalizeVehicleUpdate = (update = {}) => ({
  ...update,
  current_lat: update.lat ?? update.current_lat,
  current_lon: update.lon ?? update.current_lon,
  origin_lat: update.origin?.lat ?? update.origin_lat,
  origin_lon: update.origin?.lon ?? update.origin_lon,
  origin_name: update.origin?.name ?? update.origin_name,
  dest_lat: update.destination?.lat ?? update.dest_lat,
  dest_lon: update.destination?.lon ?? update.dest_lon,
  dest_name: update.destination?.name ?? update.dest_name,
})

// Programmatic map recentering component
function MapRecenter({ center }) {
  const map = useMap()
  useEffect(() => {
    if (center && center[0] != null && center[1] != null) {
      map.setView(center, 14, { animate: true })
    }
  }, [center, map])
  return null
}

function getDist(lat1, lon1, lat2, lon2) {
  return Math.sqrt(Math.pow(lat1 - lat2, 2) + Math.pow(lon1 - lon2, 2));
}

function StatCard({ icon: Icon, label, value, color, sub, highlight }) {
  return (
    <div className={`stat-card ${highlight ? 'highlight-pulse' : ''}`} style={highlight ? { borderColor: color, background: `${color}10` } : {}}>
      <div className="stat-card-hdr">
        <span className="stat-label">{label}</span>
        <div className="stat-icon-wrap" style={{ background: `${color}18`, border: `1px solid ${color}30` }}>
          <Icon size={16} color={color} />
        </div>
      </div>
      <div className="stat-number" style={{ color }}>{value ?? '-'}</div>
      {sub && <div className="stat-sub" style={highlight ? { color } : {}}>{sub}</div>}
    </div>
  )
}

export default function AdminPage() {
  const { isDark } = useTheme()
  const getProfileDriverName = (v) => {
    if (!v) return 'Rahul Sharma';
    if (v.driver_name && v.driver_name !== 'Unknown') return v.driver_name;
    const vid = (v.vehicle_id || '').toUpperCase();
    if (vid.includes('AMB-001')) return 'Rahul Sharma';
    if (vid.includes('AMB-002')) return 'Aman Verma';
    if (vid.includes('POL-001')) return 'Priya Singh';
    if (vid.includes('POL-002')) return 'Arjun Singh';
    if (vid.includes('FIRE-001')) return 'Rohan Gupta';
    if (vid.includes('FIRE-002')) return 'Neha Kapoor';
    return 'Rahul Sharma';
  };

  const getProfilePhone = (v) => {
    if (!v) return '+91 9876543210';
    if (v.driver_phone) return v.driver_phone;
    const vid = (v.vehicle_id || '').toUpperCase();
    if (vid.includes('AMB-001')) return '+91 9876543210';
    if (vid.includes('AMB-002')) return '+91 9876543211';
    if (vid.includes('POL-001')) return '+91 9876543212';
    if (vid.includes('POL-002')) return '+91 9876543213';
    if (vid.includes('FIRE-001')) return '+91 9876543214';
    if (vid.includes('FIRE-002')) return '+91 9876543215';
    return '+91 9876543210';
  };

  const getProfileDestination = (v) => {
    if (!v) return 'Gandhi Nagar Hospital';
    if (v.dest_name) return v.dest_name;
    const vid = (v.vehicle_id || '').toUpperCase();
    if (vid.includes('AMB-001')) return 'Gandhi Nagar Hospital';
    if (vid.includes('AMB-002')) return 'SMGS Hospital';
    if (vid.includes('POL-001')) return 'Jewel Chowk';
    if (vid.includes('POL-002')) return 'Bus Stand Junction';
    if (vid.includes('FIRE-001')) return 'Talab Tillo Area';
    if (vid.includes('FIRE-002')) return 'Ware House Sector';
    return 'Gandhi Nagar Hospital';
  };

  const [liveOnly, setLiveOnly] = useState(true)
  const [stats, setStats] = useState(null)
  const [activeAlerts, setActiveAlerts] = useState([]) // {id, type, message, vehicle_id}
  const [vehicles, setVehicles] = useState([])
  const [trails, setTrails] = useState({})
  const [lastRefresh, setLastRefresh] = useState(null)
  
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [sortBy, setSortBy] = useState('priority')
  
  const [activityFeed, setActivityFeed] = useState([])
  const [terminalFilter, setTerminalFilter] = useState('all')
  const [terminalSearch, setTerminalSearch] = useState('')
  const filteredLogs = useMemo(() => {
    return activityFeed.filter(event => {
      if (terminalFilter !== 'all' && event.event_type !== terminalFilter) {
        return false
      }
      if (terminalSearch.trim()) {
        const query = terminalSearch.toLowerCase()
        const vehicleId = (event.vehicle_id || '').toLowerCase()
        const message = (event.displayMessage || event.message || '').toLowerCase()
        return vehicleId.includes(query) || message.includes(query)
      }
      return true
    })
  }, [activityFeed, terminalFilter, terminalSearch])

  const [selectedVehicle, setSelectedVehicle] = useState(null)
  const [selectedVehicleClearance, setSelectedVehicleClearance] = useState(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [mapCenter, setMapCenter] = useState(null)
  const [activePings, setActivePings] = useState({}) // { [vehicle_id]: boolean }
  
  const [sidebarWidth, setSidebarWidth] = useState(340)
  const [isSidebarDragging, setIsSidebarDragging] = useState(false)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)

  // Map vehicle search state
  const [mapSearchQuery, setMapSearchQuery] = useState('')
  const [isMapSearchOpen, setIsMapSearchOpen] = useState(false)
  const mapSearchRef = React.useRef(null)

  const [currentTime, setCurrentTime] = useState(new Date())
  const [leftPanelOpen, setLeftPanelOpen] = useState(true)
  const [rightPanelOpen, setRightPanelOpen] = useState(true)
  const [activeLeftTab, setActiveLeftTab] = useState('directory')
  const [activeViewMode, setActiveViewMode] = useState('all')

  const handleViewModeChange = (mode) => {
    setActiveViewMode(mode)
    if (mode === 'map') {
      setLeftPanelOpen(false)
      setRightPanelOpen(false)
    } else if (mode === 'drivers') {
      setLeftPanelOpen(true)
      setRightPanelOpen(false)
      setActiveLeftTab('directory')
    } else if (mode === 'events') {
      setLeftPanelOpen(false)
      setRightPanelOpen(true)
    } else if (mode === 'alerts') {
      setLeftPanelOpen(true)
      setRightPanelOpen(false)
      setActiveLeftTab('alerts')
    } else if (mode === 'all') {
      setLeftPanelOpen(true)
      setRightPanelOpen(true)
      setActiveLeftTab('directory')
    }
  }

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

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

  // Click-outside to close map search dropdown
  useEffect(() => {
    const handler = (e) => {
      if (mapSearchRef.current && !mapSearchRef.current.contains(e.target)) {
        setIsMapSearchOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const liveVehiclesRef = useRef({})
  const vehicleStatusRef = useRef({})
  const vehicleEtaRef = useRef({})
  const { ToastContainer, addToast } = useToasts()

  const handleCreateEvent = async (vehicle_id, event_type, message) => {
    try {
      await createEvent({ vehicle_id, event_type, message })
    } catch (e) {
      console.error('Failed to create event', e)
    }
  }

  const fetchAll = useCallback(async () => {
    try {
      const [statsRes, vehiclesRes, eventsRes] = await Promise.all([
        getStats(),
        listVehicles(),
        getEvents()
      ])

      setStats(statsRes.data)
      
      const vData = vehiclesRes.data
      setVehicles(vData)
      
      // Initialize trails with current loc if possible
      const initialTrails = {}
      vData.forEach(v => {
        if (v.current_lat && v.current_lon) {
           initialTrails[v.vehicle_id] = [[v.current_lat, v.current_lon]]
        }
        vehicleStatusRef.current[v.vehicle_id] = v.status
        vehicleEtaRef.current[v.vehicle_id] = v.eta_minutes
      })
      setTrails(prev => ({ ...initialTrails, ...prev }))
      
      const fetchedEvents = eventsRes.data.map(e => {
        let displayMessage = e.message;
        let parsedData = null;
        try {
          const parsed = JSON.parse(e.message);
          if (parsed && typeof parsed === 'object' && parsed.type) {
            parsedData = parsed;
            if (parsed.final_message) {
               displayMessage = parsed.final_message;
            }
          }
        } catch (err) {}
        return {...e, time: new Date(e.timestamp), parsedData, displayMessage};
      })
      setActivityFeed(fetchedEvents)
      setLastRefresh(new Date())
    } catch (err) {
      console.error('Failed to fetch data from server', err)
    }
  }, [])

  useEffect(() => {
    fetchAll()
    const intervalId = setInterval(async () => {
      try {
        const statsRes = await getStats()
        setStats(statsRes.data)
        setLastRefresh(new Date())
      } catch {}
    }, 15000)
    return () => clearInterval(intervalId)
  }, [fetchAll])

  const processedEventsRef = useRef([])

  const isDuplicateEvent = useCallback((key, intervalMs = 1500) => {
    const now = Date.now()
    processedEventsRef.current = processedEventsRef.current.filter(item => now - item.timestamp < intervalMs)
    const exists = processedEventsRef.current.some(item => item.key === key)
    if (exists) return true
    processedEventsRef.current.push({ key, timestamp: now })
    return false
  }, [])

  const { connected } = useWebSocket('/ws/admin', (msg) => {
    if (msg.type === 'new_event') {
      const e = msg.data
      
      const eventKey = e.id ? `event-id-${e.id}` : `event-key-${e.vehicle_id}-${e.event_type}-${e.message}`
      if (isDuplicateEvent(eventKey)) return

      e.time = new Date(e.timestamp)
      
      let displayMessage = e.message;
      let parsedData = null;
      try {
        const parsed = JSON.parse(e.message);
        if (parsed && typeof parsed === 'object' && parsed.type) {
          parsedData = parsed;
          if (parsed.final_message) {
             displayMessage = parsed.final_message;
          }
        }
      } catch (err) {}
      
      e.parsedData = parsedData;
      e.displayMessage = displayMessage;

      setActivityFeed(prev => {
        if (prev.some(x => x.id === e.id)) return prev;
        return [e, ...prev].slice(0, 50)
      })
      
      if (e.event_type === 'emergency') {
        addToast({ level: 'critical', title: 'Assistance Request Sent', message: displayMessage || 'Priority assistance requested' })
        setActiveAlerts(prev => [{
          id: Date.now(),
          type: 'emergency',
          message: displayMessage || 'Priority assistance requested',
          vehicle_id: e.vehicle_id
        }, ...prev])
      }
      
      const msgLower = (e.message || '').toLowerCase();
      if (msgLower.includes("trip started")) {
        addToast({ level: 'success', title: 'Trip Started', message: displayMessage || e.message })
      } else if (msgLower.includes("arrived") || msgLower.includes("destination reached")) {
        addToast({ level: 'success', title: 'Destination Reached', message: displayMessage || e.message })
      } else if (msgLower.includes("location updated") || msgLower.includes("shared current location") || msgLower.includes("gps location pushed")) {
        addToast({ level: 'success', title: 'GPS Updated', message: displayMessage || e.message })
      } else if (msgLower.includes("pinged control center") || msgLower.includes("ping received")) {
        addToast({ level: 'info', title: 'Ping Received', message: displayMessage || e.message })
      } else if (msgLower.includes("route recalculated") || msgLower.includes("route generated")) {
        addToast({ level: 'success', title: 'Route Generated', message: displayMessage || e.message })
      }
    }

    if (msg.type === 'vehicle_removed') {
      const removedId = msg.data.vehicle_id;
      setVehicles(prev => prev.filter(v => v.vehicle_id !== removedId));
      setTrails(prev => { const n = {...prev}; delete n[removedId]; return n; });
      delete vehicleStatusRef.current[removedId];
      delete vehicleEtaRef.current[removedId];
      delete liveVehiclesRef.current[removedId];
      setSelectedVehicle(prev => prev?.vehicle_id === removedId ? null : prev);
      return;
    }

    if (msg.type === 'clearance_update') {
      const clearance = msg.data
      if (selectedVehicle?.vehicle_id === clearance.vehicle_id) {
        setSelectedVehicleClearance(clearance)
      }
    }

    if (msg.type === 'vehicle_update') {
      const update = normalizeVehicleUpdate(msg.data)
      
      // Update selected vehicle popup if it is open
      setSelectedVehicle(prev => {
        if (prev?.vehicle_id === update.vehicle_id) {
          return { ...prev, ...update }
        }
        return prev
      })

      // Trigger temporary map marker pulse animation on admin map
      if (update.ping_received) {
        setActivePings(prev => ({ ...prev, [update.vehicle_id]: true }))
        setTimeout(() => {
          setActivePings(prev => ({ ...prev, [update.vehicle_id]: false }))
        }, 4000)
      }
      
      // Handle side-effects using refs to avoid React StrictMode double-invocations
      const lastStatus = vehicleStatusRef.current[update.vehicle_id]
      if (update.status && update.status !== lastStatus) {
        if (update.status === 'offline') {
          handleCreateEvent(update.vehicle_id, 'error', `Vehicle ${update.vehicle_id} went offline`)
        } else if (update.status === 'delayed') {
          handleCreateEvent(update.vehicle_id, 'warning', `Vehicle ${update.vehicle_id} is reporting a delay`)
        } else if (update.status === 'arrived') {
          handleCreateEvent(update.vehicle_id, 'success', `Vehicle ${update.vehicle_id} arrived at destination`)
        } else if (update.status === 'on_route' && lastStatus) { // Require lastStatus so we don't fire on fresh boot
          handleCreateEvent(update.vehicle_id, 'info', `Vehicle ${update.vehicle_id} is now on route`)
        }
        vehicleStatusRef.current[update.vehicle_id] = update.status
      }

      const lastEta = vehicleEtaRef.current[update.vehicle_id]
      if (lastEta && update.eta_minutes && update.eta_minutes > lastEta + 5) {
        handleCreateEvent(update.vehicle_id, 'warning', `Vehicle ${update.vehicle_id} ETA increased by ${Math.round(update.eta_minutes - lastEta)} mins`)
      }
      if (update.eta_minutes !== undefined) {
        vehicleEtaRef.current[update.vehicle_id] = update.eta_minutes
      }

      liveVehiclesRef.current[update.vehicle_id] = {
        ...liveVehiclesRef.current[update.vehicle_id],
        ...update,
      }
      
      setTrails(prev => {
        if (update.lat == null || update.lon == null) return prev
        const currentTrail = prev[update.vehicle_id] || []
        const lastPt = currentTrail[currentTrail.length - 1]
        // only push if moved significantly or it's new
        if (!lastPt || (lastPt[0] !== update.lat || lastPt[1] !== update.lon)) {
           return { ...prev, [update.vehicle_id]: [...currentTrail, [update.lat, update.lon]].slice(-20) }
        }
        return prev
      })

      setVehicles((prev) => {
        const idx = prev.findIndex((v) => v.vehicle_id === update.vehicle_id)
        if (idx === -1) {
           fetchAll() // if completely new vehicle, re-fetch
           return prev
        }
        
        const current = prev[idx]
        const next = prev.slice()
        next[idx] = { 
          ...current, 
          ...update,
          current_lat: update.current_lat !== undefined ? update.current_lat : current.current_lat,
          current_lon: update.current_lon !== undefined ? update.current_lon : current.current_lon,
          origin_lat: update.origin_lat !== undefined ? update.origin_lat : current.origin_lat,
          origin_lon: update.origin_lon !== undefined ? update.origin_lon : current.origin_lon,
          origin_name: update.origin_name !== undefined ? update.origin_name : current.origin_name,
          dest_lat: update.dest_lat !== undefined ? update.dest_lat : current.dest_lat,
          dest_lon: update.dest_lon !== undefined ? update.dest_lon : current.dest_lon,
          dest_name: update.dest_name !== undefined ? update.dest_name : current.dest_name,
          eta_minutes: update.eta_minutes !== undefined ? update.eta_minutes : current.eta_minutes,
          progress_percent: update.progress_percent !== undefined ? update.progress_percent : current.progress_percent,
          status: update.status !== undefined ? update.status : current.status
        }
        return next
      })
    }
  })

  const sortedAndFilteredVehicles = useMemo(() => {
    let result = vehicles.filter(v => {
      // If liveOnly is ON, strictly show only 'on_route' or 'active' vehicles that are currently online or demo
      if (liveOnly) {
        if (v.status !== 'on_route' && v.status !== 'active') return false;
        if (!v.is_online && !v.is_demo) return false;
      }
      
      const matchesSearch = v.vehicle_id.toLowerCase().includes(searchQuery.toLowerCase()) || 
                            (v.driver_name && v.driver_name.toLowerCase().includes(searchQuery.toLowerCase()))
      const matchesStatus = statusFilter === 'all' || 
                            (statusFilter === 'issues' ? (v.status === 'offline' || v.status === 'delayed') : v.status === statusFilter)
      const matchesType = typeFilter === 'all' || v.vehicle_type === typeFilter
      return matchesSearch && matchesStatus && matchesType
    })

    result.sort((a, b) => {
      if (sortBy === 'priority') {
         const p = { offline: 1, delayed: 2, on_route: 3, idle: 4, arrived: 5 }
         return (p[a.status] || 99) - (p[b.status] || 99)
      } else if (sortBy === 'eta') {
         const etaA = a.eta_minutes ?? 999
         const etaB = b.eta_minutes ?? 999
         return etaA - etaB
      }
      return 0
    })

    return result
  }, [vehicles, searchQuery, statusFilter, typeFilter, sortBy, liveOnly])

  const mapMarkers = sortedAndFilteredVehicles
    .map((vehicle) => {
      const live = liveVehiclesRef.current[vehicle.vehicle_id]
      const merged = { ...vehicle, ...live }
      const lat = getLiveLat(merged)
      const lon = getLiveLon(merged)
      if (lat == null || lon == null) return null
      return { ...merged, lat, lon }
    })
    .filter(Boolean)

  const selectedMapVehicle = (() => {
    if (!selectedVehicle) return null
    const rosterVehicle = vehicles.find((v) => v.vehicle_id === selectedVehicle.vehicle_id) || {}
    const live = liveVehiclesRef.current[selectedVehicle.vehicle_id] || {}
    const merged = { ...rosterVehicle, ...selectedVehicle, ...live }
    const routePoly = selectedVehicleClearance?.route_polyline || []
    const routeStart = routePoly[0]
    const routeEnd = routePoly[routePoly.length - 1]
    const lat = getLiveLat(merged) ?? routeStart?.[0]
    const lon = getLiveLon(merged) ?? routeStart?.[1]
    const originLat = getOriginLat(merged) ?? routeStart?.[0]
    const originLon = getOriginLon(merged) ?? routeStart?.[1]
    const destLat = getDestinationLat(merged) ?? routeEnd?.[0]
    const destLon = getDestinationLon(merged) ?? routeEnd?.[1]

    return {
      ...merged,
      lat,
      lon,
      originLat,
      originLon,
      originName: getOriginName(merged),
      destLat,
      destLon,
      destName: getDestinationName(merged),
    }
  })()

  const selectedVehicleVisibleOnMap = selectedMapVehicle
    ? mapMarkers.some((vehicle) => vehicle.vehicle_id === selectedMapVehicle.vehicle_id)
    : false

  const offlineCount = sortedAndFilteredVehicles.filter(v => v.status === 'offline').length
  const delayedCount = sortedAndFilteredVehicles.filter(v => v.status === 'delayed').length
  const issuesCount = offlineCount + delayedCount

  const handleVehicleClick = async (v) => {
    // Merge live data immediately for the modal
    const live = liveVehiclesRef.current[v.vehicle_id] || {}
    setSelectedVehicle({ ...v, ...live })
    setIsModalOpen(true)
    setSelectedVehicleClearance(null)
    
    const lat = live.lat ?? v.current_lat
    const lon = live.lon ?? v.current_lon
    if (lat != null && lon != null) {
      setMapCenter([lat, lon])
    }

    try {
      const res = await getVehicleClearance(v.vehicle_id)
      setSelectedVehicleClearance(res.data)
    } catch (e) {
      console.warn('Failed to fetch clearance for vehicle:', v.vehicle_id, e)
    }
  }

  const handleVehicleLocate = async (v) => {
    // Merge live data immediately
    const live = liveVehiclesRef.current[v.vehicle_id] || {}
    setSelectedVehicle({ ...v, ...live })
    setIsModalOpen(false) // just tracking visually, modal stays closed
    setSelectedVehicleClearance(null)
    
    const lat = live.lat ?? v.current_lat
    const lon = live.lon ?? v.current_lon
    if (lat != null && lon != null) {
      setMapCenter([lat, lon])
    }

    try {
      const res = await getVehicleClearance(v.vehicle_id)
      setSelectedVehicleClearance(res.data)
    } catch (e) {
      console.warn('Failed to fetch clearance for vehicle:', v.vehicle_id, e)
    }
  }

  const handleAcknowledgeAssistance = async (vehicle_id, alertId) => {
    try {
      await acknowledgeAssistance(vehicle_id)
      if (alertId) {
        setActiveAlerts(prev => prev.filter(a => a.id !== alertId))
      }
      fetchAll()
    } catch (err) {
      console.error('Failed to acknowledge assistance', err)
    }
  }

  const handleDeleteVehicle = async (vehicle_id, e) => {
    if (e) e.stopPropagation()
    if (!window.confirm(`Are you sure you want to permanently delete vehicle ${vehicle_id} from the roster?`)) return
    try {
      await deleteVehicle(vehicle_id)
      addToast({ level: 'success', title: 'Vehicle Removed', message: `Vehicle ${vehicle_id} has been permanently deleted.` })
      setVehicles(prev => prev.filter(v => v.vehicle_id !== vehicle_id))
      if (selectedVehicle?.vehicle_id === vehicle_id) {
        setSelectedVehicle(null)
      }
    } catch (err) {
      console.error('Failed to delete vehicle', err)
      addToast({ level: 'error', title: 'Delete Failed', message: `Could not delete vehicle ${vehicle_id}.` })
    }
  }

  const statusColors = {
    on_route: 'badge-blue',
    arrived: 'badge-green',
    idle: 'badge-gray',
    offline: 'badge-red',
    delayed: 'badge-orange',
    cancelled: 'badge-gray'
  }

  if (!stats) {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        height: '100%',
        flexDirection: 'column',
        background: 'var(--bg-base)',
        color: 'var(--text-primary)'
      }}>
        <svg className="anim-spin" style={{ width: 40, height: 40, marginBottom: 16, color: 'var(--accent-blue)' }} viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" style={{ opacity: 0.25 }} />
          <path fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
        <h3 style={{ margin: 0, fontWeight: 700 }}>Loading Command Center...</h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: 13, marginTop: 6 }}>Connecting to emergency databases</p>
      </div>
    );
  }  return (
    <div className={`admin-hud-layout view-${activeViewMode} ${isDark ? 'theme-dark' : 'theme-light'}`} style={{ userSelect: isSidebarDragging ? 'none' : 'auto' }}>
      {/* ALERTS OVERLAY */}
      {activeAlerts.length > 0 && (
        <div className="alerts-container">
          {activeAlerts.map(alert => (
            <div key={alert.id} className={`alert-item alert--${alert.type}`}>
              {/* Animated pulse ring */}
              <div className="alert-pulse-ring" />
              <div className="alert-icon-badge">
                <AlertTriangle size={16} />
              </div>
              <div className="alert-body">
                <div className="alert-header-row">
                  <span className="alert-type-label">{alert.type === 'emergency' ? '🚨 EMERGENCY' : '⚠ ALERT'}</span>
                  <span className="alert-vehicle-chip">{alert.vehicle_id}</span>
                </div>
                <p className="alert-msg">{alert.message}</p>
              </div>
              <div className="alert-actions">
                <button className="alert-btn alert-btn--primary" onClick={() => {
                  const v = vehicles.find(veh => veh.vehicle_id === alert.vehicle_id);
                  if (v) handleVehicleClick(v);
                  setActiveAlerts(prev => prev.filter(a => a.id !== alert.id));
                }}>Investigate</button>
                <button className="alert-btn alert-btn--ghost" onClick={() => handleAcknowledgeAssistance(alert.vehicle_id, alert.id)}>
                  Acknowledge
                </button>
                <button className="alert-dismiss-btn" onClick={() => setActiveAlerts(prev => prev.filter(a => a.id !== alert.id))}>
                  <X size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ToastContainer />
      
      {/* 1. TOP HUD HEADER */}
      <header className="admin-hud-header">
        <div className="hud-header-left">
          <div className="hud-logo-pulse">
            <LayoutDashboard size={20} color="var(--accent-red)" className="radar-icon" />
            <div className="radar-ping"></div>
          </div>
          <div className="hud-logo-text">
            <h1>IEVRS COMMAND</h1>
            <span className="hud-sub-logo">TACTICAL CONTROL PANEL</span>
          </div>
        </div>

        <div className="hud-header-center">
          <div className="hud-view-presets">
            <button 
              className={`preset-btn ${activeViewMode === 'map' ? 'active' : ''}`} 
              onClick={() => handleViewModeChange('map')}
              title="Show clean full screen map"
            >
              <Navigation size={13} />
              <span>Clean Map</span>
            </button>
            <button 
              className={`preset-btn ${activeViewMode === 'all' ? 'active' : ''}`} 
              onClick={() => handleViewModeChange('all')}
              title="Display all panels side-by-side"
            >
              <LayoutDashboard size={13} />
              <span>All Consoles</span>
            </button>
          </div>
        </div>

        <div className="hud-header-right">
          <div className="hud-live-clock">
            <span className="clock-ist">IST</span>
            <span className="clock-time">{currentTime.toLocaleTimeString()}</span>
          </div>
          <span className={`badge ${connected ? 'badge-green' : 'badge-red'}`} style={{ gap: '6px', padding: '4px 12px' }}>
            <span className="status-pulse-dot" />
            {connected ? 'LIVE TELEMETRY' : 'DISCONNECTED'}
          </span>
        </div>
      </header>

      {/* 2. MAIN SPLIT CONSOLE */}
      <div className="admin-console-body">
        
        {/* LEFT WORKSPACE PANEL (Directory, Alerts) */}
        <aside className={`console-panel panel-left ${leftPanelOpen ? 'open' : 'collapsed'}`}>
          <div className="panel-inner">
            <div className="panel-tab-bar">
              <button className={`panel-tab-btn ${activeLeftTab === 'directory' ? 'active' : ''}`} onClick={() => setActiveLeftTab('directory')}>
                <Car size={14} />
                <span>Fleet Directory</span>
              </button>
              <button className={`panel-tab-btn ${activeLeftTab === 'alerts' ? 'active' : ''}`} onClick={() => setActiveLeftTab('alerts')}>
                <AlertTriangle size={14} />
                <span>Crisis ({activityFeed.length})</span>
              </button>
            </div>

            <div className="panel-tab-content">
              {activeLeftTab === 'directory' && (
                <div className="tab-directory-pane">
                  {/* Search and Filters inside left panel */}
                  <div className="directory-filters">
                    <div className="search-box-wrap">
                      <Search size={14} className="search-box-icon" />
                      <input 
                        type="text" 
                        placeholder="Search fleet directory..." 
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                      />
                      {searchQuery && (
                        <button className="search-clear-btn" onClick={() => setSearchQuery('')}>
                          <X size={12} />
                        </button>
                      )}
                    </div>

                    <div className="type-filter-buttons">
                      <button className={`filter-btn ${typeFilter === 'all' ? 'active' : ''}`} onClick={() => setTypeFilter('all')}>All</button>
                      <button className={`filter-btn ${typeFilter === 'ambulance' ? 'active' : ''}`} onClick={() => setTypeFilter('ambulance')}>🚑 AMB</button>
                      <button className={`filter-btn ${typeFilter === 'fire_truck' ? 'active' : ''}`} onClick={() => setTypeFilter('fire_truck')}>🚒 FIRE</button>
                      <button className={`filter-btn ${typeFilter === 'police' ? 'active' : ''}`} onClick={() => setTypeFilter('police')}>🚔 POL</button>
                    </div>

                    <div className="status-sort-row">
                      <select className="hud-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                        <option value="all">All Statuses</option>
                        <option value="on_route">On Route</option>
                        <option value="arrived">Arrived</option>
                        <option value="idle">Idle</option>
                        <option value="issues">Issues</option>
                      </select>

                      <select className="hud-select" value={sortBy} onChange={e => setSortBy(e.target.value)}>
                        <option value="priority">Priority Sort</option>
                        <option value="eta">ETA Sort</option>
                      </select>

                      <label className="live-only-toggle" title="Show only currently active runs">
                        <input type="checkbox" checked={liveOnly} onChange={e => setLiveOnly(e.target.checked)} />
                        <span>Active</span>
                      </label>
                    </div>
                  </div>

                  {/* Vehicle Directory List */}
                  <div className="directory-scroll-list">
                    {sortedAndFilteredVehicles.length === 0 ? (
                      <div className="empty-state">
                        <Car size={32} style={{ opacity: 0.3, marginBottom: 8 }} />
                        <div>No matching units in fleet</div>
                      </div>
                    ) : (
                      sortedAndFilteredVehicles.map(v => {
                        const isSelected = selectedVehicle?.vehicle_id === v.vehicle_id
                        const borderColors = {
                          ambulance: 'var(--accent-red)',
                          fire_truck: 'var(--accent-orange)',
                          police: 'var(--accent-blue)'
                        }
                        const typeIcons = {
                          ambulance: <Ambulance size={14} />,
                          fire_truck: <Activity size={14} />,
                          police: <Shield size={14} />
                        }

                        return (
                          <div 
                            key={v.vehicle_id} 
                            className={`hud-vehicle-card ${isSelected ? 'active-selection' : ''} status-${v.status}`}
                            style={{ borderLeftColor: borderColors[v.vehicle_type] || 'var(--border)' }}
                            onClick={() => handleVehicleLocate(v)}
                          >
                            <div className="card-header">
                              <div className="v-identity">
                                <span className={`status-dot-pulse pulse-${v.status === 'offline' || v.status === 'delayed' ? 'red' : v.status === 'on_route' ? 'green' : 'orange'}`} />
                                <span className="v-id-code">{v.vehicle_id}</span>
                              </div>
                              <span className={`badge-type ${v.vehicle_type}`}>
                                {typeIcons[v.vehicle_type]}
                                <span>{v.vehicle_type.replace('_', ' ')}</span>
                              </span>
                            </div>

                            <div className="card-body">
                              <div className="driver-row">
                                <span className="driver-name-label">{getProfileDriverName(v)}</span>
                                <span className="mission-dest-label">→ {getProfileDestination(v)}</span>
                              </div>

                              {v.status === 'on_route' && (
                                <div className="card-telemetry-strip">
                                  <div className="tel-pill">
                                    <span className="tel-lbl">SPEED</span>
                                    <span className="tel-val">{(liveVehiclesRef.current[v.vehicle_id]?.speed || v.speed || 0).toFixed(0)} <span className="tel-u">km/h</span></span>
                                  </div>
                                  <div className="tel-pill">
                                    <span className="tel-lbl">ETA</span>
                                    <span className="tel-val">{v.eta_minutes ?? '--'} <span className="tel-u">min</span></span>
                                  </div>
                                  <div className="tel-pill">
                                    <span className="tel-lbl">PROG</span>
                                    <span className="tel-val">{v.progress_percent || 0}%</span>
                                  </div>
                                </div>
                              )}

                              {v.status === 'on_route' && (
                                <div className="hud-progress-bg">
                                  <div className="hud-progress-fill" style={{ 
                                    width: `${v.progress_percent || 0}%`,
                                    background: `linear-gradient(90deg, ${borderColors[v.vehicle_type]}, var(--accent-green))`
                                  }}></div>
                                </div>
                              )}
                            </div>

                            <div className="card-footer-actions">
                              <button className="btn-card-action" onClick={(e) => {
                                e.stopPropagation();
                                handleVehicleLocate(v);
                              }} title="Center map and track vehicle live">
                                <MapPin size={12} />
                                <span>Locate</span>
                              </button>
                              <button className="btn-card-action" onClick={(e) => {
                                e.stopPropagation();
                                handleVehicleClick(v);
                              }} title="Open full telemetry controls">
                                <Navigation size={12} />
                                <span>Tactical HUD</span>
                              </button>
                              <button className="btn-card-action-danger" onClick={(e) => handleDeleteVehicle(v.vehicle_id, e)} title="Remove vehicle permanently">
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>
              )}

              {activeLeftTab === 'analytics' && (
                <div className="tab-analytics-pane">
                  {/* Operation Analytics HUD */}
                  <div className="analytics-card-hud">
                    <h3>SYSTEM OPERATION STATS</h3>
                    <div className="metrics-grid-compact">
                      <div className="compact-metric">
                        <span className="m-label">Traffic Delay Index</span>
                        <div className="m-val-wrap">
                          <span className="m-val text-orange">42%</span>
                          <span className="m-change">OPTIMAL</span>
                        </div>
                        <div className="mini-bar-bg"><div className="mini-bar-fill orange" style={{ width: '42%' }}></div></div>
                      </div>

                      <div className="compact-metric">
                        <span className="m-label">Clearance Success</span>
                        <div className="m-val-wrap">
                          <span className="m-val text-green">98.4%</span>
                          <span className="m-change">↑ 0.6%</span>
                        </div>
                        <div className="mini-bar-bg"><div className="mini-bar-fill green" style={{ width: '98.4%' }}></div></div>
                      </div>

                      <div className="compact-metric">
                        <span className="m-label">Avg Override Latency</span>
                        <div className="m-val-wrap">
                          <span className="m-val text-blue">1.8s</span>
                          <span className="m-change">NOMINAL</span>
                        </div>
                      </div>

                      <div className="compact-metric">
                        <span className="m-label">Clearance Time Saved</span>
                        <div className="m-val-wrap">
                          <span className="m-val text-purple">34 mins</span>
                          <span className="m-change">SAVED</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="analytics-card-hud">
                    <h3>LIVE OVERRIDE INTERVENE</h3>
                    <div className="junctions-override-list">
                      <div className="junction-override-row active">
                        <div className="junc-info">
                          <span className="junc-indicator active" />
                          <span className="junc-name">SMGS Hospital Crossing</span>
                        </div>
                        <span className="badge badge-green">ACTIVE SIGNAL CLEAR</span>
                      </div>
                      <div className="junction-override-row active">
                        <div className="junc-info">
                          <span className="junc-indicator active" />
                          <span className="junc-name">Gandhi Nagar Crossing</span>
                        </div>
                        <span className="badge badge-green">ACTIVE SIGNAL CLEAR</span>
                      </div>
                      <div className="junction-override-row">
                        <div className="junc-info">
                          <span className="junc-indicator" />
                          <span className="junc-name">Jewel Chowk Junction</span>
                        </div>
                        <span className="badge badge-gray">STANDBY</span>
                      </div>
                      <div className="junction-override-row">
                        <div className="junc-info">
                          <span className="junc-indicator" />
                          <span className="junc-name">Bus Stand Crossing</span>
                        </div>
                        <span className="badge badge-gray">STANDBY</span>
                      </div>
                    </div>
                  </div>

                  <div className="analytics-card-hud">
                    <h3>ACTIVE FLEET DIVISION</h3>
                    <div className="fleet-ratio-bar">
                      <div className="ratio-segment amb" style={{ width: '40%' }} title="Ambulance: 40%">Ambulances</div>
                      <div className="ratio-segment fire" style={{ width: '20%' }} title="Fire Trucks: 20%">Fire</div>
                      <div className="ratio-segment pol" style={{ width: '40%' }} title="Police Patrol: 40%">Police</div>
                    </div>
                    <div className="ratio-legend-row">
                      <span className="rl-item text-red">🚑 40%</span>
                      <span className="rl-item text-orange">🚒 20%</span>
                      <span className="rl-item text-blue">🚔 40%</span>
                    </div>
                  </div>
                </div>
              )}

              {activeLeftTab === 'alerts' && (
                <div className="tab-alerts-pane" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                  {/* Alerts header with clear button */}
                  <div className="alerts-management-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid var(--border-color)', gap: '8px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span className="alerts-hdr-title" style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)', letterSpacing: '0.05em' }}>TACTICAL ALERTS & PINGS</span>
                      <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>{filteredLogs.length} OF {activityFeed.length} EVENTS</span>
                    </div>
                    {activityFeed.length > 0 && (
                      <button 
                        onClick={async () => {
                          if (window.confirm("Flush all tactical events and pings?")) {
                            try { await clearAllEvents() } catch {}
                            setActivityFeed([])
                          }
                        }}
                        style={{
                          background: 'rgba(255, 59, 48, 0.1)',
                          border: '1px solid rgba(255, 59, 48, 0.25)',
                          color: '#ff5a3c',
                          padding: '4px 8px',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: 10,
                          fontWeight: 600,
                          transition: 'all 0.2s'
                        }}
                        onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,59,48,0.2)'; e.currentTarget.style.borderColor = 'rgba(255,59,48,0.4)' }}
                        onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,59,48,0.1)'; e.currentTarget.style.borderColor = 'rgba(255,59,48,0.25)' }}
                        title="Clear all telemetry logs"
                      >
                        <Trash2 size={12} />
                        <span>CLEAR ALL</span>
                      </button>
                    )}
                  </div>

                  {/* Filter & Search Panel */}
                  <div style={{ padding: '10px 16px', borderBottom: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ position: 'relative', width: '100%' }}>
                      <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                      <input 
                        type="text" 
                        placeholder="Search logs by vehicle, driver or type..." 
                        value={terminalSearch}
                        onChange={e => setTerminalSearch(e.target.value)}
                        style={{
                          width: '100%',
                          background: 'rgba(0, 0, 0, 0.2)',
                          border: '1px solid var(--border-color)',
                          borderRadius: '8px',
                          padding: '6px 30px 6px 30px',
                          fontSize: 12,
                          color: 'var(--text-primary)',
                          outline: 'none'
                        }}
                      />
                      {terminalSearch && (
                        <button 
                          onClick={() => setTerminalSearch('')}
                          style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: 0 }}
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>

                    {/* Filter Pills */}
                    <div style={{ display: 'flex', gap: '4px', overflowX: 'auto', paddingBottom: '2px', scrollbarWidth: 'none' }}>
                      <button 
                        onClick={() => setTerminalFilter('all')} 
                        className={`term-filter-btn ${terminalFilter === 'all' ? 'active' : ''}`}
                        style={{
                          padding: '3px 8px',
                          borderRadius: '6px',
                          fontSize: 9,
                          fontWeight: 600,
                          border: '1px solid var(--border-color)',
                          cursor: 'pointer',
                          background: terminalFilter === 'all' ? 'var(--accent-blue)' : 'transparent',
                          color: terminalFilter === 'all' ? '#fff' : 'var(--text-secondary)'
                        }}
                      >ALL</button>
                      <button 
                        onClick={() => setTerminalFilter('emergency')} 
                        className={`term-filter-btn ${terminalFilter === 'emergency' ? 'active' : ''}`}
                        style={{
                          padding: '3px 8px',
                          borderRadius: '6px',
                          fontSize: 9,
                          fontWeight: 600,
                          border: '1px solid var(--border-color)',
                          cursor: 'pointer',
                          background: terminalFilter === 'emergency' ? '#ff3b30' : 'transparent',
                          color: terminalFilter === 'emergency' ? '#fff' : '#ff5a3c'
                        }}
                      >🚨 CRISIS</button>
                      <button 
                        onClick={() => setTerminalFilter('error')} 
                        className={`term-filter-btn ${terminalFilter === 'error' ? 'active' : ''}`}
                        style={{
                          padding: '3px 8px',
                          borderRadius: '6px',
                          fontSize: 9,
                          fontWeight: 600,
                          border: '1px solid var(--border-color)',
                          cursor: 'pointer',
                          background: terminalFilter === 'error' ? '#ff3b30' : 'transparent',
                          color: terminalFilter === 'error' ? '#fff' : '#ff5a3c'
                        }}
                      >ERRORS</button>
                      <button 
                        onClick={() => setTerminalFilter('warning')} 
                        className={`term-filter-btn ${terminalFilter === 'warning' ? 'active' : ''}`}
                        style={{
                          padding: '3px 8px',
                          borderRadius: '6px',
                          fontSize: 9,
                          fontWeight: 600,
                          border: '1px solid var(--border-color)',
                          cursor: 'pointer',
                          background: terminalFilter === 'warning' ? '#ff9500' : 'transparent',
                          color: terminalFilter === 'warning' ? '#fff' : '#ffb03a'
                        }}
                      >WARNINGS</button>
                      <button 
                        onClick={() => setTerminalFilter('success')} 
                        className={`term-filter-btn ${terminalFilter === 'success' ? 'active' : ''}`}
                        style={{
                          padding: '3px 8px',
                          borderRadius: '6px',
                          fontSize: 9,
                          fontWeight: 600,
                          border: '1px solid var(--border-color)',
                          cursor: 'pointer',
                          background: terminalFilter === 'success' ? '#34c759' : 'transparent',
                          color: terminalFilter === 'success' ? '#fff' : '#4ade80'
                        }}
                      >SUCCESS</button>
                      <button 
                        onClick={() => setTerminalFilter('info')} 
                        className={`term-filter-btn ${terminalFilter === 'info' ? 'active' : ''}`}
                        style={{
                          padding: '3px 8px',
                          borderRadius: '6px',
                          fontSize: 9,
                          fontWeight: 600,
                          border: '1px solid var(--border-color)',
                          cursor: 'pointer',
                          background: terminalFilter === 'info' ? '#007aff' : 'transparent',
                          color: terminalFilter === 'info' ? '#fff' : '#60a5fa'
                        }}
                      >INFO & PINGS</button>
                    </div>
                  </div>

                  {/* List of alerts and pings */}
                  <div className="alerts-pane-list" style={{ flex: 1, overflowY: 'auto', padding: '16px' }}>
                    {filteredLogs.length === 0 ? (
                      <div className="empty-state" style={{ padding: '60px 20px', textAlign: 'center' }}>
                        <CheckCircle2 size={36} color="var(--accent-green)" style={{ marginBottom: 12, display: 'inline-block' }} />
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>No Matching Events</div>
                        <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>No emergency dispatch blockages or telemetry pings match the current filter</p>
                      </div>
                    ) : (
                      filteredLogs.map(event => {
                        let rowBorderColor = 'rgba(255, 255, 255, 0.1)'
                        let rowBackground = isDark ? 'rgba(20, 20, 25, 0.7)' : '#ffffff'
                        let typeLabel = 'INFO'
                        let logColor = 'var(--text-primary)'
                        let EventIcon = Activity

                        if (event.event_type === 'emergency') {
                          rowBorderColor = 'rgba(255, 59, 48, 0.45)'
                          rowBackground = isDark ? 'rgba(64, 18, 18, 0.82)' : 'rgba(255, 245, 243, 0.98)'
                          typeLabel = '🚨 CRISIS'
                          logColor = '#ff5a3c'
                          EventIcon = AlertTriangle
                        } else if (event.event_type === 'error') {
                          rowBorderColor = 'rgba(255, 59, 48, 0.35)'
                          rowBackground = isDark ? 'rgba(64, 18, 18, 0.76)' : 'rgba(255, 245, 243, 0.98)'
                          typeLabel = '🛑 ERROR'
                          logColor = '#ff5c5c'
                          EventIcon = AlertTriangle
                        } else if (event.event_type === 'warning') {
                          rowBorderColor = 'rgba(255, 149, 0, 0.35)'
                          rowBackground = isDark ? 'rgba(64, 42, 10, 0.76)' : 'rgba(255, 250, 235, 0.98)'
                          typeLabel = '⚠️ WARNING'
                          logColor = '#ffb03a'
                          EventIcon = AlertTriangle
                        } else if (event.event_type === 'success') {
                          rowBorderColor = 'rgba(52, 199, 89, 0.35)'
                          rowBackground = isDark ? 'rgba(12, 55, 34, 0.76)' : 'rgba(240, 253, 244, 0.98)'
                          typeLabel = '🟢 SUCCESS'
                          logColor = '#4ade80'
                          EventIcon = CheckCircle2
                        } else if (event.event_type === 'info') {
                          rowBorderColor = 'rgba(0, 122, 255, 0.35)'
                          rowBackground = isDark ? 'rgba(12, 35, 68, 0.76)' : 'rgba(239, 246, 255, 0.98)'
                          typeLabel = 'ℹ️ PING / INFO'
                          logColor = '#60a5fa'
                          EventIcon = Radio
                        }

                        // Try to find the vehicle in the vehicles state to fetch details if clicked
                        const associatedVehicle = vehicles.find(v => v.vehicle_id === event.vehicle_id)

                        return (
                          <div 
                            key={event.id} 
                            style={{
                              background: rowBackground,
                              backdropFilter: 'blur(10px)',
                              border: `1px solid ${rowBorderColor}`,
                              borderRadius: '12px',
                              padding: '12px',
                              marginBottom: '12px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '8px',
                              boxShadow: event.event_type === 'emergency' ? '0 0 15px rgba(255, 59, 48, 0.15)' : 'none'
                            }}
                          >
                            {/* Header row */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: 10, fontWeight: 700, color: logColor, display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <EventIcon size={12} />
                                {typeLabel}
                              </span>
                              <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                                {event.time?.toLocaleTimeString() || '--'}
                              </span>
                            </div>

                            {/* Body row */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                              {event.vehicle_id && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>VEHICLE:</span>
                                  <span 
                                    onClick={() => associatedVehicle && handleVehicleClick(associatedVehicle)}
                                    style={{
                                      fontSize: 11,
                                      fontWeight: 700,
                                      color: 'var(--accent-blue)',
                                      cursor: 'pointer',
                                      textDecoration: 'underline'
                                    }}
                                  >
                                    {event.vehicle_id}
                                  </span>
                                  {associatedVehicle && (
                                    <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                                      ({getProfileDriverName(associatedVehicle)})
                                    </span>
                                  )}
                                </div>
                              )}
                              
                              <p style={{ margin: 0, fontSize: 12, color: 'var(--text-primary)', lineHeight: 1.4 }}>
                                {event.parsedData && event.parsedData.type ? (
                                  <span>
                                    Assistance type: <strong style={{ color: 'var(--accent-red)' }}>{event.parsedData.type.toUpperCase()}</strong>
                                    {event.parsedData.quick_messages?.length > 0 && ` | notes: ${event.parsedData.quick_messages.join(', ')}`}
                                    {event.parsedData.custom_note && ` | desc: "${event.parsedData.custom_note}"`}
                                  </span>
                                ) : (
                                  event.displayMessage || event.message
                                )}
                              </p>
                            </div>

                            {/* Actions row */}
                            <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', marginTop: '4px' }}>
                              {associatedVehicle && (
                                <button 
                                  className="btn btn-secondary btn-sm" 
                                  onClick={() => handleVehicleLocate(associatedVehicle)}
                                  style={{ padding: '3px 8px', fontSize: 10, height: 'auto', display: 'flex', alignItems: 'center', gap: '4px' }}
                                >
                                  <Navigation size={10} />
                                  <span>TRACK</span>
                                </button>
                              )}
                              <button 
                                className="btn btn-primary btn-sm" 
                                onClick={async () => {
                                  try { await deleteEvent(event.id) } catch {}
                                  setActivityFeed(prev => prev.filter(e => e.id !== event.id))
                                }}
                                style={{ padding: '3px 8px', fontSize: 10, height: 'auto', display: 'flex', alignItems: 'center', gap: '4px' }}
                              >
                                <CheckCircle2 size={10} />
                                <span>ACKNOWLEDGE</span>
                              </button>
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* TOGGLE LEFT PANEL */}
        <div className="panel-collapse-trigger left" onClick={() => setLeftPanelOpen(v => !v)}>
          {leftPanelOpen ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
        </div>

        {/* CENTER VIEWPORT (MAP) */}
        <div className="console-panel panel-center">
          
          {/* MAP WRAPPER WITH SEARCH */}
          <div className="admin-map-wrap">
            <button className="hamburger-btn" onClick={() => setIsMobileSidebarOpen(true)} style={{ position: 'absolute', top: 14, left: 14, zIndex: 1000 }}>
              <Menu size={20} />
            </button>

            {/* FLOATING VEHICLE SEARCH ON MAP (ONLY IN CLEAN MAP VIEW MODE) */}
            {activeViewMode === 'map' && (
              <div className="map-vehicle-search" ref={mapSearchRef}>
                <div className="mvs-bar" onClick={() => setIsMapSearchOpen(v => !v)}>
                  <Search size={15} style={{ color: 'var(--accent-blue)', flexShrink: 0 }} />
                  <input
                    className="mvs-input"
                    type="text"
                    placeholder="Search vehicle by ID, type or driver..."
                    value={mapSearchQuery}
                    onChange={e => { setMapSearchQuery(e.target.value); setIsMapSearchOpen(true) }}
                    onClick={e => { e.stopPropagation(); setIsMapSearchOpen(true) }}
                  />
                  {mapSearchQuery && (
                    <button className="mvs-clear" onClick={e => { e.stopPropagation(); setMapSearchQuery(''); setIsMapSearchOpen(false) }}>
                      <X size={13} />
                    </button>
                  )}
                  <span className="mvs-count">{vehicles.length} vehicles</span>
                </div>

                {isMapSearchOpen && (() => {
                  const q = mapSearchQuery.toLowerCase().trim()
                  const filtered = vehicles.filter(v =>
                    !q ||
                    v.vehicle_id.toLowerCase().includes(q) ||
                    (v.driver_name && v.driver_name.toLowerCase().includes(q)) ||
                    getProfileDriverName(v).toLowerCase().includes(q) ||
                    (v.vehicle_type && v.vehicle_type.toLowerCase().includes(q))
                  )
                  return (
                    <div className="mvs-dropdown">
                      {/* Filter pills */}
                      <div className="mvs-pills">
                        <button className={`mvs-pill ${liveOnly ? 'active' : ''}`} onClick={() => setLiveOnly(true)}>🟢 Active</button>
                        <button className={`mvs-pill ${!liveOnly ? 'active' : ''}`} onClick={() => setLiveOnly(false)}>All</button>
                        <button className={`mvs-pill ${typeFilter === 'ambulance' ? 'active' : ''}`} onClick={() => setTypeFilter(t => t === 'ambulance' ? 'all' : 'ambulance')}>🚑 Ambulance</button>
                        <button className={`mvs-pill ${typeFilter === 'fire_truck' ? 'active' : ''}`} onClick={() => setTypeFilter(t => t === 'fire_truck' ? 'all' : 'fire_truck')}>🚒 Fire</button>
                        <button className={`mvs-pill ${typeFilter === 'police' ? 'active' : ''}`} onClick={() => setTypeFilter(t => t === 'police' ? 'all' : 'police')}>🚔 Police</button>
                      </div>
                      <div className="mvs-list">
                        {filtered.length === 0 ? (
                          <div className="mvs-empty"><Car size={22} style={{ opacity: 0.3 }} /><span>No vehicles found</span></div>
                        ) : filtered.map(vehicle => {
                          const getStatusColor = (s) => s === 'on_route' || s === 'active' ? 'var(--accent-green)' : s === 'delayed' ? 'var(--accent-orange)' : 'var(--accent-red)'
                          return (
                            <div
                              key={vehicle.vehicle_id}
                              className={`mvs-row ${selectedVehicle?.vehicle_id === vehicle.vehicle_id ? 'selected' : ''}`}
                              onClick={() => { handleVehicleLocate(vehicle); setIsMapSearchOpen(false); setMapSearchQuery('') }}
                            >
                              <div className="mvs-type-badge" style={{ background: vehicle.vehicle_type === 'ambulance' ? 'rgba(255,59,48,0.15)' : vehicle.vehicle_type === 'fire_truck' ? 'rgba(255,124,42,0.15)' : 'rgba(41,121,255,0.15)', color: vehicle.vehicle_type === 'ambulance' ? '#ff5a3c' : vehicle.vehicle_type === 'fire_truck' ? '#ff7c2a' : '#2979ff' }}>
                                {vehicle.vehicle_type === 'ambulance' ? 'AMB' : vehicle.vehicle_type === 'fire_truck' ? 'FIRE' : 'POL'}
                              </div>
                              <div className="mvs-row-body">
                                <div className="mvs-row-id">
                                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: getStatusColor(vehicle.status), display: 'inline-block', flexShrink: 0 }} />
                                  {vehicle.vehicle_id}
                                </div>
                                <div className="mvs-row-driver">{getProfileDriverName(vehicle)}</div>
                              </div>
                              <div className="mvs-row-right">
                                <span className={`badge ${statusColors[vehicle.status] || 'badge-gray'}`} style={{ fontSize: 10 }}>
                                  {vehicle.status.replace('_', ' ')}
                                </span>
                                {vehicle.eta_minutes != null && vehicle.status === 'on_route' && (
                                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>ETA {vehicle.eta_minutes}m</div>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })()}
              </div>
            )}

            <MapContainer center={JAMMU_CENTER} zoom={12} style={{ height: '100%', width: '100%' }}>
              <MapRecenter center={mapCenter} />
              <TileLayer 
                key={isDark ? 'dark' : 'light'} 
                url={isDark ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png' : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'} 
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' 
              />

               {/* Active Clearance Route Segments */}
              {selectedVehicleClearance?.route_polyline && (() => {
                 const selectedRoutePoly = selectedVehicleClearance.route_polyline
                 const remainingJuncs = selectedVehicleClearance.remaining_junctions || []
                 const clearanceJuncs = selectedVehicleClearance.clearance_junctions || []
                 
                 const selectedRouteSegments = []
                 if (selectedRoutePoly.length > 1) {
                   for (let i = 0; i < selectedRoutePoly.length - 1; i++) {
                     const p1 = selectedRoutePoly[i]
                     const p2 = selectedRoutePoly[i + 1]
                     const midLat = (p1[0] + p2[0]) / 2
                     const midLon = (p1[1] + p2[1]) / 2

                     let isNearJunction = false
                     let isClearing = false
                     for (const j of remainingJuncs) {
                       if (getDist(midLat, midLon, j.lat, j.lon) < 0.006) {
                         isNearJunction = true
                         if (clearanceJuncs.find((c) => c.junction_id === j.junction_id)) {
                           isClearing = true
                         }
                       }
                     }

                     let color = 'var(--accent-green)'
                     if (isNearJunction) {
                       color = isClearing ? 'var(--accent-orange)' : 'var(--accent-red)'
                     }

                     const lastSeg = selectedRouteSegments[selectedRouteSegments.length - 1]
                     if (lastSeg && lastSeg.color === color) {
                       lastSeg.positions.push(p2)
                     } else {
                       selectedRouteSegments.push({ color, positions: [p1, p2] })
                     }
                   }
                 }

                 return (
                   <>
                     {selectedRouteSegments.map((seg, idx) => (
                       <Polyline key={idx} positions={seg.positions} color={seg.color} weight={6} opacity={0.9} />
                     ))}
                     
                     {selectedVehicleClearance.next_junction && (
                       <Circle
                         center={[selectedVehicleClearance.next_junction.lat, selectedVehicleClearance.next_junction.lon]}
                         radius={200}
                         color="var(--accent-orange)"
                         fillColor="var(--accent-orange)"
                         fillOpacity={0.15}
                         weight={3}
                       />
                     )}
                   </>
                 )
              })()}

              {mapMarkers.map((vehicle) => {
                 const trail = trails[vehicle.vehicle_id] || []
                 const isActive = vehicle.status === 'on_route'
                 const isWarning = vehicle.status === 'delayed' || vehicle.status === 'offline'
                 const isPinged = activePings[vehicle.vehicle_id]
                 const pulseColor = isPinged ? '#0ea5e9' : (isActive ? '#00e676' : isWarning ? '#ff5a3c' : null)
                 const markerBg = vehicle.vehicle_type === 'ambulance' ? '#ff3b3b' : vehicle.vehicle_type === 'fire_truck' ? '#ff7c2a' : '#2979ff'
                 
                 return (
                  <React.Fragment key={vehicle.vehicle_id}>
                    {trail.length > 1 && (
                       <Polyline 
                         positions={trail} 
                         color={markerBg} 
                         weight={4} 
                         opacity={0.5} 
                         dashArray="5, 8"
                       />
                    )}
                    <Marker 
                      position={[vehicle.lat, vehicle.lon]} 
                      icon={makeMarker(vehicle.vehicle_type === 'ambulance' ? 'A' : vehicle.vehicle_type === 'fire_truck' ? 'F' : 'P', markerBg, pulseColor)}
                      eventHandlers={{
                        click: () => handleVehicleClick(vehicle)
                      }}
                    >
                      <Tooltip
                        permanent={selectedVehicle?.vehicle_id === vehicle.vehicle_id}
                        direction="top"
                        offset={[0, -20]}
                        opacity={0.9}
                      >
                         {selectedVehicle?.vehicle_id === vehicle.vehicle_id ? `Live: ${vehicle.vehicle_id}` : `${vehicle.vehicle_id} - ${vehicle.status.replace('_', ' ')}`}
                      </Tooltip>
                    </Marker>
                  </React.Fragment>
                )
              })}

              {selectedMapVehicle && selectedMapVehicle.lat != null && selectedMapVehicle.lon != null && !selectedVehicleVisibleOnMap && (
                <Marker
                  position={[selectedMapVehicle.lat, selectedMapVehicle.lon]}
                  icon={makeMarker(
                    selectedMapVehicle.vehicle_type === 'ambulance' ? 'A' : selectedMapVehicle.vehicle_type === 'fire_truck' ? 'F' : 'P',
                    selectedMapVehicle.vehicle_type === 'ambulance' ? '#ff3b3b' : selectedMapVehicle.vehicle_type === 'fire_truck' ? '#ff7c2a' : '#2979ff',
                    '#00e676'
                  )}
                >
                  <Tooltip permanent direction="top" offset={[0, -20]} opacity={0.95}>
                    <strong>Live: {selectedMapVehicle.vehicle_id}</strong>
                  </Tooltip>
                </Marker>
              )}

              {selectedMapVehicle?.originLat != null && selectedMapVehicle?.originLon != null && (
                <Marker position={[selectedMapVehicle.originLat, selectedMapVehicle.originLon]} icon={ORIGIN_ICON}>
                  <Tooltip permanent direction="top" offset={[0, -20]} opacity={0.9}>
                    <strong>Start: {selectedMapVehicle.originName || 'Origin'}</strong>
                  </Tooltip>
                </Marker>
              )}

              {selectedMapVehicle?.destLat != null && selectedMapVehicle?.destLon != null && (
                <Marker position={[selectedMapVehicle.destLat, selectedMapVehicle.destLon]} icon={DESTINATION_ICON}>
                  <Tooltip permanent direction="top" offset={[0, -20]} opacity={0.9}>
                    <strong>Dest: {selectedMapVehicle.destName || 'Destination'}</strong>
                  </Tooltip>
                </Marker>
              )}
            </MapContainer>

            {/* FLOATING ACTIVE TELEMETRY PANEL */}
            {selectedVehicle && !isModalOpen && (() => {
              const live = liveVehiclesRef.current[selectedVehicle.vehicle_id] || {}
              const speed = live.speed ?? selectedVehicle.speed ?? 0
              const progress = selectedVehicle.progress_percent ?? 0
              const eta = selectedVehicle.eta_minutes ?? '--'
              const colorMap = {
                ambulance: 'var(--accent-red)',
                fire_truck: 'var(--accent-orange)',
                police: 'var(--accent-blue)'
              }
              const color = colorMap[selectedVehicle.vehicle_type] || 'var(--accent-blue)'
              
              return (
                <div className="floating-telemetry-hud glass">
                  <div className="fth-header">
                    <span className="fth-title">📡 ACTIVE TELEMETRY</span>
                    <button className="fth-close" onClick={() => setSelectedVehicle(null)}>
                      <X size={12} />
                    </button>
                  </div>
                  <div className="fth-body">
                    <div className="fth-v-info">
                      <div className="fth-v-type" style={{ color }}>
                        {selectedVehicle.vehicle_type === 'ambulance' ? '🚑 AMB' :
                         selectedVehicle.vehicle_type === 'fire_truck' ? '🚒 FIRE' : '🚔 POL'}
                      </div>
                      <div className="fth-v-id">{selectedVehicle.vehicle_id}</div>
                      <div className="fth-driver">{getProfileDriverName(selectedVehicle)}</div>
                    </div>
                    <div className="fth-dest">→ {getProfileDestination(selectedVehicle)}</div>
                    
                    <div className="fth-metrics">
                      <div className="fth-metric">
                        <div className="ftm-val">{speed.toFixed(0)} <span className="ftm-u">km/h</span></div>
                        <div className="ftm-lbl">SPEED</div>
                      </div>
                      <div className="fth-metric">
                        <div className="ftm-val">{eta} <span className="ftm-u">min</span></div>
                        <div className="ftm-lbl">ETA</div>
                      </div>
                      <div className="fth-metric">
                        <div className="ftm-val">{progress}%</div>
                        <div className="ftm-lbl">PROGRESS</div>
                      </div>
                    </div>
                    
                    <div className="fth-actions">
                      <button className="fth-btn fth-btn--primary" onClick={() => setIsModalOpen(true)}>
                        <Navigation size={11} />
                        <span>Tactical HUD</span>
                      </button>
                      <button className="fth-btn fth-btn--ghost" onClick={() => {
                        const lat = live.lat ?? selectedVehicle.current_lat
                        const lon = live.lon ?? selectedVehicle.current_lon
                        if (lat != null && lon != null) {
                          setMapCenter([lat, lon])
                        }
                      }}>
                        <MapPin size={11} />
                        <span>Recenter</span>
                      </button>
                    </div>
                  </div>
                </div>
              )
            })()}

          </div>

        </div>



      </div>

      {/* MODAL - VEHICLE DETAIL */}
      {selectedVehicle && isModalOpen && (
         <div className="modal-backdrop anim-fade" onClick={() => setIsModalOpen(false)}>
            <div className="modal-panel modal-panel--large anim-slide-up" onClick={e => e.stopPropagation()}>
               {!selectedVehicle.vehicle_id ? (
                 <div className="modal-body" style={{ padding: '40px', textAlign: 'center' }}>
                    <Activity size={48} className="anim-pulse" color="var(--accent-blue)" />
                    <p style={{ marginTop: '20px', fontWeight: 600 }}>Initializing Vehicle Data...</p>
                 </div>
               ) : (
                 <>
               <div className="modal-hdr" style={{ padding: '28px 32px', borderBottom: '1px solid var(--border)', background: 'var(--bg-card)' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
                      <div style={{ position: 'relative' }}>
                        <img src={`https://ui-avatars.com/api/?name=${encodeURIComponent(getProfileDriverName(selectedVehicle))}&background=random&color=fff&size=128&font-size=0.33`} 
                             alt="Driver" 
                             style={{ width: 84, height: 84, borderRadius: '50%', objectFit: 'cover', border: '3px solid var(--bg-surface)', boxShadow: 'var(--shadow-md)' }} 
                        />
                        <div style={{ position: 'absolute', bottom: -4, right: -4, background: 'var(--bg-card)', borderRadius: '50%', padding: 4, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <div className={`v-type-icon ${selectedVehicle.vehicle_type}`} style={{ width: 28, height: 28 }}>
                             {selectedVehicle.vehicle_type === 'ambulance' ? <Ambulance size={16} /> :
                              selectedVehicle.vehicle_type === 'fire_truck' ? <Activity size={16} /> : <Shield size={16} />}
                          </div>
                        </div>
                      </div>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <h2 style={{ margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: '-0.5px' }}>{getProfileDriverName(selectedVehicle)}</h2>
                          <span className={`badge ${statusColors[selectedVehicle.status] || 'badge-gray'}`} style={{ fontSize: 12, padding: '4px 12px' }}>
                            {selectedVehicle.status.replace('_', ' ').toUpperCase()}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, color: 'var(--text-secondary)', marginTop: 8, fontWeight: 500 }}>
                          <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{selectedVehicle.vehicle_id}</span>
                          <span>•</span>
                          <span>{selectedVehicle.vehicle_type.replace('_', ' ').toUpperCase()}</span>
                          <span>•</span>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Phone size={14}/> {getProfilePhone(selectedVehicle)}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12 }}>
                          {selectedVehicle.is_demo ? (
                            <span className="badge badge-cyan" style={{ fontSize: 11 }}>DEMO SIMULATION</span>
                          ) : (
                            <span className="badge badge-green" style={{ fontSize: 11 }}>LIVE SESSION</span>
                          )}
                          <span className={selectedVehicle.is_online ? "badge badge-blue" : "badge badge-gray"} style={{ fontSize: 11 }}>
                            {selectedVehicle.is_online ? 'CONNECTED VIA WEBSOCKET' : 'OFFLINE OR DISCONNECTED'}
                          </span>
                          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            Last Heartbeat: {selectedVehicle.last_seen_at ? new Date(selectedVehicle.last_seen_at + 'Z').toLocaleTimeString() : 'Unknown'}
                          </span>
                        </div>
                      </div>
                    </div>
                    <button className="btn-ghost modal-close-btn" onClick={() => setIsModalOpen(false)}>
                      <X size={22} />
                    </button>
                  </div>
               </div>

               <div className="modal-body modal-body--grid">
                  <div className="modal-main-col">
                    <div className="info-section">
                      <h3 className="section-header-sm">Live Telemetry</h3>
                      <div className="telemetry-grid">
                        <div className="telemetry-card">
                          <div className="tel-label"><Gauge size={14} /> Current Speed</div>
                          <div className="tel-value">
                            <span className="big-num">{(liveVehiclesRef.current[selectedVehicle.vehicle_id]?.speed || selectedVehicle.speed || 0).toFixed(1)}</span>
                            <span className="unit">km/h</span>
                          </div>
                        </div>
                        <div className="telemetry-card">
                          <div className="tel-label"><Activity size={14} /> Progress</div>
                          <div className="tel-value">
                            <span className="big-num">{selectedVehicle.progress_percent || 0}</span>
                            <span className="unit">%</span>
                          </div>
                          <div className="mini-progress-bg">
                            <div className="mini-progress-fill" style={{ width: `${selectedVehicle.progress_percent || 0}%` }}></div>
                          </div>
                        </div>
                        <div className="telemetry-card">
                          <div className="tel-label"><Clock size={14} /> ETA</div>
                          <div className="tel-value">
                            <span className="big-num" style={{ color: selectedVehicle.eta_minutes > 15 ? 'var(--accent-orange)' : 'var(--accent-green)' }}>
                              {selectedVehicle.eta_minutes || '--'}
                            </span>
                            <span className="unit">mins</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="info-section">
                      <h3 className="section-header-sm">Mission Details</h3>
                      <div className="mission-card">
                        <div className="mission-timeline">
                          <div className="mt-item">
                            <div className="mt-icon mt-start"><MapPin size={14} /></div>
                            <div className="mt-content">
                              <div className="mt-label">Departure</div>
                              <div className="mt-value">{selectedVehicle.origin_name || 'Initial GPS Lock'}</div>
                            </div>
                          </div>
                          <div className="mt-connector"></div>
                          <div className="mt-item">
                            <div className="mt-icon mt-current"><Car size={14} /></div>
                            <div className="mt-content">
                              <div className="mt-label">Current Position</div>
                              <div className="mt-value">
                                {(() => {
                                  const vLat = liveVehiclesRef.current[selectedVehicle.vehicle_id]?.lat || selectedVehicle.lat || selectedVehicle.current_lat
                                  const vLon = liveVehiclesRef.current[selectedVehicle.vehicle_id]?.lon || selectedVehicle.lon || selectedVehicle.current_lon
                                  return vLat && vLon ? `${vLat.toFixed(4)}, ${vLon.toFixed(4)}` : 'Jammu City Area'
                                })()}
                              </div>
                            </div>
                          </div>
                          <div className="mt-connector mt-connector--faded"></div>
                          <div className="mt-item">
                            <div className="mt-icon mt-end"><Navigation size={14} /></div>
                            <div className="mt-content">
                              <div className="mt-label">Destination</div>
                              <div className="mt-value">{getProfileDestination(selectedVehicle)}</div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="info-section" style={{ marginTop: 24 }}>
                      <h3 className="section-header-sm">Live Location Preview</h3>
                      <div className="mini-map-container" style={{ height: 180, borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--border)', position: 'relative', zIndex: 1 }}>
                        {(() => {
                          const vLat = liveVehiclesRef.current[selectedVehicle.vehicle_id]?.lat || selectedVehicle.lat || selectedVehicle.current_lat
                          const vLon = liveVehiclesRef.current[selectedVehicle.vehicle_id]?.lon || selectedVehicle.lon || selectedVehicle.current_lon
                          if (!vLat || !vLon) return null
                          return (
                          <MapContainer 
                            center={[vLat, vLon]} 
                            zoom={14} 
                            style={{ height: '100%', width: '100%' }}
                            zoomControl={false}
                            dragging={false}
                            scrollWheelZoom={false}
                          >
                            <TileLayer 
                              key={isDark ? 'dark' : 'light'} 
                              url={isDark ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png' : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'} 
                            />
                            <Marker 
                              position={[vLat, vLon]} 
                              icon={makeMarker('•', '#0ea5e9', '#0ea5e9')} 
                            />
                            {selectedVehicle.dest_lat && selectedVehicle.dest_lon && (
                              <Marker position={[selectedVehicle.dest_lat, selectedVehicle.dest_lon]} icon={DESTINATION_ICON} />
                            )}
                          </MapContainer>
                          )
                        })()}
                      </div>
                    </div>
                  </div>

                  <div className="modal-side-col">
                    <div className="info-section">
                      <h3 className="section-header-sm">Route Analytics</h3>
                      <div className="analytics-card">
                         <div className="ana-row">
                            <span>Estimated Distance</span>
                            <strong>{selectedVehicle.dest_lat ? '~4.2 km' : 'N/A'}</strong>
                         </div>
                         <div className="ana-row">
                            <span>Time Elapsed</span>
                            <strong>{selectedVehicle.progress_percent > 0 ? Math.floor((selectedVehicle.progress_percent/100) * 15) : 0} mins</strong>
                         </div>
                      </div>
                    </div>

                    <div className="info-section">
                      <h3 className="section-header-sm" style={{ marginBottom: 12 }}>Command Actions</h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <button className="btn btn-secondary w-full" onClick={async () => {
                            try {
                              await pingVehicle(selectedVehicle.vehicle_id)
                              addToast({ level: 'info', title: 'Ping Sent', message: `Ping command sent to ${selectedVehicle.vehicle_id}.` })
                            } catch (err) {
                              console.error('Failed to ping vehicle', err)
                              addToast({ level: 'error', title: 'Ping Failed', message: err.response?.data?.detail || 'Driver panel is not connected.' })
                            }
                          }}>
                            <Radio size={14} /> Ping Vehicle
                         </button>
                          <button className="btn btn-secondary w-full" onClick={async () => {
                            try {
                              await requestVehicleLocation(selectedVehicle.vehicle_id)
                              addToast({ level: 'info', title: 'Location Request Sent', message: `Location request sent to ${selectedVehicle.vehicle_id}.` })
                            } catch (err) {
                              console.error('Failed to request vehicle location', err)
                              addToast({ level: 'error', title: 'Request Failed', message: err.response?.data?.detail || 'Driver panel is not connected.' })
                            }
                          }}>
                           <MapPin size={14} /> Request Location Update
                         </button>
                         {(selectedVehicle.status === 'delayed' || selectedVehicle.status === 'offline') && (
                           <button className="btn btn-danger w-full" onClick={async () => {
                             try {
                               await acknowledgeAssistance(selectedVehicle.vehicle_id)
                             } catch (err) {
                               console.error('Failed to acknowledge assistance', err)
                             }
                           }} style={{ background: 'var(--accent-red)', color: '#fff', border: 'none' }}>
                             <Shield size={14} /> Acknowledge Alert
                           </button>
                         )}
                       </div>
                    </div>

                    {/* Vehicle Specific Logs */}
                    <div className="info-section">
                      <h3 className="section-header-sm" style={{ marginBottom: 12 }}>Recent Logs</h3>
                      <div className="scroll-list feed-list" style={{ padding: 0, maxHeight: 180, overflowY: 'auto' }}>
                        {(() => {
                          const vehicleLogs = activityFeed.filter(e => e.vehicle_id === selectedVehicle.vehicle_id).slice(0, 5);
                          if (vehicleLogs.length === 0) {
                            return <div className="empty-state" style={{ padding: '16px 0' }}><History size={20} style={{ opacity: 0.3, marginBottom: 8 }} /><div>No recent logs for this vehicle</div></div>;
                          }
                          return vehicleLogs.map(event => (
                            <div key={event.id} className={`feed-item feed-${event.event_type}`} style={{ padding: '8px 10px', marginBottom: 6 }}>
                              <div className="feed-icon">
                                 {event.event_type === 'error' ? <AlertTriangle size={14} /> :
                                  event.event_type === 'warning' ? <Clock size={14} /> :
                                  event.event_type === 'success' ? <CheckCircle2 size={14} /> :
                                  <Activity size={14} />}
                              </div>
                              <div className="feed-content">
                                 <div className="feed-msg" style={{ fontSize: 12 }}>
                                   {event.parsedData ? (
                                      <div>
                                        <div style={{ fontWeight: 600 }}>Assistance: {event.parsedData.type.toUpperCase()}</div>
                                        {event.parsedData.quick_messages?.length > 0 && (
                                           <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
                                             {event.parsedData.quick_messages.map((q, i) => <span key={i} className="badge badge-orange">{q}</span>)}
                                            </div>
                                        )}
                                        {event.parsedData.custom_note && <div style={{ marginTop: 4, fontStyle: 'italic', fontSize: 11 }}>Note: {event.parsedData.custom_note}</div>}
                                      </div>
                                   ) : (
                                     event.displayMessage || event.message
                                   )}
                                 </div>
                                 <div className="feed-time" style={{ fontSize: 10 }}>{event.time?.toLocaleTimeString() || '-'}</div>
                              </div>
                            </div>
                          ));
                        })()}
                      </div>
                    </div>

                  </div>
               </div>
               </>
               )}
            </div>
         </div>
      )}

      <style>{`
        /* ── ALERTS OVERLAY ─────────────────────────────────── */
        .alerts-container {
          position: fixed;
          top: 20px;
          right: 20px;
          z-index: 3000;
          display: flex;
          flex-direction: column;
          gap: 10px;
          pointer-events: none;
          max-width: 420px;
          width: calc(100vw - 40px);
        }
        .alert-item {
          pointer-events: auto;
          position: relative;
          overflow: hidden;
          background: rgba(14, 8, 8, 0.92);
          backdrop-filter: blur(24px) saturate(180%);
          -webkit-backdrop-filter: blur(24px) saturate(180%);
          border: 1px solid rgba(255, 90, 60, 0.35);
          border-radius: 14px;
          padding: 14px 16px;
          display: flex;
          align-items: center;
          gap: 12px;
          box-shadow: 0 0 0 1px rgba(255,90,60,0.1), 0 8px 32px rgba(0,0,0,0.6), 0 0 40px rgba(255,60,40,0.12);
          animation: alertSlideIn 0.35s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .alert-item::before {
          content: '';
          position: absolute;
          top: 0; left: 0; right: 0;
          height: 2px;
          background: linear-gradient(90deg, transparent, var(--accent-red), transparent);
          animation: alertSweep 2.5s ease-in-out infinite;
        }
        .alert--emergency { border-color: rgba(255, 90, 60, 0.4); }
        .theme-light .alert-item {
          background: rgba(255, 245, 243, 0.96);
          border-color: rgba(255, 90, 60, 0.42);
          box-shadow: 0 0 0 1px rgba(255,90,60,0.08), 0 10px 28px rgba(185, 28, 28, 0.18), 0 0 34px rgba(255, 90, 60, 0.12);
        }
        .theme-light .alert-pulse-ring {
          background: radial-gradient(circle, rgba(255,90,60,0.18) 0%, transparent 70%);
        }
        .alert--warning {
          border-color: rgba(255, 124, 42, 0.4);
          box-shadow: 0 0 0 1px rgba(255,124,42,0.1), 0 8px 32px rgba(0,0,0,0.6), 0 0 40px rgba(255,124,42,0.12);
        }
        .alert--warning::before { background: linear-gradient(90deg, transparent, var(--accent-orange), transparent); }

        .alert-pulse-ring {
          position: absolute;
          top: -30px; left: -30px;
          width: 90px; height: 90px;
          border-radius: 50%;
          background: radial-gradient(circle, rgba(255,60,40,0.12) 0%, transparent 70%);
          animation: alertPulse 2s ease-in-out infinite;
          pointer-events: none;
        }

        .alert-icon-badge {
          flex-shrink: 0;
          width: 36px;
          height: 36px;
          border-radius: 10px;
          background: rgba(255, 59, 48, 0.18);
          border: 1px solid rgba(255, 59, 48, 0.35);
          display: flex;
          align-items: center;
          justify-content: center;
          color: #ff5a3c;
          z-index: 1;
          animation: alertIconPulse 1.8s ease-in-out infinite;
        }

        .alert-body { flex: 1; min-width: 0; z-index: 1; }
        .alert-header-row {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 4px;
        }
        .alert-type-label {
          font-size: 11px;
          font-weight: 800;
          color: #ff6b55;
          text-transform: uppercase;
          letter-spacing: 0.8px;
        }
        .alert-vehicle-chip {
          font-size: 10px;
          font-weight: 700;
          padding: 2px 8px;
          border-radius: 99px;
          background: rgba(255, 90, 60, 0.15);
          border: 1px solid rgba(255, 90, 60, 0.3);
          color: #ff8570;
          letter-spacing: 0.5px;
        }
        .alert-msg {
          font-size: 12.5px;
          color: rgba(255,255,255,0.75);
          line-height: 1.4;
          margin: 0;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .theme-light .alert-msg {
          color: #3f1712;
          font-weight: 600;
        }

        .alert-actions {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-shrink: 0;
          z-index: 1;
        }
        .alert-btn {
          border: none;
          border-radius: 8px;
          font-size: 11.5px;
          font-weight: 700;
          padding: 6px 12px;
          cursor: pointer;
          transition: all 0.18s ease;
          white-space: nowrap;
        }
        .alert-btn--primary {
          background: linear-gradient(135deg, #ff5a3c, #ff3b1e);
          color: #fff;
          box-shadow: 0 2px 12px rgba(255, 60, 30, 0.4);
        }
        .alert-btn--primary:hover {
          background: linear-gradient(135deg, #ff6b50, #ff4e30);
          box-shadow: 0 4px 16px rgba(255, 60, 30, 0.6);
          transform: translateY(-1px);
        }
        .alert-btn--ghost {
          background: rgba(255, 90, 60, 0.1);
          color: #ff8a76;
          border: 1px solid rgba(255, 90, 60, 0.22);
        }
        .alert-btn--ghost:hover {
          background: rgba(255, 90, 60, 0.18);
          color: #fff;
          border-color: rgba(255, 90, 60, 0.36);
        }
        .theme-light .alert-btn--ghost {
          background: rgba(255, 90, 60, 0.12);
          color: #d63b24;
          border-color: rgba(255, 90, 60, 0.3);
        }
        .theme-light .alert-btn--ghost:hover {
          background: rgba(255, 90, 60, 0.2);
          color: #a82818;
          border-color: rgba(255, 90, 60, 0.45);
        }
        .alert-dismiss-btn {
          background: none;
          border: none;
          color: rgba(255, 138, 118, 0.75);
          cursor: pointer;
          padding: 4px;
          border-radius: 6px;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: color 0.2s, background 0.2s;
        }
        .alert-dismiss-btn:hover {
          color: #fff;
          background: rgba(255,90,60,0.16);
        }
        .theme-light .alert-dismiss-btn {
          color: rgba(166, 40, 24, 0.62);
        }
        .theme-light .alert-dismiss-btn:hover {
          color: #a82818;
          background: rgba(255,90,60,0.14);
        }

        .btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          border: none;
          border-radius: var(--radius-sm);
          padding: 8px 14px;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          background: var(--accent-blue);
          color: #fff;
          transition: all 0.18s ease;
        }
        .btn:hover { filter: brightness(1.15); }
        .btn-sm { padding: 5px 10px; font-size: 12px; }
        .btn-ghost {
          background: transparent;
          color: var(--text-secondary);
          border: 1px solid var(--border-med);
        }
        .btn-ghost:hover { background: var(--bg-hover); color: var(--text-primary); }
        .btn-close { background: none; border: none; color: var(--text-muted); cursor: pointer; padding: 4px; border-radius: 50%; transition: color 0.2s, background 0.2s; display: flex; align-items: center; }
        .btn-close:hover { background: var(--bg-hover); color: var(--text-primary); }

        @keyframes alertSlideIn {
          from { transform: translateX(60px) scale(0.95); opacity: 0; }
          to { transform: translateX(0) scale(1); opacity: 1; }
        }
        @keyframes alertSweep {
          0%, 100% { opacity: 0; transform: scaleX(0); }
          50% { opacity: 1; transform: scaleX(1); }
        }
        @keyframes alertPulse {
          0%, 100% { opacity: 0.6; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.25); }
        }
        @keyframes alertIconPulse {
          0%, 100% { box-shadow: 0 0 0 0 rgba(255,90,60,0.4); }
          50% { box-shadow: 0 0 0 5px rgba(255,90,60,0); }
        }

        /* ── HUB HEADER DOCK ───────────────────────────────────────── */
        .admin-hud-layout {
          display: flex;
          flex-direction: column;
          height: 100%;
          width: 100%;
          overflow: hidden;
          background: var(--bg-base);
          color: var(--text-primary);
          font-family: 'Inter', system-ui, sans-serif;
        }

        .admin-hud-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          height: 64px;
          padding: 0 24px;
          background: var(--bg-surface);
          border-bottom: 1px solid var(--border-med);
          box-shadow: 0 2px 10px rgba(0,0,0,0.15);
          flex-shrink: 0;
          z-index: 1010;
        }

        .hud-header-left {
          display: flex;
          align-items: center;
          gap: 14px;
        }

        .hud-logo-pulse {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          width: 38px;
          height: 38px;
          background: rgba(255, 90, 60, 0.1);
          border: 1px solid rgba(255, 90, 60, 0.25);
          border-radius: 10px;
        }

        .radar-ping {
          position: absolute;
          width: 100%;
          height: 100%;
          border-radius: 10px;
          border: 1.5px solid var(--accent-red);
          animation: radarWave 2s infinite ease-out;
        }

        @keyframes radarWave {
          0% { transform: scale(1); opacity: 0.8; }
          100% { transform: scale(1.6); opacity: 0; }
        }

        .hud-logo-text h1 {
          font-size: 16px;
          font-weight: 900;
          letter-spacing: 1px;
          text-transform: uppercase;
          margin: 0;
          background: linear-gradient(135deg, #fff, var(--text-secondary));
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }
        .theme-light .hud-logo-text h1 {
          background: linear-gradient(135deg, #111827, #4b5563);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }

        .hud-sub-logo {
          font-size: 9px;
          font-weight: 700;
          letter-spacing: 1.5px;
          text-transform: uppercase;
          color: var(--accent-red);
          margin-top: 1px;
          display: block;
        }

        .hud-header-center {
          flex: 1;
          display: flex;
          justify-content: center;
          max-width: 50%;
        }
        .hud-view-presets {
          display: flex;
          align-items: center;
          gap: 6px;
          background: var(--bg-card);
          border: 1px solid var(--border-med);
          border-radius: 99px;
          padding: 4px;
          box-shadow: inset 0 1px 4px rgba(0, 0, 0, 0.2);
        }

        .preset-btn {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 6px 14px;
          background: transparent;
          border: none;
          color: var(--text-muted);
          border-radius: 99px;
          cursor: pointer;
          font-family: inherit;
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .preset-btn:hover {
          color: var(--text-secondary);
          background: var(--bg-hover);
        }

        .preset-btn.active {
          color: #fff;
          background: var(--accent-blue);
          box-shadow: 0 2px 10px rgba(41, 121, 255, 0.35);
        }

        .preset-btn.active .preset-count {
          background: rgba(255, 255, 255, 0.25);
          color: #fff;
        }

        .preset-count {
          font-size: 9px;
          font-weight: 800;
          padding: 1px 5px;
          border-radius: 99px;
          background: var(--bg-subtle);
          color: var(--text-secondary);
        }

        .preset-count.alert-badge {
          background: var(--accent-red);
          color: #fff;
          animation: badgePulse 1.5s infinite;
        }

        @keyframes badgePulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.1); box-shadow: 0 0 8px var(--accent-red); }
        }

        .hud-header-right {
          display: flex;
          align-items: center;
          gap: 16px;
        }

        .hud-live-clock {
          display: flex;
          align-items: center;
          gap: 8px;
          background: var(--bg-card);
          border: 1px solid var(--border);
          border-radius: var(--radius-sm);
          padding: 6px 12px;
          font-family: monospace;
          font-size: 12.5px;
          font-weight: 700;
        }

        .clock-ist {
          font-size: 9px;
          font-weight: 800;
          color: var(--accent-orange);
          padding: 2px 4px;
          background: rgba(255, 124, 42, 0.12);
          border-radius: 3px;
        }

        .status-pulse-dot {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: var(--accent-green);
          box-shadow: 0 0 10px var(--accent-green);
          animation: statusGlow 1.5s infinite;
        }

        @keyframes statusGlow {
          0%, 100% { transform: scale(1); opacity: 0.8; }
          50% { transform: scale(1.3); opacity: 1; box-shadow: 0 0 14px var(--accent-green); }
        }

        .btn-hud-action {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: var(--bg-card);
          border: 1px solid var(--border-med);
          border-radius: var(--radius-sm);
          padding: 6px 12px;
          color: var(--text-primary);
          font-size: 11.5px;
          font-weight: 700;
          cursor: pointer;
          transition: all var(--trans-fast);
        }

        .btn-hud-action:hover {
          background: var(--bg-hover);
          border-color: var(--accent-blue);
        }

        /* ── CONSOLE WORKSPACE ────────────────────────────────────── */
        .admin-console-body {
          display: flex;
          flex: 1;
          height: calc(100% - 64px);
          width: 100%;
          overflow: hidden;
          position: relative;
        }

        .console-panel {
          height: 100%;
          display: flex;
          flex-direction: column;
          background: var(--bg-surface);
          transition: width 0.35s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.35s ease;
          position: relative;
          z-index: 10;
        }

        .console-panel.panel-left {
          width: 380px;
          border-right: 1px solid var(--border-med);
        }

        .console-panel.panel-right {
          width: 360px;
          border-left: 1px solid var(--border-med);
        }

        .console-panel.panel-center {
          flex: 1;
          position: relative;
          background: #e5e5e5;
          z-index: 5;
        }

        .console-panel.collapsed {
          width: 0px !important;
          opacity: 0;
          pointer-events: none;
        }

        .panel-inner {
          display: flex;
          flex-direction: column;
          width: 380px;
          height: 100%;
          overflow: hidden;
        }

        .panel-right .panel-inner {
          width: 360px;
        }

        /* ── COLLAPSE TRIGGER STRIPES ────────────────────────────── */
        .panel-collapse-trigger {
          position: absolute;
          top: 50%;
          transform: translateY(-50%);
          width: 18px;
          height: 64px;
          background: var(--bg-surface);
          border: 1px solid var(--border-med);
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          color: var(--text-secondary);
          z-index: 100;
          box-shadow: 0 4px 10px rgba(0,0,0,0.15);
          transition: all 0.2s;
        }

        .panel-collapse-trigger:hover {
          background: var(--bg-hover);
          color: var(--accent-blue);
        }

        .panel-collapse-trigger.left {
          left: auto;
          right: -1px;
          border-top-left-radius: 6px;
          border-bottom-left-radius: 6px;
          border-right: none;
        }

        .panel-collapse-trigger.right {
          right: auto;
          left: -1px;
          border-top-right-radius: 6px;
          border-bottom-right-radius: 6px;
          border-left: none;
        }

        /* ── PANEL TAB BAR ────────────────────────────────────────── */
        .panel-tab-bar {
          display: flex;
          background: var(--bg-card);
          border-bottom: 1px solid var(--border-med);
          flex-shrink: 0;
          overflow-x: auto;
          scrollbar-width: none;
        }

        .panel-tab-bar::-webkit-scrollbar {
          display: none;
        }

        .panel-tab-btn {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
          padding: 10px 4px;
          background: transparent;
          border: none;
          color: var(--text-muted);
          cursor: pointer;
          font-family: inherit;
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          transition: all var(--trans-fast);
          border-bottom: 2px solid transparent;
          min-width: 0;
          min-height: 56px;
        }

        .panel-tab-btn span {
          max-width: 100%;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .panel-tab-btn:hover {
          color: var(--text-secondary);
          background: var(--bg-hover);
        }

        .panel-tab-btn.active {
          color: var(--accent-blue);
          border-bottom-color: var(--accent-blue);
          background: rgba(41, 121, 255, 0.04);
        }

        .panel-tab-content {
          flex: 1;
          overflow: hidden;
          display: flex;
          flex-direction: column;
        }

        /* ── DIRECTORY PANE FILTERS ──────────────────────────────── */
        .tab-directory-pane {
          display: flex;
          flex-direction: column;
          height: 100%;
          overflow: hidden;
        }

        .directory-filters {
          padding: 14px;
          background: var(--bg-card);
          border-bottom: 1px solid var(--border);
          display: flex;
          flex-direction: column;
          gap: 10px;
          flex-shrink: 0;
        }

        .search-box-wrap {
          position: relative;
          display: flex;
          align-items: center;
        }

        .search-box-icon {
          position: absolute;
          left: 12px;
          color: var(--text-muted);
        }

        .search-box-wrap input {
          width: 100%;
          padding: 9px 12px 9px 36px;
          border-radius: var(--radius-md);
          border: 1px solid var(--border-med);
          background: var(--bg-surface);
          color: var(--text-primary);
          font-size: 12.5px;
          outline: none;
          font-family: inherit;
          transition: all var(--trans-fast);
        }

        .search-box-wrap input:focus {
          border-color: var(--accent-blue);
          box-shadow: 0 0 0 3px rgba(41, 121, 255, 0.12);
        }

        .search-clear-btn {
          position: absolute;
          right: 12px;
          background: none;
          border: none;
          color: var(--text-muted);
          cursor: pointer;
          display: flex;
          align-items: center;
        }

        .type-filter-buttons {
          display: flex;
          gap: 6px;
        }

        .filter-btn {
          flex: 1;
          padding: 6px 2px;
          border: 1px solid var(--border-med);
          background: var(--bg-surface);
          border-radius: var(--radius-sm);
          font-size: 11px;
          font-weight: 700;
          color: var(--text-secondary);
          cursor: pointer;
          transition: all 0.15s;
        }

        .filter-btn:hover {
          background: var(--bg-hover);
          color: var(--text-primary);
        }

        .filter-btn.active {
          background: var(--accent-blue);
          border-color: var(--accent-blue);
          color: #fff;
        }

        .status-sort-row {
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .hud-select {
          flex: 1;
          padding: 6px 10px;
          border: 1px solid var(--border-med);
          background: var(--bg-surface);
          color: var(--text-secondary);
          font-size: 11px;
          font-weight: 600;
          border-radius: var(--radius-sm);
          outline: none;
          cursor: pointer;
        }

        .live-only-toggle {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 10px;
          font-weight: 700;
          color: var(--text-muted);
          cursor: pointer;
          white-space: nowrap;
          padding: 6px;
          border-radius: var(--radius-sm);
          border: 1px solid var(--border);
          background: var(--bg-surface);
        }

        .live-only-toggle input {
          cursor: pointer;
        }

        .directory-scroll-list {
          flex: 1;
          overflow-y: auto;
          padding: 14px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        /* ── DIRECTORY CARD STYLE ────────────────────────────────── */
        .hud-vehicle-card {
          background: var(--bg-card);
          border: 1px solid var(--border);
          border-left: 4px solid var(--border-med);
          border-radius: var(--radius-md);
          padding: 14px;
          cursor: pointer;
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .hud-vehicle-card:hover {
          transform: translateY(-2px);
          border-color: var(--border-med);
          box-shadow: var(--shadow-md);
        }

        .hud-vehicle-card.active-selection {
          background: var(--bg-hover);
          border-color: var(--accent-blue) !important;
          box-shadow: 0 4px 18px rgba(41,121,255,0.08);
        }

        .card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 10px;
        }

        .v-identity {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .status-dot-pulse {
          width: 8px;
          height: 8px;
          border-radius: 50%;
        }

        .status-dot-pulse.pulse-green {
          background: var(--accent-green);
          box-shadow: 0 0 8px var(--accent-green);
          animation: dotGlowGreen 2s infinite;
        }

        .status-dot-pulse.pulse-red {
          background: var(--accent-red);
          box-shadow: 0 0 8px var(--accent-red);
          animation: dotGlowRed 1.5s infinite;
        }

        .status-dot-pulse.pulse-orange {
          background: var(--accent-orange);
          box-shadow: 0 0 8px var(--accent-orange);
          animation: dotGlowOrange 2s infinite;
        }

        @keyframes dotGlowGreen { 0%,100% { opacity: 0.6; } 50% { opacity: 1; } }
        @keyframes dotGlowRed { 0%,100% { opacity: 0.5; } 50% { opacity: 1; } }
        @keyframes dotGlowOrange { 0%,100% { opacity: 0.6; } 50% { opacity: 1; } }

        .v-id-code {
          font-size: 13.5px;
          font-weight: 800;
          color: var(--text-primary);
          font-family: monospace;
        }

        .badge-type {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 9.5px;
          font-weight: 800;
          text-transform: uppercase;
          padding: 2px 8px;
          border-radius: 4px;
        }

        .badge-type.ambulance {
          background: rgba(255, 90, 60, 0.12);
          color: var(--accent-red);
        }

        .badge-type.fire_truck {
          background: rgba(255, 124, 42, 0.12);
          color: var(--accent-orange);
        }

        .badge-type.police {
          background: rgba(41, 121, 255, 0.12);
          color: var(--accent-blue);
        }

        .card-body {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .driver-row {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .driver-name-label {
          font-size: 12.5px;
          font-weight: 700;
          color: var(--text-secondary);
        }

        .mission-dest-label {
          font-size: 11px;
          color: var(--text-muted);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .card-telemetry-strip {
          display: flex;
          justify-content: space-between;
          background: var(--bg-surface);
          border: 1px solid var(--border);
          border-radius: 6px;
          padding: 6px 10px;
        }

        .tel-pill {
          display: flex;
          flex-direction: column;
          align-items: center;
        }

        .tel-lbl {
          font-size: 8px;
          font-weight: 700;
          color: var(--text-muted);
          letter-spacing: 0.5px;
        }

        .tel-val {
          font-size: 11.5px;
          font-weight: 800;
          color: var(--text-primary);
        }

        .tel-u {
          font-size: 8px;
          color: var(--text-muted);
        }

        .hud-progress-bg {
          height: 3px;
          background: var(--bg-surface);
          border-radius: 2px;
          overflow: hidden;
        }

        .hud-progress-fill {
          height: 100%;
          border-radius: 2px;
          transition: width 0.8s ease;
        }

        .card-footer-actions {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-top: 12px;
          padding-top: 10px;
          border-top: 1px solid var(--border);
          gap: 8px;
        }

        .btn-card-action {
          flex: 1;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 6px 10px;
          background: var(--bg-surface);
          border: 1px solid var(--border-med);
          border-radius: var(--radius-sm);
          font-size: 11px;
          font-weight: 700;
          color: var(--text-secondary);
          cursor: pointer;
          transition: all 0.15s;
        }

        .btn-card-action:hover {
          background: var(--bg-hover);
          color: var(--text-primary);
          border-color: var(--accent-blue);
        }

        .btn-card-action-danger {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 28px;
          height: 28px;
          background: transparent;
          border: 1px solid var(--border);
          border-radius: var(--radius-sm);
          color: var(--text-muted);
          cursor: pointer;
          transition: all 0.15s;
        }

        .btn-card-action-danger:hover {
          background: rgba(255, 59, 48, 0.08);
          color: var(--accent-red);
          border-color: rgba(255, 59, 48, 0.25);
        }

        /* ── ANALYTICS PANES ─────────────────────────────────────── */
        .tab-analytics-pane {
          padding: 14px;
          display: flex;
          flex-direction: column;
          gap: 16px;
          height: 100%;
          overflow-y: auto;
        }

        .analytics-card-hud {
          background: var(--bg-card);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          padding: 14px;
        }

        .analytics-card-hud h3 {
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1px;
          color: var(--text-muted);
          margin-bottom: 12px;
          text-transform: uppercase;
        }

        .metrics-grid-compact {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }

        .compact-metric {
          display: flex;
          flex-direction: column;
          gap: 4px;
          background: var(--bg-surface);
          border: 1px solid var(--border);
          border-radius: var(--radius-sm);
          padding: 8px 10px;
        }

        .m-label {
          font-size: 9px;
          font-weight: 700;
          color: var(--text-muted);
          text-transform: uppercase;
        }

        .m-val-wrap {
          display: flex;
          align-items: baseline;
          justify-content: space-between;
        }

        .m-val {
          font-size: 15px;
          font-weight: 900;
        }

        .m-val.text-green { color: var(--accent-green); }
        .m-val.text-orange { color: var(--accent-orange); }
        .m-val.text-blue { color: var(--accent-blue); }
        .m-val.text-purple { color: var(--accent-cyan); }

        .m-change {
          font-size: 8px;
          font-weight: 800;
          color: var(--text-muted);
        }

        .mini-bar-bg {
          height: 2px;
          background: var(--border);
          border-radius: 1px;
          overflow: hidden;
          margin-top: 4px;
        }

        .mini-bar-fill {
          height: 100%;
        }

        .mini-bar-fill.green { background: var(--accent-green); }
        .mini-bar-fill.orange { background: var(--accent-orange); }

        .junctions-override-list {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .junction-override-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          background: var(--bg-surface);
          border: 1px solid var(--border);
          border-radius: var(--radius-sm);
          padding: 8px 10px;
        }

        .junction-override-row.active {
          border-color: rgba(0, 230, 118, 0.2);
          background: rgba(0, 230, 118, 0.02);
        }

        .junc-info {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .junc-indicator {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: var(--text-muted);
        }

        .junc-indicator.active {
          background: var(--accent-green);
          box-shadow: 0 0 6px var(--accent-green);
          animation: dotGlowGreen 1.5s infinite;
        }

        .junc-name {
          font-size: 11px;
          font-weight: 700;
          color: var(--text-secondary);
        }

        .fleet-ratio-bar {
          display: flex;
          height: 16px;
          border-radius: 4px;
          overflow: hidden;
          margin-bottom: 8px;
          font-size: 8px;
          font-weight: 800;
          color: #000;
          line-height: 16px;
          text-align: center;
        }

        .ratio-segment.amb { background: var(--accent-red); color: #fff; }
        .ratio-segment.fire { background: var(--accent-orange); color: #fff; }
        .ratio-segment.pol { background: var(--accent-blue); color: #fff; }

        .ratio-legend-row {
          display: flex;
          justify-content: space-between;
          font-size: 9px;
          font-weight: 700;
        }

        /* ── CRISIS ALERTS PANE ──────────────────────────────────── */
        .tab-alerts-pane {
          display: flex;
          flex-direction: column;
          height: 100%;
          overflow: hidden;
        }

        .alerts-management-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 14px;
          background: var(--bg-card);
          border-bottom: 1px solid var(--border);
          flex-shrink: 0;
        }

        .alerts-hdr-title {
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1px;
          color: var(--text-muted);
        }

        .alerts-pane-list {
          flex: 1;
          overflow-y: auto;
          padding: 14px;
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .hud-alert-row {
          background: var(--bg-card);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          padding: 14px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .hud-alert-row.alert-offline {
          border-left: 3px solid var(--accent-red);
          background: rgba(255, 59, 48, 0.02);
        }

        .hud-alert-row.alert-delayed {
          border-left: 3px solid var(--accent-orange);
          background: rgba(255, 124, 42, 0.02);
        }

        .alert-row-hdr {
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .alert-badge {
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.5px;
        }

        .hud-alert-row.alert-offline .alert-badge { color: var(--accent-red); }
        .hud-alert-row.alert-delayed .alert-badge { color: var(--accent-orange); }

        .alert-v-id {
          font-family: monospace;
          font-size: 12px;
          font-weight: 700;
          color: var(--text-secondary);
        }

        .alert-row-body {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .alert-desc {
          font-size: 11.5px;
          color: var(--text-secondary);
          line-height: 1.4;
          margin: 0;
        }

        .alert-driver-contact {
          display: flex;
          justify-content: space-between;
          font-size: 10px;
          color: var(--text-muted);
          font-weight: 600;
        }

        .alert-row-footer {
          display: flex;
          gap: 6px;
          margin-top: 4px;
        }

        .alert-row-footer .btn {
          flex: 1;
          justify-content: center;
          padding: 6px 10px;
          font-size: 11px;
          min-height: 30px;
        }

        /* ── RIGHT CONSOLE HUD STATS ─────────────────────────────── */
        .hud-stats-header {
          padding: 14px 14px 8px;
          background: var(--bg-surface);
          flex-shrink: 0;
        }

        .stats-hdr-title {
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 1px;
          color: var(--text-muted);
          text-transform: uppercase;
        }

        .stats-grid-hud {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 8px;
          padding: 0 14px;
          flex-shrink: 0;
        }

        .stat-hud-card {
          background: var(--bg-card);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          padding: 10px 12px;
          display: flex;
          flex-direction: column;
          transition: all 0.2s;
        }

        .stat-hud-card:hover {
          transform: translateY(-1px);
          box-shadow: var(--shadow-sm);
        }

        .stat-hud-card.border-blue { border-top: 2px solid var(--accent-blue); }
        .stat-hud-card.border-green { border-top: 2px solid var(--accent-green); }
        .stat-hud-card.border-red { border-top: 2px solid var(--accent-red); }
        .stat-hud-card.border-purple { border-top: 2px solid var(--accent-cyan); }

        .sch-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 4px;
        }

        .sch-lbl {
          font-size: 8.5px;
          font-weight: 800;
          color: var(--text-muted);
          letter-spacing: 0.5px;
        }

        .sch-ic {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 20px;
          height: 20px;
          border-radius: 5px;
        }

        .badge-blue-sub { background: rgba(41, 121, 255, 0.08); color: var(--accent-blue); }
        .badge-green-sub { background: rgba(0, 230, 118, 0.08); color: var(--accent-green); }
        .badge-red-sub { background: rgba(255, 59, 48, 0.08); color: var(--accent-red); }
        .badge-purple-sub { background: rgba(0, 176, 255, 0.08); color: var(--accent-cyan); }

        .sch-num {
          font-size: 20px;
          font-weight: 900;
          line-height: 1.1;
        }

        .sch-num.text-blue { color: var(--accent-blue); }
        .sch-num.text-green { color: var(--accent-green); }
        .sch-num.text-red { color: var(--accent-red); }
        .sch-num.text-purple { color: var(--accent-cyan); }

        .sch-sub {
          font-size: 9px;
          color: var(--text-muted);
          margin-top: 2px;
        }

        /* ── CYBERPUNK TELEMETRY TERMINAL ─────────────────────────── */
        /* ── CYBERPUNK TELEMETRY TERMINAL ─────────────────────────── */
        .hud-terminal-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 14px;
          background: var(--bg-card);
          border-top: 1px solid var(--border-med);
          border-bottom: 1px solid var(--border);
          flex-shrink: 0;
        }

        .terminal-title {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 10px;
          font-weight: 800;
          color: var(--text-secondary);
          letter-spacing: 0.8px;
        }

        .terminal-live-icon {
          color: var(--accent-red);
          animation: dotGlowRed 1.2s infinite;
        }

        .terminal-actions {
          display: flex;
          align-items: center;
          gap: 10px;
        }

        .log-count-indicator {
          font-size: 8.5px;
          font-weight: 800;
          color: var(--text-muted);
          letter-spacing: 0.5px;
          background: var(--bg-surface);
          border: 1px solid var(--border);
          padding: 2px 6px;
          border-radius: 4px;
        }

        .btn-terminal-clear {
          background: transparent;
          border: 1px solid var(--border);
          color: var(--text-muted);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 4px;
          border-radius: 4px;
          transition: all 0.15s;
        }

        .btn-terminal-clear:hover {
          background: rgba(255, 59, 48, 0.08);
          color: var(--accent-red);
          border-color: rgba(255, 59, 48, 0.25);
        }

        /* Sub-bar for Controls & Search */
        .terminal-controls-bar {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 8px 14px;
          background: rgba(0,0,0,0.15);
          border-bottom: 1px solid var(--border);
          gap: 10px;
          flex-shrink: 0;
        }

        .terminal-search-box {
          display: flex;
          align-items: center;
          gap: 6px;
          background: var(--bg-surface);
          border: 1px solid var(--border);
          border-radius: 6px;
          padding: 3px 8px;
          flex: 1;
          max-width: 220px;
        }

        .term-search-icon {
          color: var(--text-muted);
          flex-shrink: 0;
        }

        .terminal-search-box input {
          background: none;
          border: none;
          outline: none;
          font-size: 10px;
          color: var(--text-primary);
          width: 100%;
          font-family: inherit;
        }

        .terminal-search-box input::placeholder {
          color: var(--text-muted);
        }

        .term-search-clear {
          background: none;
          border: none;
          color: var(--text-muted);
          cursor: pointer;
          display: flex;
          align-items: center;
          padding: 0;
        }

        .term-search-clear:hover {
          color: var(--text-primary);
        }

        .terminal-status-chips {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-shrink: 0;
        }

        .term-diag-chip {
          font-family: 'JetBrains Mono', monospace;
          font-size: 8.5px;
          font-weight: 700;
          color: var(--text-muted);
          background: var(--bg-surface);
          border: 1px solid var(--border);
          padding: 2px 6px;
          border-radius: 4px;
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }

        .term-pulse-dot-green {
          width: 5px;
          height: 5px;
          background-color: var(--accent-green);
          border-radius: 50%;
          display: inline-block;
          box-shadow: 0 0 6px var(--accent-green);
          animation: dotGlowGreen 1.5s infinite ease-in-out;
        }

        @keyframes dotGlowGreen {
          0%, 100% { opacity: 0.3; }
          50% { opacity: 1; }
        }

        /* Filter Pills Row */
        .terminal-filter-row {
          display: flex;
          gap: 4px;
          padding: 6px 14px;
          background: var(--bg-card);
          border-bottom: 1px solid var(--border);
          overflow-x: auto;
          flex-shrink: 0;
        }

        .term-filter-btn {
          font-size: 9px;
          font-weight: 800;
          letter-spacing: 0.5px;
          padding: 3px 8px;
          border-radius: 4px;
          border: 1px solid var(--border);
          background: var(--bg-surface);
          color: var(--text-muted);
          cursor: pointer;
          transition: all 0.15s ease;
        }

        .term-filter-btn:hover {
          color: var(--text-secondary);
          border-color: var(--border-med);
          background: var(--bg-hover);
        }

        .term-filter-btn.active {
          background: var(--bg-hover);
          color: var(--accent-blue);
          border-color: var(--accent-blue);
          box-shadow: 0 0 6px rgba(41, 121, 255, 0.2);
        }

        .term-filter-btn--info.active {
          color: var(--accent-blue);
          border-color: var(--accent-blue);
          box-shadow: 0 0 6px rgba(41, 121, 255, 0.2);
        }

        .term-filter-btn--success.active {
          color: var(--accent-green);
          border-color: var(--accent-green);
          box-shadow: 0 0 6px rgba(0, 230, 118, 0.2);
        }

        .term-filter-btn--warning.active {
          color: var(--accent-orange);
          border-color: var(--accent-orange);
          box-shadow: 0 0 6px rgba(255, 124, 42, 0.2);
        }

        .term-filter-btn--error.active {
          color: var(--accent-red);
          border-color: var(--accent-red);
          box-shadow: 0 0 6px rgba(255, 90, 60, 0.2);
        }

        .hud-terminal-body {
          flex: 1;
          background: #05080f;
          margin: 10px 14px 14px;
          border: 1px solid var(--border-med);
          border-radius: 8px;
          position: relative;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          box-shadow: inset 0 0 20px rgba(0,0,0,0.85);
        }

        .terminal-scanline {
          position: absolute;
          top: 0; left: 0; right: 0;
          height: 1px;
          background: rgba(41, 121, 255, 0.05);
          animation: terminalScan 8s linear infinite;
          pointer-events: none;
          z-index: 3;
        }

        @keyframes terminalScan {
          0% { transform: translateY(0); }
          100% { transform: translateY(320px); }
        }

        .terminal-grid-overlay {
          position: absolute;
          inset: 0;
          background: linear-gradient(rgba(18, 16, 16, 0) 50%, rgba(0, 0, 0, 0.15) 50%), linear-gradient(90deg, rgba(255, 255, 255, 0.01), rgba(255, 255, 255, 0.005), rgba(255, 255, 255, 0.01));
          background-size: 100% 4px, 3px 100%;
          pointer-events: none;
          z-index: 2;
        }

        .terminal-log-scroller {
          flex: 1;
          overflow-y: auto;
          padding: 10px;
          font-family: 'JetBrains Mono', monospace;
          font-size: 10px;
          display: flex;
          flex-direction: column;
          gap: 6px;
          z-index: 1;
        }

        /* Custom Scrollbar for Terminal */
        .terminal-log-scroller::-webkit-scrollbar {
          width: 4px;
        }
        .terminal-log-scroller::-webkit-scrollbar-track {
          background: rgba(0,0,0,0.2);
        }
        .terminal-log-scroller::-webkit-scrollbar-thumb {
          background: rgba(255,255,255,0.08);
          border-radius: 2px;
        }
        .terminal-log-scroller::-webkit-scrollbar-thumb:hover {
          background: rgba(255,255,255,0.15);
        }

        .terminal-empty {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          height: 100%;
          color: #1e355c;
          padding: 20px;
          text-align: center;
          gap: 16px;
        }

        .terminal-empty-matrix {
          font-family: 'JetBrains Mono', monospace;
          font-size: 8.5px;
          color: #27457a;
          display: flex;
          flex-direction: column;
          gap: 3px;
          opacity: 0.7;
        }

        .terminal-loader-container {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          font-size: 9px;
          font-weight: 700;
          letter-spacing: 1px;
          color: #2e5394;
        }

        .terminal-spinner {
          width: 14px;
          height: 14px;
          border: 1.5px solid rgba(46, 83, 148, 0.25);
          border-top-color: #2e5394;
          border-radius: 50%;
          animation: termSpin 1s linear infinite;
        }

        @keyframes termSpin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }

        .terminal-log-row {
          display: flex;
          align-items: center;
          gap: 8px;
          line-height: 1.4;
          padding: 6px 8px;
          border-radius: 6px;
          background: rgba(255,255,255,0.01);
          border: 1px solid transparent;
          border-left: 3px solid transparent;
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        }

        .terminal-log-row:hover {
          background: rgba(255,255,255,0.04);
          border-color: rgba(255,255,255,0.04);
          transform: translateX(2px);
        }

        .log-row-badge {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 16px;
          height: 16px;
          border-radius: 4px;
          flex-shrink: 0;
        }

        .terminal-log-row.log-info {
          border-left-color: var(--accent-blue);
          background: rgba(41, 121, 255, 0.02);
        }
        .terminal-log-row.log-info .log-row-badge {
          background: rgba(41, 121, 255, 0.1);
          color: #2979ff;
          border: 1px solid rgba(41, 121, 255, 0.2);
        }
        .terminal-log-row.log-info:hover {
          box-shadow: 0 0 10px rgba(41, 121, 255, 0.08);
          color: #fff;
        }

        .terminal-log-row.log-success {
          border-left-color: var(--accent-green);
          background: rgba(0, 230, 118, 0.02);
        }
        .terminal-log-row.log-success .log-row-badge {
          background: rgba(0, 230, 118, 0.1);
          color: #00e676;
          border: 1px solid rgba(0, 230, 118, 0.2);
        }
        .terminal-log-row.log-success:hover {
          box-shadow: 0 0 10px rgba(0, 230, 118, 0.08);
          color: #fff;
        }

        .terminal-log-row.log-warning {
          border-left-color: var(--accent-orange);
          background: rgba(255, 124, 42, 0.02);
        }
        .terminal-log-row.log-warning .log-row-badge {
          background: rgba(255, 124, 42, 0.1);
          color: #ff7c2a;
          border: 1px solid rgba(255, 124, 42, 0.2);
        }
        .terminal-log-row.log-warning:hover {
          box-shadow: 0 0 10px rgba(255, 124, 42, 0.08);
          color: #fff;
        }

        .terminal-log-row.log-error {
          border-left-color: var(--accent-red);
          background: rgba(255, 90, 60, 0.02);
        }
        .terminal-log-row.log-error .log-row-badge {
          background: rgba(255, 90, 60, 0.1);
          color: #ff5a3c;
          border: 1px solid rgba(255, 90, 60, 0.2);
        }
        .terminal-log-row.log-error:hover {
          box-shadow: 0 0 10px rgba(255, 90, 60, 0.08);
          color: #fff;
        }

        .log-time {
          color: #4a6c9c;
          flex-shrink: 0;
        }

        .log-v-id {
          color: #a5c2f1;
          font-weight: 700;
          flex-shrink: 0;
          background: rgba(255,255,255,0.05);
          padding: 1px 4px;
          border-radius: 3px;
          border: 1px solid rgba(255,255,255,0.05);
        }

        .log-msg {
          flex: 1;
          word-break: break-all;
          color: rgba(255,255,255,0.7);
        }
        .terminal-log-row:hover .log-msg {
          color: #fff;
        }

        .log-row-actions {
          display: flex;
          align-items: center;
          gap: 4px;
          flex-shrink: 0;
          opacity: 0;
          transition: opacity 0.2s;
        }

        .terminal-log-row:hover .log-row-actions {
          opacity: 1;
        }

        .btn-log-action {
          background: #14223c;
          border: 1px solid #27457a;
          color: #8db5fc;
          font-family: inherit;
          font-size: 8px;
          font-weight: 800;
          padding: 2px 6px;
          border-radius: 3px;
          cursor: pointer;
          transition: all 0.15s;
        }

        .btn-log-action:hover {
          background: #27457a;
          color: #fff;
        }

        .btn-log-close {
          background: transparent;
          border: none;
          color: #4a6c9c;
          cursor: pointer;
          display: flex;
          align-items: center;
        }

        .btn-log-close:hover {
          color: #ff5a3c;
        }

        /* ── Tactical Map ── */
        .admin-map-wrap {
          flex: 1;
          position: relative;
          background: #e5e5e5;
          height: 100%;
          width: 100%;
        }

        .map-vehicle-search {
          position: absolute;
          top: 14px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 1000;
          width: min(480px, calc(100% - 160px));
        }

        .mvs-bar {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 10px 16px;
          background: var(--bg-toast);
          backdrop-filter: blur(24px) saturate(180%);
          -webkit-backdrop-filter: blur(24px) saturate(180%);
          border: 1px solid var(--border-med);
          border-radius: 14px;
          box-shadow: 0 4px 24px rgba(0,0,0,0.35), 0 1px 0 rgba(255,255,255,0.05) inset;
          cursor: text;
          transition: border-color 0.2s, box-shadow 0.2s;
        }

        .mvs-bar:hover, .mvs-bar:focus-within {
          border-color: var(--accent-blue);
          box-shadow: 0 4px 24px rgba(0,0,0,0.4), 0 0 0 3px rgba(41,121,255,0.12);
        }

        .mvs-input {
          flex: 1;
          background: none;
          border: none;
          outline: none;
          font-size: 13.5px;
          font-weight: 500;
          color: var(--text-primary);
          font-family: inherit;
        }

        .mvs-input::placeholder { color: var(--text-muted); }

        .mvs-clear {
          background: none;
          border: none;
          color: var(--text-muted);
          cursor: pointer;
          padding: 2px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          transition: color 0.2s;
        }

        .mvs-clear:hover { color: var(--text-primary); }

        .mvs-count {
          font-size: 11px;
          font-weight: 600;
          color: var(--text-muted);
          white-space: nowrap;
          padding-left: 8px;
          border-left: 1px solid var(--border-med);
        }

        .mvs-dropdown {
          margin-top: 6px;
          background: var(--bg-toast);
          backdrop-filter: blur(24px) saturate(180%);
          -webkit-backdrop-filter: blur(24px) saturate(180%);
          border: 1px solid var(--border-med);
          border-radius: 14px;
          box-shadow: 0 12px 48px rgba(0,0,0,0.5);
          overflow: hidden;
          animation: mvsDrop 0.18s cubic-bezier(0.16, 1, 0.3, 1);
        }

        @keyframes mvsDrop {
          from { opacity: 0; transform: translateY(-8px) scale(0.98); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }

        .mvs-pills {
          display: flex;
          gap: 6px;
          padding: 12px 14px 8px;
          border-bottom: 1px solid var(--border);
          flex-wrap: wrap;
        }

        .mvs-pill {
          padding: 4px 12px;
          border-radius: 99px;
          font-size: 11.5px;
          font-weight: 600;
          border: 1px solid var(--border-med);
          background: var(--bg-card);
          color: var(--text-secondary);
          cursor: pointer;
          transition: all 0.18s;
        }

        .mvs-pill:hover { background: var(--bg-hover); color: var(--text-primary); }
        .mvs-pill.active { background: var(--accent-blue); color: #fff; border-color: var(--accent-blue); }

        .mvs-list {
          max-height: 320px;
          overflow-y: auto;
          padding: 6px 0;
        }

        .mvs-list::-webkit-scrollbar { width: 4px; }
        .mvs-list::-webkit-scrollbar-thumb { background: var(--border-med); border-radius: 2px; }

        .mvs-empty {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          padding: 24px;
          color: var(--text-muted);
          font-size: 13px;
        }

        .mvs-row {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 10px 16px;
          cursor: pointer;
          transition: background 0.15s;
        }

        .mvs-row:hover { background: var(--bg-hover); }
        .mvs-row.selected { background: rgba(41,121,255,0.08); }

        .mvs-type-badge {
          width: 38px;
          height: 28px;
          border-radius: 8px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 9.5px;
          font-weight: 800;
          letter-spacing: 0.5px;
          flex-shrink: 0;
        }

        .mvs-row-body { flex: 1; min-width: 0; }
        .mvs-row-id {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 13px;
          font-weight: 700;
          color: var(--text-primary);
        }

        .mvs-row-driver {
          font-size: 11px;
          color: var(--text-muted);
          margin-top: 1px;
        }

        .mvs-row-right { text-align: right; flex-shrink: 0; }

        .map-legend {
          position: absolute;
          bottom: 24px;
          left: 24px;
          z-index: 999;
          padding: 12px 16px;
          display: flex;
          flex-direction: column;
          gap: 8px;
          border-radius: var(--radius-md);
          box-shadow: 0 4px 12px rgba(0,0,0,0.1);
        }

        .legend-title {
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          color: var(--text-muted);
          margin-bottom: 4px;
        }

        .legend-item {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 13px;
          color: var(--text-secondary);
        }

        .legend-item span {
          width: 20px;
          height: 20px;
          border-radius: 999px;
          background: var(--bg-subtle-icon);
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 700;
          font-size: 11px;
          color: #fff;
        }

        .legend-item:nth-child(2) span { background: #ff3b3b; }
        .legend-item:nth-child(3) span { background: #ff7c2a; }
        .legend-item:nth-child(4) span { background: #2979ff; }

        .pulse-demo {
          width: 12px; height: 12px; border-radius: 50%;
          animation: mapPulse 1.5s infinite;
        }

        .pulse-green { background: #00e676; box-shadow: 0 0 0 rgba(0,230,118,0.4); }
        .pulse-red { background: #ff5a3c; box-shadow: 0 0 0 rgba(255,90,60,0.4); }

        @keyframes mapPulse {
          0% { box-shadow: 0 0 0 0 currentColor; }
          70% { box-shadow: 0 0 0 8px transparent; }
          100% { box-shadow: 0 0 0 0 transparent; }
        }

        /* Feed list inside popups */
        .feed-list {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .feed-item {
          display: flex;
          gap: 10px;
          padding: 12px;
          border-radius: var(--radius-md);
          background: var(--bg-card);
          border-left: 3px solid transparent;
        }

        .feed-error { border-left-color: var(--accent-red); background: rgba(255,59,59,0.05); }
        .feed-warning { border-left-color: var(--accent-orange); background: rgba(255,124,42,0.05); }
        .feed-success { border-left-color: var(--accent-green); }
        .feed-info { border-left-color: var(--accent-blue); }
        
        .feed-icon {
          display: flex;
          align-items: flex-start;
          padding-top: 2px;
        }

        .feed-error .feed-icon { color: var(--accent-red); }
        .feed-warning .feed-icon { color: var(--accent-orange); }
        .feed-success .feed-icon { color: var(--accent-green); }
        .feed-info .feed-icon { color: var(--accent-blue); }

        .feed-content {
          flex: 1;
        }

        .feed-msg {
          font-size: 13px;
          color: var(--text-secondary);
          line-height: 1.4;
          margin-bottom: 4px;
        }

        .feed-time {
          font-size: 11px;
          color: var(--text-muted);
        }

        /* Modals overrides */
        .modal-backdrop {
          position: fixed;
          top: 0; left: 0; right: 0; bottom: 0;
          background: rgba(0,0,0,0.6);
          backdrop-filter: blur(4px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 9999;
        }

        .modal-panel {
          background: var(--bg-surface);
          border: 1px solid var(--border-med);
          border-radius: var(--radius-xl);
          width: 500px;
          max-width: 90vw;
          box-shadow: var(--shadow-lg);
          overflow: hidden;
        }

        .modal-panel--large {
          width: 720px;
        }

        .modal-hdr {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 24px;
          background: var(--bg-card);
          border-bottom: 1px solid var(--border);
        }

        .v-type-icon {
          width: 48px;
          height: 48px;
          border-radius: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: var(--bg-subtle-strong);
        }

        .v-type-icon.ambulance { color: var(--accent-red); background: rgba(255,59,59,0.1); }
        .v-type-icon.fire_truck { color: var(--accent-orange); background: rgba(255,124,42,0.1); }
        .v-type-icon.police { color: var(--accent-blue); background: rgba(41,121,255,0.1); }

        .modal-close-btn {
          padding: 8px;
          border-radius: 50%;
          color: var(--text-muted);
          transition: 0.2s;
        }

        .modal-close-btn:hover { background: var(--bg-hover); color: var(--text-primary); }

        .modal-body--grid {
          padding: 24px;
          display: grid;
          grid-template-columns: 1.5fr 1fr;
          gap: 24px;
          max-height: 80vh;
          overflow-y: auto;
        }

        .section-header-sm {
          font-size: 11px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 1px;
          color: var(--text-muted);
          margin-bottom: 12px;
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .info-section { margin-bottom: 24px; }

        .telemetry-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 12px;
        }

        .telemetry-card {
          background: var(--bg-card);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .tel-label {
          font-size: 10px;
          font-weight: 700;
          color: var(--text-muted);
          text-transform: uppercase;
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .tel-value {
          display: flex;
          align-items: baseline;
          gap: 4px;
          margin: 4px 0;
        }

        .big-num { font-size: 24px; font-weight: 800; color: var(--text-primary); }
        .unit { font-size: 12px; font-weight: 600; color: var(--text-muted); }

        .mini-progress-bg {
          height: 4px;
          background: var(--bg-subtle);
          border-radius: 2px;
          overflow: hidden;
          margin-top: 8px;
        }

        .mini-progress-fill {
          height: 100%;
          background: var(--accent-blue);
          transition: width 1s ease;
        }

        .mission-card {
          background: var(--bg-card);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          padding: 20px;
        }

        .mission-timeline {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .mt-item {
          display: flex;
          gap: 16px;
          align-items: flex-start;
        }

        .mt-icon {
          width: 28px;
          height: 28px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          background: var(--bg-surface);
          border: 1px solid var(--border);
        }

        .mt-start { color: var(--text-primary); border-color: var(--text-primary); }
        .mt-current { color: var(--accent-blue); border-color: var(--accent-blue); background: rgba(41,121,255,0.05); }
        .mt-end { color: var(--accent-green); border-color: var(--accent-green); background: rgba(0,230,118,0.05); }

        .mt-content { flex: 1; }
        .mt-label { font-size: 10px; font-weight: 700; color: var(--text-muted); text-transform: uppercase; }
        .mt-value { font-size: 14px; font-weight: 600; color: var(--text-primary); }

        .mt-connector {
          width: 2px;
          height: 20px;
          background: var(--text-primary);
          margin-left: 13px;
        }

        .mt-connector--faded {
          background: repeating-linear-gradient(to bottom, var(--border-med) 0, var(--border-med) 4px, transparent 4px, transparent 8px);
        }

        .analytics-card {
          background: var(--bg-subtle);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .ana-row {
          display: flex;
          justify-content: space-between;
          font-size: 12px;
        }

        .ana-row span { color: var(--text-muted); }

        /* ── Responsive console HUD styles ── */
        @media (max-width: 1024px) {
          .console-panel.panel-left {
            width: min(340px, 42vw);
          }

          .panel-inner {
            width: min(340px, 42vw);
          }

          .panel-tab-btn {
            flex-direction: row;
            justify-content: center;
            gap: 6px;
            padding: 8px 10px;
            font-size: 10px;
            min-height: 44px;
          }
        }

        @media (max-width: 768px) {
          .admin-hud-header {
            padding: 0 12px;
            height: auto;
            flex-direction: column;
            gap: 10px;
            padding-bottom: 12px;
          }
          .hud-header-center {
            max-width: 100%;
            width: 100%;
          }
          .hud-summary-ticker {
            gap: 12px;
            padding: 6px 12px;
            width: 100%;
            justify-content: space-between;
          }
          .admin-console-body {
            flex-direction: column !important;
            overflow-y: auto !important;
            height: calc(100% - 120px) !important;
          }
          .console-panel.panel-left, .console-panel.panel-right {
            width: 100% !important;
            height: auto !important;
            border: none;
            opacity: 1 !important;
            pointer-events: auto !important;
          }
          .console-panel.collapsed {
            display: flex !important;
            width: 100% !important;
            opacity: 1 !important;
          }
          .admin-hud-layout.view-map .console-panel.panel-left,
          .admin-hud-layout.view-map .console-panel.panel-right {
            display: none !important;
          }
          .admin-hud-layout.view-map .admin-console-body {
            overflow: hidden !important;
          }
          .admin-hud-layout.view-map .console-panel.panel-center {
            height: 100% !important;
          }
          .panel-inner {
            width: 100% !important;
            height: auto !important;
          }
          .panel-tab-bar {
            position: sticky;
            top: 0;
            z-index: 20;
            padding: 4px;
            gap: 4px;
            border-bottom: 1px solid var(--border);
          }
          .panel-tab-btn {
            flex: 1 1 0;
            flex-direction: row;
            justify-content: center;
            gap: 5px;
            min-width: 0;
            min-height: 36px;
            padding: 6px 8px;
            border-radius: 6px;
            border-bottom: 0;
            font-size: 9.5px;
            letter-spacing: 0;
          }
          .panel-tab-btn.active {
            border-bottom-color: transparent;
            background: rgba(41, 121, 255, 0.12);
          }
          .panel-tab-btn svg {
            width: 13px;
            height: 13px;
            flex-shrink: 0;
          }
          .panel-right .panel-inner {
            width: 100% !important;
          }
          .console-panel.panel-center {
            height: 50vh !important;
            width: 100% !important;
            flex: none !important;
          }
          .panel-collapse-trigger {
            display: none !important;
          }
          .stats-grid-hud {
            grid-template-columns: 1fr 1fr;
          }
          .hud-terminal-body {
            height: 250px;
          }
        }

        /* Active telemetry HUD */
        .floating-telemetry-hud {
          position: absolute;
          top: 14px;
          right: 14px;
          z-index: 1000;
          width: 280px;
          border-radius: var(--radius-lg);
          border: 1px solid var(--border-med);
          box-shadow: var(--shadow-lg), 0 10px 30px rgba(0,0,0,0.3);
          overflow: hidden;
          animation: fthSlideIn 0.25s cubic-bezier(0.16, 1, 0.3, 1);
        }

        @keyframes fthSlideIn {
          from { opacity: 0; transform: translateY(-10px) scale(0.95); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }

        .fth-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 14px;
          background: rgba(255, 255, 255, 0.03);
          border-bottom: 1px solid var(--border);
        }

        .fth-title {
          font-size: 10px;
          font-weight: 800;
          letter-spacing: 0.5px;
          color: var(--text-muted);
        }

        .fth-close {
          background: none;
          border: none;
          color: var(--text-muted);
          cursor: pointer;
          padding: 2px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          transition: background 0.15s, color 0.15s;
        }

        .fth-close:hover {
          background: var(--bg-hover);
          color: var(--text-primary);
        }

        .fth-body {
          padding: 14px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .fth-v-info {
          display: flex;
          align-items: baseline;
          gap: 8px;
          flex-wrap: wrap;
        }

        .fth-v-type {
          font-size: 10px;
          font-weight: 800;
          text-transform: uppercase;
        }

        .fth-v-id {
          font-family: monospace;
          font-size: 13px;
          font-weight: 800;
          color: var(--text-primary);
        }

        .fth-driver {
          font-size: 11px;
          color: var(--text-secondary);
          margin-left: auto;
        }

        .fth-dest {
          font-size: 11.5px;
          font-weight: 600;
          color: var(--text-muted);
        }

        .fth-metrics {
          display: flex;
          justify-content: space-between;
          background: rgba(255, 255, 255, 0.02);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          padding: 8px 12px;
        }

        .fth-metric {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 2px;
        }

        .ftm-val {
          font-size: 14px;
          font-weight: 800;
          color: var(--text-primary);
        }

        .ftm-u {
          font-size: 9px;
          font-weight: 600;
          color: var(--text-muted);
        }

        .ftm-lbl {
          font-size: 8px;
          font-weight: 700;
          color: var(--text-muted);
          letter-spacing: 0.5px;
        }

        .fth-actions {
          display: flex;
          gap: 8px;
        }

        .fth-btn {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 6px 10px;
          border-radius: var(--radius-sm);
          font-family: inherit;
          font-size: 10.5px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.15s;
        }

        .fth-btn--primary {
          background: var(--accent-blue);
          border: 1px solid var(--accent-blue);
          color: #fff;
        }

        .fth-btn--primary:hover {
          background: #1d4ed8;
          border-color: #1d4ed8;
        }

        .fth-btn--ghost {
          background: transparent;
          border: 1px solid var(--border-med);
          color: var(--text-secondary);
        }

        .fth-btn--ghost:hover {
          background: var(--bg-hover);
          color: var(--text-primary);
        }
      `}</style>
    </div>
  )
}
