import React, { useEffect, useRef, useState, useCallback } from 'react'
import { Circle, MapContainer, Marker, Popup, Polyline, TileLayer, useMap, Tooltip } from 'react-leaflet'
import L from 'leaflet'
import {
  AlertTriangle,
  Ambulance,
  Activity,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Clock,
  Gauge,
  MapPin,
  Navigation,
  Play,
  Radio,
  Square,
  Shield,
  Siren,
  X,
  Zap,
  Menu,
  RefreshCw,
  Search,
} from 'lucide-react'
import {
  endTrip,
  getVehicleClearance,
  startTrip,
  updateLocation,
  requestAssistance,
  cancelTrip,
  pingVehicle,
  requestVehicleLocation,
  createEvent,
  getRoute
} from '../services/api'
import { useWebSocket } from '../services/websocket'
import { useAuth } from '../components/AuthProvider'
import { useTheme } from '../components/ThemeProvider'
import { useToasts } from '../components/Toasts'

console.log('Driver.jsx loaded, useToasts:', typeof useToasts);

const QUICK_LOCATIONS = [
  { name: 'GMC Hospital', lat: 32.7262, lon: 74.8550 },
  { name: 'SMGS Hospital', lat: 32.7297, lon: 74.8668 },
  { name: 'ASCOMS Hospital', lat: 32.7011, lon: 74.9317 },
  { name: 'Gandhi Nagar Hospital', lat: 32.7025, lon: 74.8572 },
  { name: 'Fire Station Gandhi Nagar', lat: 32.7126, lon: 74.8624 },
  { name: 'Police Station Gandhi Nagar', lat: 32.7045, lon: 74.8580 },
  { name: 'Panjtirthi Police Station', lat: 32.7380, lon: 74.8720 },
  { name: 'Fire Station City', lat: 32.7335, lon: 74.8660 },
]

const JAMMU_LANDMARKS = [
  {
    name: "Model Institute of Engineering & Technology (MIET)",
    fullName: "MIET Jammu, Kot Bhalwal, Jammu and Kashmir 181122",
    lat: 32.8058,
    lon: 74.8369,
    category: "education",
    description: "Engineering & technology college in Jammu"
  },
  {
    name: "GMC Hospital (Government Medical College)",
    fullName: "Government Medical College Road, Bakshi Nagar, Jammu, J&K 180001",
    lat: 32.7262,
    lon: 74.8550,
    category: "hospital",
    description: "Major referral hospital and medical college"
  },
  {
    name: "SMGS Hospital (Shri Maharaja Gulab Singh Hospital)",
    fullName: "Shalamar Road, Shalamar, Jammu, Jammu and Kashmir 180001",
    lat: 32.7297,
    lon: 74.8668,
    category: "hospital",
    description: "Specialized children and women hospital"
  },
  {
    name: "ASCOMS Hospital (Acharya Shri Chander College)",
    fullName: "ASCOMS Hospital Rd, Sidhra, Jammu, Jammu and Kashmir 180019",
    lat: 32.7011,
    lon: 74.9317,
    category: "hospital",
    description: "Private medical college and hospital"
  },
  {
    name: "Gandhi Nagar Hospital",
    fullName: "Gandhi Nagar, Jammu, Jammu and Kashmir 180004",
    lat: 32.7025,
    lon: 74.8572,
    category: "hospital",
    description: "Government hospital in South Jammu"
  },
  {
    name: "Jewel Chowk Junction",
    fullName: "Jewel Chowk, Old Heritage City, Jammu, J&K 180001",
    lat: 32.7275,
    lon: 74.8525,
    category: "traffic_node",
    description: "Busy city junction and transit hub"
  },
  {
    name: "Bus Stand Junction",
    fullName: "General Bus Stand Jammu, Indira Chowk, Jammu, J&K 180001",
    lat: 32.7266,
    lon: 74.8590,
    category: "traffic_node",
    description: "Interstate bus terminal junction"
  },
  {
    name: "Talab Tillo Crossing",
    fullName: "Talab Tillo Road, Jammu, Jammu and Kashmir 180002",
    lat: 32.7200,
    lon: 74.8250,
    category: "traffic_node",
    description: "Key residential and commercial corridor crossing"
  },
  {
    name: "Ware House Junction",
    fullName: "Ware House Road, Nehru Market, Jammu, J&K 180004",
    lat: 32.7110,
    lon: 74.8720,
    category: "traffic_node",
    description: "Commercial and logistics hub junction"
  },
  {
    name: "Panjtirthi Police Station",
    fullName: "Panjtirthi, Jammu, Jammu and Kashmir 180001",
    lat: 32.7380,
    lon: 74.8720,
    category: "security",
    description: "Police station in northern old city"
  },
  {
    name: "Police Station Gandhi Nagar",
    fullName: "Gandhi Nagar, Jammu, Jammu and Kashmir 180004",
    lat: 32.7045,
    lon: 74.8580,
    category: "security",
    description: "Main police division for south Jammu district"
  },
  {
    name: "Fire Station Gandhi Nagar",
    fullName: "Gandhi Nagar, Jammu, Jammu and Kashmir 180004",
    lat: 32.7126,
    lon: 74.8624,
    category: "emergency",
    description: "Emergency fire services division"
  },
  {
    name: "Fire Station City",
    fullName: "Shalamar Road, Old City, Jammu, J&K 180001",
    lat: 32.7335,
    lon: 74.8660,
    category: "emergency",
    description: "Central city fire station"
  },
  {
    name: "University of Jammu",
    fullName: "Gujjar Nagar, Jammu, Jammu and Kashmir 180006",
    lat: 32.7166,
    lon: 74.8729,
    category: "landmark",
    description: "Premier educational university campus"
  },
  {
    name: "Bahu Fort",
    fullName: "Bahu Fort Road, Gorkha Nagar, Jammu, J&K 180006",
    lat: 32.7281,
    lon: 74.8872,
    category: "landmark",
    description: "Historic fort and Bawe Wali Mata Temple"
  },
  {
    name: "Raghunath Temple",
    fullName: "Raghunath Bazar, Jammu City, Jammu and Kashmir 180001",
    lat: 32.7308,
    lon: 74.8622,
    category: "landmark",
    description: "Famous ancient temple complex"
  }
]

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

// Helper for dynamic traffic coloring distance
function getDist(lat1, lon1, lat2, lon2) {
  return Math.sqrt(Math.pow(lat1 - lat2, 2) + Math.pow(lon1 - lon2, 2));
}

function MapController({ center, route, mapFocus, onTrip }) {
  const map = useMap()
  const lastMapFocus = useRef(null)
  const isFirstLoad = useRef(true)

  useEffect(() => {
    if (onTrip && center) {
      // Smoothly track vehicle at zoom level 16 during nav run
      map.setView(center, 16, { animate: true })
    } else if (route?.polyline?.length) {
      map.fitBounds(route.polyline, { padding: [60, 60] })
    } else if (mapFocus && mapFocus !== lastMapFocus.current) {
      lastMapFocus.current = mapFocus
      map.setView(mapFocus, 15, { animate: true })
    } else if (center && isFirstLoad.current) {
      isFirstLoad.current = false
      map.setView(center, 14, { animate: true })
    }
  }, [center, map, route, mapFocus, onTrip])

  return null
}

class DriverErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("Driver UI Error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', flexDirection: 'column' }}>
          <AlertTriangle size={48} color="var(--accent-red)" style={{ marginBottom: '20px' }} />
          <h3>Driver Interface Failed to Load</h3>
          <p style={{ color: 'var(--text-secondary)' }}>{this.state.error?.message}</p>
          <button className="btn btn-primary" onClick={() => window.location.reload()} style={{ marginTop: '20px' }}>
            Reload Page
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function DriverPage() {
  return (
    <DriverErrorBoundary>
      <DriverContent />
    </DriverErrorBoundary>
  )
}

function DriverContent() {
  const { currentUser } = useAuth()
  const { isDark } = useTheme()
  const { addToast, ToastContainer } = useToasts()
  const vehicleId = currentUser?.vehicle_id || 'AMB-001-QKKG'
  const vehicleType = currentUser?.vehicle_type || 'ambulance'
  const driverName = currentUser?.driver_name || 'Rahul Sharma'


  const [originName, setOriginName] = useState('GMC Hospital')
  const [originLat, setOriginLat] = useState(32.7262)
  const [originLon, setOriginLon] = useState(74.8550)
  const [destName, setDestName] = useState('')
  const [destLat, setDestLat] = useState(null)
  const [destLon, setDestLon] = useState(null)
  const simulateTrip = false
  const [searchSuggestions, setSearchSuggestions] = useState([])
  const [isSearching, setIsSearching] = useState(false)
  const [isSearchActive, setIsSearchActive] = useState(false)
  const mapSearchRef = useRef(null)

  useEffect(() => {
    const clickOutsideSearch = (e) => {
      if (mapSearchRef.current && !mapSearchRef.current.contains(e.target)) {
        setIsSearchActive(false)
      }
    }
    document.addEventListener('mousedown', clickOutsideSearch)
    return () => document.removeEventListener('mousedown', clickOutsideSearch)
  }, [])

  const [mapFocus, setMapFocus] = useState(null)
  const categorizedQuickDestinations = React.useMemo(() => {
    const hospitals = JAMMU_LANDMARKS.filter(item => item.category === 'hospital')
    const police = JAMMU_LANDMARKS.filter(item => item.category === 'security')
    const emergency = JAMMU_LANDMARKS.filter(item => item.category === 'emergency')
    return { hospitals, police, emergency }
  }, [])
  const [showEndTripConfirm, setShowEndTripConfirm] = useState(false)
  const [gpsAcquiring, setGpsAcquiring] = useState(false)
  const [selectedPlace, setSelectedPlace] = useState(null)
  const [showProfileCard, setShowProfileCard] = useState(false)
  const [onTrip, setOnTrip] = useState(false)

  const [loading, setLoading] = useState('')
  const [error, setError] = useState('')
  const [route, setRoute] = useState(null)
  const [eta, setEta] = useState(null)
  const [progress, setProgress] = useState(0)
  const [tripStatus, setTripStatus] = useState('idle')
  const [clearance, setClearance] = useState(null)
  const [currentPos, setCurrentPos] = useState([32.7262, 74.855])
  const [routeIdx, setRouteIdx] = useState(0)
  const [assistanceModal, setAssistanceModal] = useState(false)
  const [assistanceNote, setAssistanceNote] = useState('')
  const [selectedAssistanceType, setSelectedAssistanceType] = useState(null)
  const [selectedQuickMessages, setSelectedQuickMessages] = useState([])
  const [lastPing, setLastPing] = useState(null)      // time admin last pinged
  const [pingAlert, setPingAlert] = useState(false)   // flash indicator
  const [pingRequestPopup, setPingRequestPopup] = useState(null) // { message, timestamp }
  const [locationRequestPopup, setLocationRequestPopup] = useState(null) // { message, timestamp }

  const [sidebarWidth, setSidebarWidth] = useState(340)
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

  const watchIdRef = useRef(null)
  const routeIdxRef = useRef(0)
  const routeRef = useRef(null)
  const onTripRef = useRef(false)

  useEffect(() => {
    onTripRef.current = onTrip
  }, [onTrip])

  const processedEventsRef = useRef([])

  const isDuplicateEvent = useCallback((key, intervalMs = 1500) => {
    const now = Date.now()
    processedEventsRef.current = processedEventsRef.current.filter(item => now - item.timestamp < intervalMs)
    const exists = processedEventsRef.current.some(item => item.key === key)
    if (exists) return true
    processedEventsRef.current.push({ key, timestamp: now })
    return false
  }, [])

  const { connected, send } = useWebSocket(`/ws/vehicle/${vehicleId}`, (msg) => {
    if (!msg) return
    if (msg.type === 'location_ack') {
      setEta(msg.eta_minutes)
      setProgress(msg.progress_percent)
      if (msg.clearance) setClearance(msg.clearance)
      if (msg.status === 'arrived') {
        const dupKey = `arrived-${vehicleId}`
        if (!isDuplicateEvent(dupKey)) {
          finishTrip('arrived')
        }
      }
    }
    if (msg.type === 'admin_command') {
      const cmd = msg.command
      const ts = new Date().toLocaleTimeString()

      // Deduplicate admin commands to avoid multiple alert flashes/toasts/popups
      const dupKey = `admin_command-${cmd}-${msg.timestamp || ''}`
      if (isDuplicateEvent(dupKey)) return

      setLastPing(ts)
      setPingAlert(true)
      setTimeout(() => setPingAlert(false), 4000)
      if (cmd === 'ping') {
        setPingRequestPopup({
          message: msg.message || 'Control Center is checking your connection.',
          timestamp: new Date().toLocaleTimeString()
        })
        addToast({ level: 'info', title: 'Ping Received', message: 'Ping received from Control Center.' })
        // Respond back via send — keeps last_seen_at fresh on backend
        send({ type: 'ping' })
      } else if (cmd === 'request_location') {
        // Show a popup — driver must manually confirm sharing their location
        setLocationRequestPopup({
          message: msg.message || 'Admin has requested your current GPS location.',
          timestamp: new Date().toLocaleTimeString()
        })
        setPingAlert(true)
        setTimeout(() => setPingAlert(false), 4000)
      }
    }
  })

  useEffect(() => {
    console.log("Driver session active:", { vehicleId, vehicleType, driverName })

    if (!("geolocation" in navigator)) {
      setError("Error: Your device does not support hardware GPS tracking.")
      return
    }

    if (simulateTrip) {
      setGpsAcquiring(false)
      return
    }

    setGpsAcquiring(true)

    watchIdRef.current = navigator.geolocation.watchPosition(
      async (position) => {
        setGpsAcquiring(false)
        if (simulateTrip) return
        const lat = position.coords.latitude
        const lon = position.coords.longitude
        const currentSpeed = position.coords.speed ? Math.round(position.coords.speed * 3.6) : 55

        setOriginLat(lat)
        setOriginLon(lon)
        setCurrentPos([lat, lon])
        setOriginName('Live GPS Location')

        if (onTripRef.current) {
          if (routeRef.current?.polyline) {
            let minD = Infinity
            let currIdx = routeIdxRef.current
            routeRef.current.polyline.forEach((pt, i) => {
              const d = getDist(lat, lon, pt[0], pt[1])
              if (d < minD) { minD = d; currIdx = i }
            })
            routeIdxRef.current = currIdx
            setRouteIdx(currIdx)
          }

          try {
            const res = await updateLocation(vehicleId, { lat, lon, speed: currentSpeed })
            if (res.data?.clearance) setClearance(res.data.clearance)
          } catch {
            // Silently fail but keep GPS hooked for next pulse
          }
        }
      },
      (err) => {
        setGpsAcquiring(false)
        console.error("GPS Tracking Error:", err.message)
        if (!simulateTrip) {
          setError(`GPS Error: ${err.message}. Please enable location permissions.`)
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 10000
      }
    )

    return () => {
      if (watchIdRef.current) navigator.geolocation.clearWatch(watchIdRef.current)
    }
  }, [vehicleId, simulateTrip])

  const simIntervalRef = useRef(null)

  useEffect(() => {
    if (onTrip && simulateTrip && route?.polyline?.length) {
      let currentIdx = 0
      routeIdxRef.current = 0
      setRouteIdx(0)
      setCurrentPos(route.polyline[0])

      simIntervalRef.current = setInterval(async () => {
        currentIdx += 1
        if (currentIdx >= route.polyline.length) {
          clearInterval(simIntervalRef.current)
          setTripStatus('arrived')
          finishTrip('arrived')
          return
        }

        routeIdxRef.current = currentIdx
        setRouteIdx(currentIdx)
        const nextPos = route.polyline[currentIdx]
        setCurrentPos(nextPos)

        const speed = 55
        const progressVal = Math.round((currentIdx / (route.polyline.length - 1)) * 100)
        setProgress(progressVal)

        const totalDuration = route.duration_minutes || 10
        const currentEta = Math.max(0, Math.round(totalDuration * (1 - progressVal / 100)))
        setEta(currentEta)

        try {
          const res = await updateLocation(vehicleId, { lat: nextPos[0], lon: nextPos[1], speed })
          if (res.data?.clearance) {
            setClearance(res.data.clearance)
          }
        } catch (e) {
          // ignore network errors
        }
      }, 2500)
    } else {
      if (simIntervalRef.current) {
        clearInterval(simIntervalRef.current)
      }
    }

    return () => {
      if (simIntervalRef.current) {
        clearInterval(simIntervalRef.current)
      }
    }
  }, [onTrip, simulateTrip, route, vehicleId])

  useEffect(() => {
    syncClearance()
  }, [])

  async function syncClearance() {
    try {
      const res = await getVehicleClearance(vehicleId)
      setClearance(res.data)
      if (res.data?.route_polyline?.length) {
        setRoute({
          polyline: res.data.route_polyline,
          distance_km: route?.distance_km ?? null,
          duration_minutes: eta,
          source: 'clearance',
        })
      }
    } catch {
      /* backend may be offline */
    }
  }

  async function handleStartTrip() {
    setError('')
    setLoading('trip')

    if (!originLat || !originLon) {
      setError("Waiting for GPS signal. Cannot start trip yet.")
      setLoading('')
      return
    }

    try {
      const res = await startTrip(vehicleId, {
        vehicle_type: vehicleType,
        driver_name: driverName,
        origin_name: 'Live GPS Location',
        origin_lat: originLat,
        origin_lon: originLon,
        dest_name: destName,
        dest_lat: destLat,
        dest_lon: destLon,
      })
      
      const newRoute = res.data.route
      setRoute(newRoute)
      routeRef.current = newRoute
      setEta(res.data.eta_minutes)
      setProgress(0)
      setTripStatus('on_route')
      setOnTrip(true)
      setClearance(res.data.clearance || null)
      routeIdxRef.current = 0
      setRouteIdx(0)

      addToast({ level: 'success', title: 'Trip Started', message: `${vehicleId} is en route to ${destName}.` })
      addToast({ level: 'success', title: 'Route Generated', message: 'Optimal path with turn-by-turn navigation generated.' })
    } catch {
      setError('Could not start the trip. Check backend connectivity.')
    }
    setLoading('')
  }

  async function handleEndTrip() {
    if (watchIdRef.current) navigator.geolocation.clearWatch(watchIdRef.current)
    try {
      const res = await endTrip(vehicleId)
      setClearance(res.data?.clearance || null)
    } catch {
      /* best effort */
    }
    finishTrip('idle')
  }

  const handleCancelTrip = async () => {
    try {
      await cancelTrip(vehicleId);
    } catch (err) {
      console.error('Failed to cancel trip', err);
    }
    setOnTrip(false);
    setSelectedPlace(null);
    setDestName('');
    setDestLat(null);
    setDestLon(null);
    setRoute(null);
  };

  const handleRecalculateRoute = async () => {
    if (!currentPos || currentPos.length < 2) return
    setLoading('recalculate')
    try {
      const res = await getRoute(currentPos[0], currentPos[1], destLat, destLon)
      const newRoute = res.data
      setRoute(newRoute)
      routeRef.current = newRoute
      setEta(newRoute.duration_minutes)
      addToast({ level: 'success', title: 'Route Generated', message: 'Route updated successfully.' })
      
      await createEvent({
        vehicle_id: vehicleId,
        event_type: 'info',
        message: `Route recalculated for ${vehicleId} due to traffic updates.`
      })
    } catch (err) {
      console.error('Failed to recalculate route', err);
    }
    setLoading('')
  }

  const handleAssistanceRequest = () => {
    setAssistanceNote('')
    setSelectedAssistanceType(null)
    setSelectedQuickMessages([])
    setAssistanceModal(true)
  }

  const handleSendAssistance = async () => {
    const note = assistanceNote.trim()
    if (selectedQuickMessages.length === 0 && !note) {
      return
    }

    let parts = []
    if (selectedQuickMessages.length > 0) {
      parts.push(`${selectedAssistanceType.label}: ${selectedQuickMessages.join(", ")}.`)
    } else {
      parts.push(`${selectedAssistanceType.label}:`)
    }
    if (note) {
      parts.push(`Driver note: ${note}`)
    }
    const finalMsg = parts.join(" ")

    const payload = {
      type: selectedAssistanceType.id,
      quick_messages: selectedQuickMessages,
      custom_note: note,
      final_message: finalMsg
    }

    try {
      await requestAssistance(vehicleId, payload)
      addToast({ level: 'critical', title: 'Assistance Request Sent', message: 'Priority assistance request dispatched to admin.' })
      setAssistanceModal(false)
    } catch (err) {
      console.error('Failed to send assistance request', err);
    }
  }

  function finishTrip(status) {
    if (watchIdRef.current) navigator.geolocation.clearWatch(watchIdRef.current)
    setOnTrip(false)
    setTripStatus(status)
    setProgress(status === 'arrived' ? 100 : 0)
    setSelectedPlace(null)
    setDestName('')
    setDestLat(null)
    setDestLon(null)
    setRoute(null)
    if (status === 'arrived') {
      addToast({ level: 'success', title: 'Destination Reached', message: 'Arrived safely at destination.' })
    }
  }

  const pickOrigin = (location) => {
    setOriginName(location.name)
    setOriginLat(location.lat)
    setOriginLon(location.lon)
  }

  const pickDest = (location) => {
    setDestName(location.name)
    setDestLat(location.lat)
    setDestLon(location.lon)
    setMapFocus([location.lat, location.lon])
    setSelectedPlace({
      name: location.name,
      fullName: location.fullName || `${location.name}, Jammu, Jammu and Kashmir`,
      lat: location.lat,
      lon: location.lon,
      isLocal: true
    })
  }

  const handleSearchChange = async (val) => {
    setDestName(val)
    if (!val || val.trim().length < 1) {
      setSearchSuggestions([])
      return
    }

    // 1. Client-side local search (instant)
    const localMatches = JAMMU_LANDMARKS.filter(item => 
      item.name.toLowerCase().includes(val.toLowerCase()) || 
      item.fullName.toLowerCase().includes(val.toLowerCase())
    ).map(item => ({
      name: item.name,
      fullName: item.fullName,
      lat: item.lat,
      lon: item.lon,
      isLocal: true
    }))

    // Show local suggestions immediately
    setSearchSuggestions(localMatches)

    if (val.trim().length < 3) {
      return
    }

    setIsSearching(true)
    try {
      const query = encodeURIComponent(val)
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${query}&limit=6&viewbox=74.7,32.8,75.0,32.6&bounded=0`)
      const data = await res.json()
      if (Array.isArray(data)) {
        const nominatimMatches = data.map(item => {
          const parts = item.display_name.split(',')
          const shortName = parts[0] || item.display_name
          return {
            name: shortName,
            fullName: item.display_name,
            lat: parseFloat(item.lat),
            lon: parseFloat(item.lon),
            isLocal: false
          }
        })

        // Merge local matches and Nominatim matches, prioritizing local matches
        setSearchSuggestions(prev => {
          const existingNames = new Set(prev.map(p => p.name.toLowerCase()))
          const filteredNominatim = nominatimMatches.filter(n => !existingNames.has(n.name.toLowerCase()))
          return [...prev, ...filteredNominatim]
        })
      }
    } catch (err) {
      console.error('Nominatim search failed:', err)
    } finally {
      setIsSearching(false)
    }
  }

  const vehicleIcon = VEHICLE_ICONS[vehicleType] || VEHICLE_ICONS.ambulance
  const nextJunction = clearance?.next_junction
  const remainingJunctions = clearance?.remaining_junctions || []
  const clearanceJunctions = clearance?.clearance_junctions || []
  const clearanceBadgeClass =
    clearance?.clearance_status === 'active'
      ? 'badge-red'
      : clearance?.clearance_status === 'monitoring_route'
        ? 'badge-blue'
        : 'badge-gray'

  // GPS Maps: Segment Rendering Logic
  const passedPath = route?.polyline ? route.polyline.slice(0, Math.max(1, routeIdx)) : []
  const upcomingPoly = route?.polyline ? route.polyline.slice(Math.max(0, routeIdx - 1)) : []

  const trafficSegments = []
  for (let i = 0; i < upcomingPoly.length - 1; i++) {
    const p1 = upcomingPoly[i]
    const p2 = upcomingPoly[i + 1]
    const midLat = (p1[0] + p2[0]) / 2
    const midLon = (p1[1] + p2[1]) / 2

    let isNearJunction = false
    let isClearing = false
    for (const j of remainingJunctions) {
      if (getDist(midLat, midLon, j.lat, j.lon) < 0.006) {
        isNearJunction = true
        if (clearanceJunctions.find((c) => c.junction_id === j.junction_id)) {
          isClearing = true
        }
      }
    }

    let color = 'var(--accent-green)' // Clear traffic
    if (isNearJunction) {
      color = isClearing ? 'var(--accent-orange)' : 'var(--accent-red)' // Moderate vs Heavy
    }

    const lastSeg = trafficSegments[trafficSegments.length - 1]
    if (lastSeg && lastSeg.color === color) {
      lastSeg.positions.push(p2)
    } else {
      trafficSegments.push({ color, positions: [p1, p2] })
    }
  }

  // Route Preview Effect: fetch route instantly when destLat and destLon change in planning mode
  useEffect(() => {
    if (destLat && destLon && !onTrip && currentPos) {
      const getPreview = async () => {
        try {
          const res = await getRoute(currentPos[0], currentPos[1], destLat, destLon)
          setRoute(res.data)
        } catch (err) {
          console.error("Failed to fetch route preview:", err)
        }
      }
      getPreview()
    }
  }, [destLat, destLon, onTrip])

  const isConnected = connected

  if (!currentUser) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', flexDirection: 'column' }}>
        <Activity size={48} className="anim-pulse" color="var(--accent-blue)" />
        <p style={{ marginTop: '20px', fontWeight: 600 }}>Initializing Driver Session...</p>
      </div>
    )
  }

  return (
    <>
    <div className={`mobile-overlay ${isMobileSidebarOpen ? 'open' : ''}`} onClick={() => setIsMobileSidebarOpen(false)} />
    {/* ASSISTANCE REQUEST MODAL */}
    {assistanceModal && (() => {
      const ASSISTANCE_TYPES = [
        { id: 'medical',   label: 'Medical Emergency',   icon: '🚨', color: '#ef4444', defaultMsg: 'Medical emergency — patient requires immediate attention.' },
        { id: 'breakdown', label: 'Vehicle Breakdown',   icon: '🔧', color: '#f97316', defaultMsg: 'Vehicle has broken down and cannot continue.' },
        { id: 'accident',  label: 'Accident',             icon: '💥', color: '#dc2626', defaultMsg: 'Vehicle involved in an accident.' },
        { id: 'fuel',      label: 'Fuel Empty',           icon: '⛽', color: '#eab308', defaultMsg: 'Vehicle has run out of fuel.' },
        { id: 'blocked',   label: 'Road Blocked',         icon: '🚧', color: '#f59e0b', defaultMsg: 'Road is blocked — cannot proceed on current route.' },
        { id: 'security',  label: 'Security Threat',      icon: '🔒', color: '#8b5cf6', defaultMsg: 'Driver or patient safety is at risk.' },
        { id: 'nav',       label: 'Navigation Issue',     icon: '🗺️', color: '#06b6d4', defaultMsg: 'Driver is lost or navigation system has failed.' },
        { id: 'other',     label: 'Other',                icon: '💬', color: '#6b7280', defaultMsg: 'Assistance required — see driver note.' },
      ]
      
      const QUICK_MESSAGES = {
        medical: ["Patient critical", "Need immediate trauma care", "Cardiac arrest", "Severe bleeding"],
        breakdown: ["Engine failure", "Tire puncture", "Vehicle not starting", "Transmission issue"],
        accident: ["Multiple vehicles involved", "Need police support", "Traffic heavily blocked", "Injuries reported"],
        fuel: ["Out of petrol", "Out of diesel", "Stuck on highway", "Need tow truck"],
        blocked: ["Fallen tree", "Construction work", "Road flooded", "Protest/Mob"],
        security: ["Hostile environment", "Need police escort", "Patient violent", "Weapon involved"],
        nav: ["GPS signal lost", "Map out of date", "Wrong turn taken", "Road closed"],
        other: ["Need admin call", "Equipment failure", "Driver exhausted", "Route deviation required"]
      }

      const currentQuickMsgs = selectedAssistanceType ? (QUICK_MESSAGES[selectedAssistanceType.id] || []) : []

      const toggleQuickMessage = (msg) => {
        setSelectedQuickMessages(prev => 
          prev.includes(msg) ? prev.filter(m => m !== msg) : [...prev, msg]
        )
      }

      return (
        <div className="assistance-modal-wrapper" style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          padding: '20px'
        }}>
          <div className="assistance-modal-inner" style={{
            background: 'var(--bg-surface)',
            border: '1px solid #ef444440',
            borderRadius: 'var(--radius-lg)',
            boxShadow: '0 0 0 4px rgba(239,68,68,0.12), var(--shadow-xl)',
            padding: '28px 24px',
            width: '100%',
            maxWidth: 420,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            maxHeight: '90vh',
            overflowY: 'auto'
          }}>
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{
                width: 48, height: 48, borderRadius: '50%',
                background: 'rgba(239,68,68,0.12)',
                border: '1px solid #ef4444',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 22, flexShrink: 0
              }}>🆘</div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 17, color: 'var(--text-primary)' }}>Request Assistance</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{selectedAssistanceType ? selectedAssistanceType.label : 'Select the type of help needed'}</div>
              </div>
              <button onClick={() => setAssistanceModal(false)} style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 4 }}>
                <X size={18} />
              </button>
            </div>

            {!selectedAssistanceType ? (
              /* Type Grid */
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {ASSISTANCE_TYPES.map(type => (
                  <button
                    key={type.id}
                    onClick={() => setSelectedAssistanceType(type)}
                    style={{
                      background: `${type.color}12`,
                      border: `1.5px solid ${type.color}40`,
                      borderRadius: 'var(--radius-md)',
                      padding: '12px 10px',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'flex-start',
                      gap: 6,
                      textAlign: 'left',
                      transition: 'all 0.15s',
                    }}
                    onMouseOver={e => { e.currentTarget.style.background = `${type.color}22`; e.currentTarget.style.borderColor = type.color }}
                    onMouseOut={e => { e.currentTarget.style.background = `${type.color}12`; e.currentTarget.style.borderColor = `${type.color}40` }}
                  >
                    <span style={{ fontSize: 22 }}>{type.icon}</span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.3 }}>{type.label}</span>
                  </button>
                ))}
              </div>
            ) : (
              /* Detail View */
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16, animation: 'fadeIn 0.2s ease' }}>
                <button 
                  onClick={() => { setSelectedAssistanceType(null); setSelectedQuickMessages([]); }}
                  style={{ background: 'none', border: 'none', color: 'var(--accent-blue)', fontSize: 12, fontWeight: 600, cursor: 'pointer', textAlign: 'left', padding: 0 }}
                >
                  ← Back to Categories
                </button>

                {/* Quick Messages */}
                {currentQuickMsgs.length > 0 && (
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: 8 }}>
                      Quick Messages
                    </label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {currentQuickMsgs.map((msg, i) => {
                        const isSelected = selectedQuickMessages.includes(msg);
                        return (
                          <button
                            key={i}
                            onClick={() => toggleQuickMessage(msg)}
                            style={{
                              background: isSelected ? 'var(--accent-orange)' : 'var(--bg-panel)',
                              color: isSelected ? '#fff' : 'var(--text-primary)',
                              border: `1px solid ${isSelected ? 'var(--accent-orange)' : 'var(--border)'}`,
                              borderRadius: 100,
                              padding: '6px 12px',
                              fontSize: 12,
                              fontWeight: 600,
                              cursor: 'pointer',
                              transition: 'all 0.2s'
                            }}
                          >
                            {msg}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* Selected Messages Preview */}
                {selectedQuickMessages.length > 0 && (
                  <div style={{ background: 'var(--bg-panel)', padding: '10px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>SELECTED</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {selectedQuickMessages.map((msg, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 4, background: 'rgba(245,158,11,0.15)', color: 'var(--accent-orange)', padding: '4px 8px', borderRadius: 4, fontSize: 11, fontWeight: 600 }}>
                          {msg}
                          <X size={12} style={{ cursor: 'pointer', opacity: 0.7 }} onClick={() => toggleQuickMessage(msg)} />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Optional Note */}
                <div>
                  <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: 6 }}>
                    Custom Note
                  </label>
                  <textarea
                    value={assistanceNote}
                    onChange={e => setAssistanceNote(e.target.value)}
                    placeholder="Type any additional details here..."
                    rows={3}
                    style={{
                      width: '100%',
                      background: 'var(--bg-panel)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-md)',
                      color: 'var(--text-primary)',
                      fontSize: 13,
                      padding: '10px 12px',
                      resize: 'vertical',
                      fontFamily: 'inherit',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>

                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <button
                    onClick={() => setAssistanceModal(false)}
                    style={{
                      flex: 1,
                      background: 'transparent', color: 'var(--text-secondary)',
                      border: '1px solid var(--border)', borderRadius: 'var(--radius-md)',
                      padding: '10px', fontSize: 13, fontWeight: 600, cursor: 'pointer'
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSendAssistance}
                    style={{
                      flex: 2,
                      background: 'var(--accent-red)', color: '#fff',
                      border: 'none', borderRadius: 'var(--radius-md)',
                      padding: '10px', fontSize: 13, fontWeight: 700, cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6
                    }}
                  >
                    <Siren size={16} /> Send Request
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )
    })()}

    {/* LOCATION REQUEST POPUP — shown when admin sends a request_location command */}
    {pingRequestPopup && (
      <div style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        animation: 'fadeIn 0.2s ease'
      }}>
        <div style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--accent-blue)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: '0 0 0 4px rgba(41,121,255,0.14), var(--shadow-xl)',
          padding: '28px',
          maxWidth: 360,
          width: '90%',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          animation: 'slideUp 0.25s ease'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 48, height: 48, borderRadius: '50%',
              background: 'rgba(41,121,255,0.14)',
              border: '1px solid var(--accent-blue)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0
            }}>
              <Radio size={22} color="var(--accent-blue)" />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--text-primary)' }}>
                Control Center Ping
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                Received at {pingRequestPopup.timestamp}
              </div>
            </div>
          </div>

          <div style={{
            background: 'rgba(41,121,255,0.08)',
            border: '1px solid rgba(41,121,255,0.22)',
            borderRadius: 'var(--radius-md)',
            padding: '12px 14px',
            fontSize: 13,
            color: 'var(--text-primary)',
            lineHeight: 1.5
          }}>
            {pingRequestPopup.message}
          </div>

          <button
            style={{
              background: 'var(--accent-blue)',
              color: '#fff',
              border: 'none',
              borderRadius: 'var(--radius-md)',
              padding: '12px 20px',
              fontWeight: 700,
              fontSize: 14,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8
            }}
            onClick={() => setPingRequestPopup(null)}
          >
            <CheckCircle2 size={16} /> Acknowledge Ping
          </button>
        </div>
      </div>
    )}

    {locationRequestPopup && (
      <div style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        animation: 'fadeIn 0.2s ease'
      }}>
        <div style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--accent-orange)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: '0 0 0 4px rgba(245,158,11,0.15), var(--shadow-xl)',
          padding: '32px 28px',
          maxWidth: 380,
          width: '90%',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          animation: 'slideUp 0.25s ease'
        }}>
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 48, height: 48, borderRadius: '50%',
              background: 'rgba(245,158,11,0.15)',
              border: '1px solid var(--accent-orange)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0
            }}>
              <MapPin size={22} color="var(--accent-orange)" />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--text-primary)' }}>
                📍 Admin Location Request
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                Received at {locationRequestPopup.timestamp}
              </div>
            </div>
          </div>

          {/* Message */}
          <div style={{
            background: 'var(--bg-panel)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-md)',
            padding: '12px 14px',
            fontSize: 13,
            color: 'var(--text-primary)',
            lineHeight: 1.5
          }}>
            {locationRequestPopup.message}
          </div>

          {/* Current location preview */}
          <div style={{
            background: 'rgba(14,165,233,0.08)',
            border: '1px solid rgba(14,165,233,0.25)',
            borderRadius: 'var(--radius-md)',
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 13
          }}>
            <Navigation size={14} color="var(--accent-blue)" />
            <div>
              <div style={{ color: 'var(--text-secondary)', fontSize: 11, marginBottom: 2 }}>YOUR CURRENT POSITION</div>
              <div style={{ fontWeight: 600, fontFamily: 'monospace', color: 'var(--text-primary)' }}>
                {currentPos?.[0] ? `${currentPos[0].toFixed(5)}, ${currentPos[1].toFixed(5)}` : 'Acquiring GPS...'}
              </div>
            </div>
          </div>

          {/* Action buttons */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
            <button
              style={{
                background: 'var(--accent-orange)',
                color: '#fff',
                border: 'none',
                borderRadius: 'var(--radius-md)',
                padding: '13px 20px',
                fontWeight: 700,
                fontSize: 14,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                transition: 'opacity 0.2s',
                letterSpacing: '0.02em'
              }}
              onMouseOver={e => e.currentTarget.style.opacity = '0.88'}
              onMouseOut={e => e.currentTarget.style.opacity = '1'}
              onClick={async () => {
                if (currentPos?.length === 2) {
                  try {
                    await updateLocation(vehicleId, { lat: currentPos[0], lon: currentPos[1], speed: 0, source: 'share_location' })
                    addToast({ level: 'success', title: 'GPS Updated', message: `Location updated from ${vehicleId}.` })
                  } catch (err) {
                    console.error('Failed to share location', err);
                  }
                }
                setLocationRequestPopup(null)
              }}
            >
              <MapPin size={16} /> Share My Location Now
            </button>
            <button
              style={{
                background: 'transparent',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-md)',
                padding: '10px 20px',
                fontWeight: 600,
                fontSize: 13,
                cursor: 'pointer',
                transition: 'opacity 0.2s'
              }}
              onClick={() => {
                setLocationRequestPopup(null)
              }}
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    )}

    {showEndTripConfirm && (
      <div style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        animation: 'fadeIn 0.2s ease'
      }}>
        <div style={{
          background: 'var(--bg-surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-xl)',
          padding: '28px 24px',
          maxWidth: 340,
          width: '90%',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          animation: 'slideUp 0.25s ease'
        }}>
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>End Trip?</h3>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
            Are you sure you want to end the current trip? This will clear the clearance route.
          </p>
          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <button
              style={{
                flex: 1,
                background: 'transparent',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-md)',
                padding: '10px',
                fontWeight: 600,
                fontSize: 13,
                cursor: 'pointer'
              }}
              onClick={() => setShowEndTripConfirm(false)}
            >
              Cancel
            </button>
            <button
              style={{
                flex: 1,
                background: 'var(--accent-red)',
                color: '#fff',
                border: 'none',
                borderRadius: 'var(--radius-md)',
                padding: '10px',
                fontWeight: 700,
                fontSize: 13,
                cursor: 'pointer'
              }}
              onClick={() => {
                setShowEndTripConfirm(false)
                handleEndTrip()
              }}
            >
              End Trip
            </button>
          </div>
        </div>
      </div>
    )}

    <div className={`driver-layout ${onTrip ? 'trip-active' : 'idle-active'}`} style={{ userSelect: isSidebarDragging ? 'none' : 'auto' }}>
      {onTrip && (
        <>
          <aside className={`driver-sidebar ${isMobileSidebarOpen ? 'open' : ''}`} style={{ width: sidebarWidth === 0 ? '0px' : `${sidebarWidth}px`, overflowX: 'hidden' }}>
            <div className="mobile-drawer-handle" style={{ display: 'none' }} />
            <div className="sidebar-inner" style={{ minWidth: '340px', opacity: sidebarWidth < 100 ? 0 : 1, transition: 'opacity 0.2s' }}>
              {/* NAVIGATING LIVE CARPLAY HUD PANEL */}
              <div className="nav-hud-sidebar anim-fade" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Sleek Navigation Header */}
                <div style={{
                  background: 'linear-gradient(135deg, rgba(16,185,129,0.1), rgba(14,165,233,0.1))',
                  border: '1.5px solid rgba(16,185,129,0.3)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '16px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  boxShadow: '0 0 15px rgba(16,185,129,0.08)'
                }}>
                  <div style={{
                    width: 44, height: 44, borderRadius: '50%',
                    background: 'rgba(16,185,129,0.18)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0
                  }}>
                    <Navigation size={22} color="var(--accent-green)" style={{ transform: 'rotate(45deg)' }} />
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent-green)', display: 'inline-block' }} />
                      <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--accent-green)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>NAVIGATING LIVE</span>
                    </div>
                    <div style={{ fontWeight: 800, fontSize: 15, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2 }}>
                      to {destName}
                    </div>
                  </div>
                </div>

                {/* Large CARPLAY-STYLE Turn-by-Turn Card */}
                <div style={{
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '20px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 14,
                  boxShadow: 'var(--shadow-md)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div style={{
                      width: 48, height: 48, borderRadius: 'var(--radius-md)',
                      background: 'var(--bg-panel)',
                      border: '1px solid var(--border)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      flexShrink: 0
                    }}>
                      <Navigation size={24} color="var(--accent-blue)" style={{ transform: 'rotate(90deg)' }} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Next Maneuver</span>
                      <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)', marginTop: 2 }}>
                        {nextJunction?.junction_name ? `Clear ${nextJunction.junction_name}` : 'Continue straight'}
                      </span>
                    </div>
                  </div>

                  <div className="divider" style={{ margin: '4px 0' }} />

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>ETA</span>
                      <span style={{ fontSize: 24, fontWeight: 900, color: 'var(--accent-orange)' }}>
                        {eta != null ? `${eta}m` : '—'}
                      </span>
                      <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Remaining time</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Distance</span>
                      <span style={{ fontSize: 24, fontWeight: 900, color: 'var(--accent-blue)' }}>
                        {route?.distance_km != null ? `${route.distance_km} km` : '—'}
                      </span>
                      <span style={{ fontSize: 10, color: 'var(--text-secondary)' }}>Total distance</span>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div style={{ marginTop: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                      <span>Route Progress</span>
                      <span>{progress}%</span>
                    </div>
                    <div style={{ height: 8, background: 'var(--bg-panel)', borderRadius: 99, overflow: 'hidden', border: '1px solid var(--border)' }}>
                      <div style={{ height: '100%', background: 'linear-gradient(90deg, var(--accent-blue), var(--accent-green))', width: `${progress}%`, borderRadius: 99, transition: 'width 0.5s ease-out' }} />
                    </div>
                  </div>
                </div>

                {/* Clearance Nodes Dashboard */}
                <Section 
                  title="Monitored Junctions Clearance" 
                  rightAccessory={
                    <span className={`badge ${clearanceBadgeClass}`}>
                      {(clearance?.clearance_status || 'idle').replace('_', ' ')}
                    </span>
                  }
                >
                  <div className="intel-row">
                    <Navigation size={13} color="var(--accent-blue)" />
                    <span>Next Gate Snapped</span>
                    <span className="intel-value" style={{ color: 'var(--accent-green)' }}>
                      {nextJunction?.junction_name || 'None'}
                    </span>
                  </div>
                  <div className="intel-row">
                    <MapPin size={13} color="var(--accent-orange)" />
                    <span>Remaining Monitored Gates</span>
                    <span className="intel-value">{remainingJunctions.length}</span>
                  </div>
                  <div className="intel-row">
                    <Radio size={13} color="var(--accent-red)" />
                    <span>Clearance Queue</span>
                    <span className="intel-value" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 120 }}>
                      {clearanceJunctions.length ? clearanceJunctions.map((item) => item.junction_name).join(', ') : 'No active gate'}
                    </span>
                  </div>
                </Section>

                {/* Control Center Connection */}
                <Section 
                  title="Control Center Link"
                  rightAccessory={
                    <span className={`badge ${connected ? 'badge-green' : 'badge-gray'}`}>
                      {connected ? 'SYNC' : 'OFFLINE'}
                    </span>
                  }
                >
                  <div className="intel-row">
                    <Radio size={13} color={pingAlert ? 'var(--accent-blue)' : 'var(--text-secondary)'} />
                    <span>Operator Heartbeat</span>
                    <span className="intel-value" style={{ color: lastPing ? 'var(--accent-blue)' : 'var(--text-secondary)' }}>
                      {lastPing ? `Ping received: ${lastPing}` : 'No ping received'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <button
                      className="btn btn-secondary"
                      style={{ flex: 1, fontSize: 12, padding: '8px 10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                      disabled={loading === 'ping_admin'}
                      onClick={async () => {
                        setLoading('ping_admin')
                        send({ type: 'ping_admin' })
                        setLastPing(new Date().toLocaleTimeString())
                        setTimeout(() => setLoading(''), 600)
                      }}
                    >
                      <Radio size={13} /> Ping Ops
                    </button>
                    <button
                      className="btn btn-secondary"
                      style={{ flex: 1, fontSize: 12, padding: '8px 10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                      disabled={loading === 'push_gps'}
                      onClick={async () => {
                        if (currentPos?.length === 2) {
                          setLoading('push_gps')
                          try {
                            await updateLocation(vehicleId, { lat: currentPos[0], lon: currentPos[1], speed: 0, source: 'manual_push' })
                            addToast({ level: 'success', title: 'GPS Updated', message: `Location updated.` })
                          } catch (err) {
                            console.error(err);
                          }
                          setLoading('')
                        }
                      }}
                    >
                      <MapPin size={13} /> Push GPS
                    </button>
                  </div>
                </Section>

                {/* Action Buttons */}
                <div className="nav-actions-container" style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
                  <button
                    className="btn btn-secondary w-full"
                    onClick={handleRecalculateRoute}
                    disabled={loading === 'recalculate'}
                    style={{ padding: '12px', fontWeight: 700, fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                  >
                    {loading === 'recalculate' ? (
                      <>
                        <svg className="anim-spin" style={{ width: 14, height: 14, color: 'currentColor' }} viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" style={{ opacity: 0.25 }} /><path fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" /></svg>
                        Recalculating...
                      </>
                    ) : (
                      <>
                        <RefreshCw size={14} /> Recalculate Route
                      </>
                    )}
                  </button>
                  <button
                    className="btn btn-danger w-full"
                    onClick={handleAssistanceRequest}
                    style={{ background: 'var(--accent-red)', color: 'white', border: 'none', padding: '12px', fontWeight: 700, fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                  >
                    <Siren size={15} /> Ask for Assistance
                  </button>
                  <button
                    className="btn btn-secondary w-full"
                    onClick={() => setShowEndTripConfirm(true)}
                    style={{ padding: '12px', fontWeight: 700, fontSize: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                  >
                    <Square size={14} /> End Emergency Run
                  </button>
                </div>
              </div>
            </div>
          </aside>

          <div 
            className={`sidebar-resizer ${isSidebarDragging ? 'dragging' : ''}`}
            onMouseDown={startSidebarResize}
          >
            <div 
              className="resizer-toggle" 
              onClick={(e) => { e.stopPropagation(); setSidebarWidth(sidebarWidth === 0 ? 340 : 0); }}
            >
              {sidebarWidth === 0 ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
            </div>
          </div>
        </>
      )}

      <div className="driver-map" style={{ position: 'relative' }}>
        {/* GOOGLE MAPS FLOATING PILL SEARCH OVERLAY */}
        {!onTrip && (
          <div ref={mapSearchRef} className="map-search-overlay" style={{
            position: 'absolute',
            top: 14,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 1000,
            width: 'calc(100% - 40px)',
            maxWidth: 440,
            display: 'flex',
            flexDirection: 'column',
            gap: 4
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: 'var(--bg-surface)',
              border: '1px solid var(--border)',
              borderRadius: 9999,
              padding: '4px 18px',
              boxShadow: 'var(--shadow-lg)',
              backdropFilter: 'blur(12px)',
            }}>
              <Search size={16} style={{ color: 'var(--text-secondary)', flexShrink: 0 }} />
              <input 
                value={destName} 
                onChange={(e) => handleSearchChange(e.target.value)} 
                onFocus={() => setIsSearchActive(true)}
                placeholder="Search Jammu (e.g. Miet, Hospital...)" 
                style={{
                  border: 'none',
                  background: 'transparent',
                  padding: '8px 0',
                  flex: 1,
                  outline: 'none',
                  fontSize: 14,
                  color: 'var(--text-primary)',
                  fontFamily: 'inherit'
                }}
              />
              {destName && (
                <button 
                  onClick={() => { setDestName(''); setSearchSuggestions([]); setSelectedPlace(null); setRoute(null); }}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 4 }}
                >
                  <X size={16} />
                </button>
              )}
              {isSearching ? (
                <svg className="anim-spin" style={{ width: 14, height: 14, color: 'var(--accent-blue)', flexShrink: 0 }} viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" style={{ opacity: 0.25 }} /><path fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" /></svg>
              ) : (
                <Navigation size={15} style={{ color: 'var(--text-secondary)', transform: 'rotate(45deg)', cursor: 'pointer', flexShrink: 0 }} />
              )}
            </div>

            {isSearchActive && !destName && (
              <div className="glass" style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-lg)',
                boxShadow: 'var(--shadow-xl)',
                maxHeight: 320,
                overflowY: 'auto',
                padding: '12px 14px',
                marginTop: 2,
                display: 'flex',
                flexDirection: 'column',
                gap: 12
              }}>
                <div style={{
                  fontSize: 10,
                  fontWeight: 800,
                  color: 'var(--text-muted)',
                  letterSpacing: '1px',
                  borderBottom: '1px solid var(--border)',
                  paddingBottom: 6,
                  marginBottom: 2
                }}>
                  QUICK EMERGENCY DESTINATIONS
                </div>

                {/* HOSPITALS */}
                {categorizedQuickDestinations.hospitals.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ fontSize: 9, fontWeight: 800, color: 'var(--accent-red)', letterSpacing: '0.5px', marginBottom: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span>🏥</span> HOSPITALS
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      {categorizedQuickDestinations.hospitals.map((item, idx) => (
                        <button
                          key={idx}
                          onClick={() => {
                            pickDest(item)
                            setIsSearchActive(false)
                          }}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'flex-start',
                            padding: '8px 10px',
                            background: 'rgba(239, 68, 68, 0.04)',
                            border: '1px solid rgba(239, 68, 68, 0.15)',
                            borderRadius: 'var(--radius-md)',
                            textAlign: 'left',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            color: 'var(--text-primary)'
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = 'rgba(239, 68, 68, 0.08)'
                            e.currentTarget.style.borderColor = 'rgba(239, 68, 68, 0.35)'
                            e.currentTarget.style.boxShadow = '0 0 8px rgba(239, 68, 68, 0.15)'
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = 'rgba(239, 68, 68, 0.04)'
                            e.currentTarget.style.borderColor = 'rgba(239, 68, 68, 0.15)'
                            e.currentTarget.style.boxShadow = 'none'
                          }}
                        >
                          <span style={{ fontSize: 11, fontWeight: 700 }}>{item.name}</span>
                          <span style={{ fontSize: 9, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', width: '100%' }}>{item.description}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* POLICE STATIONS */}
                {categorizedQuickDestinations.police.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ fontSize: 9, fontWeight: 800, color: 'var(--accent-blue)', letterSpacing: '0.5px', marginBottom: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span>🚔</span> POLICE / SECURITY
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      {categorizedQuickDestinations.police.map((item, idx) => (
                        <button
                          key={idx}
                          onClick={() => {
                            pickDest(item)
                            setIsSearchActive(false)
                          }}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'flex-start',
                            padding: '8px 10px',
                            background: 'rgba(59, 130, 246, 0.04)',
                            border: '1px solid rgba(59, 130, 246, 0.15)',
                            borderRadius: 'var(--radius-md)',
                            textAlign: 'left',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            color: 'var(--text-primary)'
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = 'rgba(59, 130, 246, 0.08)'
                            e.currentTarget.style.borderColor = 'rgba(59, 130, 246, 0.35)'
                            e.currentTarget.style.boxShadow = '0 0 8px rgba(59, 130, 246, 0.15)'
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = 'rgba(59, 130, 246, 0.04)'
                            e.currentTarget.style.borderColor = 'rgba(59, 130, 246, 0.15)'
                            e.currentTarget.style.boxShadow = 'none'
                          }}
                        >
                          <span style={{ fontSize: 11, fontWeight: 700 }}>{item.name}</span>
                          <span style={{ fontSize: 9, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', width: '100%' }}>{item.description}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* FIRE STATIONS */}
                {categorizedQuickDestinations.emergency.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ fontSize: 9, fontWeight: 800, color: 'var(--accent-orange)', letterSpacing: '0.5px', marginBottom: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span>🚒</span> FIRE DEPARTMENTS
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      {categorizedQuickDestinations.emergency.map((item, idx) => (
                        <button
                          key={idx}
                          onClick={() => {
                            pickDest(item)
                            setIsSearchActive(false)
                          }}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'flex-start',
                            padding: '8px 10px',
                            background: 'rgba(249, 115, 22, 0.04)',
                            border: '1px solid rgba(249, 115, 22, 0.15)',
                            borderRadius: 'var(--radius-md)',
                            textAlign: 'left',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            color: 'var(--text-primary)'
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = 'rgba(249, 115, 22, 0.08)'
                            e.currentTarget.style.borderColor = 'rgba(249, 115, 22, 0.35)'
                            e.currentTarget.style.boxShadow = '0 0 8px rgba(249, 115, 22, 0.15)'
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = 'rgba(249, 115, 22, 0.04)'
                            e.currentTarget.style.borderColor = 'rgba(249, 115, 22, 0.15)'
                            e.currentTarget.style.boxShadow = 'none'
                          }}
                        >
                          <span style={{ fontSize: 11, fontWeight: 700 }}>{item.name}</span>
                          <span style={{ fontSize: 9, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', width: '100%' }}>{item.description}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {destName && searchSuggestions.length > 0 && (
              <div className="glass" style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--radius-lg)',
                boxShadow: 'var(--shadow-xl)',
                maxHeight: 250,
                overflowY: 'auto',
                padding: '6px',
                marginTop: 2
              }}>
                {searchSuggestions.map((item, idx) => (
                  <div 
                    key={idx}
                    onClick={() => {
                      setDestName(item.name)
                      setDestLat(item.lat)
                      setDestLon(item.lon)
                      setMapFocus([item.lat, item.lon])
                      setSelectedPlace(item)
                      setSearchSuggestions([])
                      setIsSearchActive(false)
                      addToast({ level: 'success', title: 'Location Selected', message: `Destination set to ${item.name}.` })
                    }}
                    style={{
                      padding: '10px 14px',
                      cursor: 'pointer',
                      borderRadius: 'var(--radius-md)',
                      fontSize: 13,
                      transition: 'background 0.2s',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 3,
                      color: 'var(--text-primary)'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-hover)'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    <strong style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--text-primary)' }}>
                      <MapPin size={13} color={item.isLocal ? "var(--accent-green)" : "var(--accent-red)"} />
                      {item.name}
                      {item.isLocal && <span className="badge badge-green" style={{ fontSize: 8, padding: '1px 5px', zoom: 0.9 }}>Local Match</span>}
                    </strong>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.fullName}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* GOOGLE MAPS PLACE DETAILS SLIDE-UP CARD */}
        {selectedPlace && !onTrip && (
          <div className="place-info-card anim-slide-up" style={{
            position: 'absolute',
            bottom: 24,
            left: 24,
            zIndex: 1000,
            width: 'calc(100% - 48px)',
            maxWidth: 380,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)',
            boxShadow: 'var(--shadow-lg)',
            backdropFilter: 'blur(16px)',
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            animation: 'slideInUp 0.3s ease-out'
          }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ display: 'flex', gap: 10 }}>
                <div style={{
                  width: 40, height: 40, borderRadius: '50%',
                  background: 'rgba(255,90,60,0.12)',
                  border: '1px solid var(--accent-red)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <MapPin size={20} color="var(--accent-red)" />
                </div>
                <div>
                  <h4 style={{ margin: 0, fontWeight: 800, fontSize: 16, color: 'var(--text-primary)' }}>
                    {selectedPlace.name}
                  </h4>
                  <p style={{ margin: '2px 0 0 0', fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
                    {selectedPlace.fullName}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => { setSelectedPlace(null); setDestName(''); setDestLat(null); setDestLon(null); setRoute(null); }} 
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 4 }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: 8, fontSize: 11, color: 'var(--text-secondary)', background: 'var(--bg-panel)', padding: '8px 12px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
              <div style={{ flex: 1 }}><strong>LATITUDE:</strong> <code style={{ color: 'var(--text-primary)' }}>{selectedPlace.lat.toFixed(5)}</code></div>
              <div style={{ flex: 1 }}><strong>LONGITUDE:</strong> <code style={{ color: 'var(--text-primary)' }}>{selectedPlace.lon.toFixed(5)}</code></div>
            </div>

            {route && (
              <div style={{ display: 'flex', gap: 12, fontSize: 12, borderTop: '1px solid var(--border)', paddingTop: 10, marginTop: 2 }}>
                <div><strong>Est. Time:</strong> <span style={{ color: 'var(--accent-orange)', fontWeight: 700 }}>{route.duration_minutes} mins</span></div>
                <div><strong>Distance:</strong> <span style={{ color: 'var(--accent-blue)', fontWeight: 700 }}>{route.distance_km} km</span></div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <button
                className="btn btn-primary w-full"
                onClick={handleStartTrip}
                style={{ flex: 2, padding: '12px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
              >
                <Navigation size={16} style={{ transform: 'rotate(45deg)' }} /> Start Emergency Run
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => { setSelectedPlace(null); setDestName(''); setDestLat(null); setDestLon(null); setRoute(null); }}
                style={{ flex: 1, padding: '12px', fontWeight: 600 }}
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {!currentPos || currentPos.length < 2 || currentPos[0] == null || currentPos[1] == null ? (
          <div className="map-fallback glass" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-secondary)' }}>
            <MapPin size={48} style={{ opacity: 0.3, marginBottom: 16 }} />
            <h3>Waiting for Location Data</h3>
            <p>Please ensure GPS or Simulator is active.</p>
          </div>
        ) : (
          <MapContainer 
            center={currentPos} 
            zoom={13} 
            style={{ height: '100%', width: '100%' }}
            zoomControl={false}
            scrollWheelZoom={true}
            touchZoom={true}
          >
            <TileLayer 
              key={isDark ? 'dark' : 'light'} 
              url={isDark ? 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png' : 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'} 
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' 
            />
            <MapController center={currentPos} route={onTrip ? route : null} mapFocus={mapFocus} onTrip={onTrip} />

            <Marker position={currentPos} icon={vehicleIcon}>
              <Popup>
                <strong>{vehicleId}</strong><br />
                {driverName}<br />
                Status: {tripStatus}
              </Popup>
            </Marker>

            {onTrip && (
              <Marker position={[originLat, originLon]} icon={ORIGIN_ICON}>
                <Popup>{originName}</Popup>
                <Tooltip permanent direction="top" offset={[0, -20]} opacity={0.9}>
                  <strong>Start: {originName}</strong>
                </Tooltip>
              </Marker>
            )}

            {destLat && destLon && (
              <Marker position={[destLat, destLon]} icon={DEST_ICON}>
                <Popup>{destName}</Popup>
                <Tooltip permanent direction="top" offset={[0, -20]} opacity={0.9}>
                  <strong>Destination: {destName}</strong>
                </Tooltip>
              </Marker>
            )}

            {onTrip && nextJunction && (
              <Circle
                center={[nextJunction.lat, nextJunction.lon]}
                radius={200}
                color="var(--accent-orange)"
                fillColor="var(--accent-orange)"
                fillOpacity={0.15}
                weight={3}
              />
            )}

            {/* Passed Route (Faded) */}
            {passedPath.length > 0 && (
              <Polyline positions={passedPath} color="#888888" weight={5} opacity={0.4} />
            )}

            {/* Traffic Segmented Upcoming Route */}
            {trafficSegments.map((seg, i) => (
              <Polyline key={i} positions={seg.positions} color={seg.color} weight={6} opacity={0.9} />
            ))}

            {onTrip && (
              <Circle
                center={[destLat, destLon]}
                radius={150}
                color="var(--accent-green)"
                fillColor="var(--accent-green)"
                fillOpacity={0.12}
                weight={2}
              />
            )}
          </MapContainer>
        )}

        <div className="map-hud">
          {onTrip && (
            <button className="hamburger-btn" onClick={() => setIsMobileSidebarOpen(true)}>
              <Menu size={20} />
            </button>
          )}
          
          {onTrip && (
            <>
              <div className="hud-chip">
                <Radio size={12} color="var(--accent-red)" />
                <span>LIVE</span>
              </div>
              {!isConnected && (
                <div className="hud-chip" style={{ background: 'var(--accent-red)', color: 'white' }}>
                  <Activity size={12} />
                  <span>CONNECTION LOST</span>
                </div>
              )}
              <div className="hud-chip">
                <Clock size={12} />
                <span>ETA: {eta != null ? `${eta} min` : '-'}</span>
              </div>
              <div className="hud-chip" style={{ color: 'var(--accent-green)' }}>
                <Gauge size={12} />
                <span>{progress}%</span>
              </div>
            </>
          )}

          {/* DRIVER PROFILE AVATAR CHIP */}
          <div style={{ position: 'relative', zIndex: 1000 }}>
            <button
              onClick={() => setShowProfileCard(!showProfileCard)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: 'var(--bg-hud)',
                border: '1px solid var(--border-med)',
                borderRadius: 99,
                padding: '4px 12px 4px 5px',
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--text-primary)',
                cursor: 'pointer',
                backdropFilter: 'blur(12px)',
                boxShadow: 'var(--shadow-md)',
                transition: 'all 0.2s ease',
                height: 32,
                boxSizing: 'border-box'
              }}
              onMouseEnter={e => e.currentTarget.style.borderColor = 'var(--accent-blue)'}
              onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border-med)'}
            >
              {/* Avatar Icon */}
              <div style={{
                width: 22,
                height: 22,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, var(--accent-red), var(--accent-orange))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                color: 'white',
                fontSize: 11
              }}>
                {vehicleType === 'ambulance' ? 'A' : vehicleType === 'fire_truck' ? 'F' : 'P'}
              </div>
              <span>{vehicleId}</span>
            </button>

            {/* EXPANDED PROFILE POP-UP CARD */}
            {showProfileCard && (
              <div style={{
                position: 'absolute',
                top: 40,
                right: 0,
                width: 280,
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-med)',
                borderRadius: 'var(--radius-lg)',
                boxShadow: 'var(--shadow-xl)',
                backdropFilter: 'blur(16px)',
                padding: '16px 18px',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                zIndex: 1001,
                boxSizing: 'border-box',
                animation: 'slideInDown 0.2s ease-out'
              }}>
                {/* Header */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{
                    width: 38, height: 38, borderRadius: '50%',
                    background: 'rgba(255,59,59,0.1)',
                    border: '1.5px solid var(--accent-red)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontWeight: 900, color: 'var(--accent-red)', fontSize: 16
                  }}>
                    {vehicleType === 'ambulance' ? 'A' : vehicleType === 'fire_truck' ? 'F' : 'P'}
                  </div>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 14, color: 'var(--text-primary)' }}>{driverName}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Active Duty Driver</div>
                  </div>
                  <span className={`badge ${connected ? 'badge-green' : 'badge-gray'}`} style={{ marginLeft: 'auto', fontSize: 9 }}>
                    {connected ? 'ONLINE' : 'OFFLINE'}
                  </span>
                </div>

                <div className="divider" style={{ margin: '2px 0', borderBottom: '1px solid var(--border)' }} />

                {/* Details list */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Vehicle Callsign:</span>
                    <strong style={{ color: 'var(--text-primary)' }}>{vehicleId}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Vehicle Class:</span>
                    <strong style={{ color: 'var(--text-primary)', textTransform: 'capitalize' }}>{vehicleType.replace('_', ' ')}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Duty Status:</span>
                    <strong style={{ color: onTrip ? 'var(--accent-green)' : 'var(--accent-orange)' }}>
                      {onTrip ? 'Navigating Emergency Run' : 'Ready for Dispatch'}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-muted)' }}>GPS Satellite Lock:</span>
                    <strong style={{ color: 'var(--accent-blue)' }}>99.8% Sync (Active)</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-muted)' }}>System Diagnostics:</span>
                    <strong style={{ color: 'var(--accent-green)' }}>Healthy</strong>
                  </div>
                </div>

                {/* Close Button */}
                <button
                  className="btn btn-secondary w-full"
                  onClick={() => setShowProfileCard(false)}
                  style={{ padding: '8px', fontSize: 12, fontWeight: 700, marginTop: 4 }}
                >
                  Close Profile
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>

      <style>{`
        .driver-layout {
          display: flex;
          height: 100%;
          overflow: hidden;
        }
        .driver-sidebar {
          flex-shrink: 0;
          background: var(--bg-surface);
          overflow-y: auto;
          transition: width 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .driver-sidebar::-webkit-scrollbar {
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
        .sidebar-inner {
          padding: 16px;
        }
        .sidebar-hdr {
          display: flex;
          align-items: center;
          gap: 10px;
          padding-bottom: 14px;
          border-bottom: 1px solid var(--border);
          margin-bottom: 14px;
        }
        .err-box {
          display: flex;
          align-items: center;
          gap: 8px;
          background: rgba(255,59,59,0.1);
          border: 1px solid rgba(255,59,59,0.25);
          border-radius: var(--radius-md);
          padding: 10px 12px;
          font-size: 13px;
          color: var(--accent-red);
          margin-bottom: 12px;
        }
        .vehicle-badge-row {
          display: flex;
          align-items: center;
          gap: 12px;
          background: var(--bg-card);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          padding: 12px 14px;
          margin-bottom: 14px;
        }
        .vehicle-badge-icon {
          width: 34px;
          height: 34px;
          border-radius: 999px;
          background: linear-gradient(135deg, var(--accent-red), var(--accent-orange));
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 800;
        }
        .status-card,
        .intel-card,
        .route-info {
          background: var(--bg-card);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          padding: 14px;
          margin-bottom: 14px;
        }
        .status-row,
        .intel-row,
        .route-info-row {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 13px;
          color: var(--text-secondary);
        }
        .status-row + .status-row,
        .intel-row + .intel-row {
          margin-top: 8px;
        }
        .status-val,
        .intel-value {
          margin-left: auto;
          font-weight: 700;
          font-size: 14px;
          color: var(--text-primary);
          text-align: right;
        }
        .arrived-msg {
          display: flex;
          align-items: center;
          gap: 6px;
          margin-top: 10px;
          font-weight: 700;
          color: var(--accent-green);
          font-size: 14px;
        }
        .intel-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 10px;
        }
        .section-chip {
          font-size: 11px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          color: var(--text-muted);
        }
        .field-label {
          font-size: 11px;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          color: var(--text-muted);
          display: block;
          margin-bottom: 5px;
        }
        .coord-row {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 6px;
          margin-top: 6px;
        }
        .driver-map {
          flex: 1;
          position: relative;
          perspective: 1200px;
        }
        .map-hud {
          position: absolute;
          top: 14px;
          right: 14px;
          z-index: 999;
          display: flex;
          gap: 8px;
        }
        .hud-chip {
          display: flex;
          align-items: center;
          gap: 6px;
          background: var(--bg-hud);
          border: 1px solid var(--border-med);
          border-radius: 99px;
          padding: 6px 14px;
          font-size: 12px;
          font-weight: 600;
          backdrop-filter: blur(12px);
          color: var(--text-primary);
        }

        /* ── Mobile Responsive Overrides (max-width: 768px) ── */
        @media (max-width: 768px) {
          /* Layout adjustment when navigating on mobile */
          .driver-layout.trip-active {
            flex-direction: column !important;
          }
          
          /* CarPlay Navigation Bottom Drawer on Mobile */
          .driver-layout.trip-active .driver-sidebar {
            position: fixed !important;
            bottom: 0 !important;
            top: auto !important;
            left: 0 !important;
            right: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            height: 290px !important;
            transform: none !important;
            border-radius: 20px 20px 0 0 !important;
            border-top: 1px solid var(--border) !important;
            box-shadow: 0 -8px 24px rgba(0, 0, 0, 0.35) !important;
            z-index: 1000 !important;
          }
          
          .sidebar-inner {
            padding: 12px 14px 20px 14px !important;
          }
          
          /* Mobile Drawer Handle */
          .mobile-drawer-handle {
            display: block !important;
            width: 38px;
            height: 4px;
            background: var(--border-med);
            border-radius: 99px;
            margin: 12px auto 0 auto !important;
            opacity: 0.8;
          }

          /* Compact CarPlay Actions Group */
          .nav-actions-container {
            flex-direction: row !important;
            flex-wrap: wrap !important;
            gap: 6px !important;
            margin-top: 4px !important;
          }
          
          .nav-actions-container button {
            flex: 1 1 calc(50% - 3px) !important;
            min-height: 36px !important;
            padding: 8px !important;
            font-size: 11px !important;
          }
          
          .nav-actions-container button:last-child {
            flex: 1 1 100% !important; /* End Trip run button spans full width */
          }

          /* Align Search overlay beside the profile chip */
          .map-search-overlay {
            top: 10px !important;
            left: 10px !important;
            width: calc(100% - 62px) !important; /* precise clearance for 32px profile chip + margin */
            transform: none !important;
          }

          /* Profile Avatar & HUD Chip Layout */
          .map-hud {
            top: 10px !important;
            right: 10px !important;
            left: 10px !important; /* alignment */
            justify-content: flex-end;
            flex-wrap: wrap;
            gap: 4px !important;
            pointer-events: none;
          }
          .map-hud > * {
            pointer-events: auto; /* allow clicks on elements */
          }
          
          .map-hud button span {
            display: none !important; /* hide vehicle name text */
          }
          
          .map-hud button {
            width: 32px !important;
            height: 32px !important;
            padding: 0 !important;
            justify-content: center !important;
            border-radius: 50% !important;
          }

          /* Compact HUD Chips */
          .hud-chip {
            padding: 4px 8px !important;
            font-size: 10px !important;
            height: 24px !important;
          }

          /* Scaled Place Details Slide-Up Card */
          .place-info-card {
            bottom: 12px !important;
            left: 12px !important;
            width: calc(100% - 24px) !important;
            max-width: none !important;
            padding: 14px !important;
            border-radius: var(--radius-md) !important;
            gap: 8px !important;
          }
        }

      `}</style>
      <ToastContainer />
    </>
  )
}

function Section({ title, rightAccessory, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div style={{ marginBottom: 14, background: 'var(--bg-card)', padding: 12, borderRadius: 12, border: '1px solid var(--border)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button 
          onClick={() => setOpen(!open)}
          style={{ 
            display: 'flex', alignItems: 'center', gap: 6,
            background: 'none', border: 'none', padding: 0, cursor: 'pointer',
            fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-muted)' 
          }}
        >
          <ChevronRight size={14} style={{ transform: open ? 'rotate(90deg)' : 'none', transition: '0.2s' }} />
          {title}
        </button>
        {rightAccessory && <div>{rightAccessory}</div>}
      </div>
      {open && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 12, animation: 'fadeIn 0.2s ease' }}>
          {children}
        </div>
      )}
    </div>
  )
}

function QuickPick({ locations, onPick, label }) {
  const [open, setOpen] = useState(false)

  return (
    <div style={{ marginTop: 6 }}>
      <button className="btn btn-ghost btn-sm" onClick={() => setOpen((value) => !value)} style={{ width: '100%', justifyContent: 'space-between' }}>
        <span>{label}</span>
        <ChevronRight size={13} style={{ transform: open ? 'rotate(90deg)' : 'none', transition: '200ms' }} />
      </button>
      {open && (
        <div className="quick-list anim-slide-up">
          {locations.map((location) => (
            <button key={location.name} className="quick-item" onClick={() => { onPick(location); setOpen(false) }}>
              <MapPin size={12} color="var(--accent-red)" />
              {location.name}
            </button>
          ))}
        </div>
      )}
      <style>{`
        .quick-list {
          background: var(--bg-card);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          padding: 4px;
          margin-top: 4px;
          max-height: 160px;
          overflow-y: auto;
        }
        .quick-item {
          display: flex;
          align-items: center;
          gap: 7px;
          width: 100%;
          padding: 7px 10px;
          background: none;
          border: none;
          border-radius: 6px;
          color: var(--text-secondary);
          font: inherit;
          font-size: 12px;
          cursor: pointer;
          transition: background 150ms;
          text-align: left;
        }
        .quick-item:hover {
          background: var(--bg-hover);
          color: var(--text-primary);
        }
      `}</style>
    </div>
  )
}
