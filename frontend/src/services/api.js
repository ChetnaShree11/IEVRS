import axios from 'axios'
import { API_BASE_URL } from './config'

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
})

// Vehicles
export const listVehicles = () => api.get('/vehicles')
export const getVehicle = (id) => api.get(`/vehicles/${id}`)
export const getVehicleClearance = (id) => api.get(`/vehicles/${id}/clearance`)
export const deleteVehicle = (id) => api.delete(`/vehicles/${id}`)

export const startTrip = (vehicleId, tripData) =>
  api.post(`/vehicles/${vehicleId}/trip`, tripData)

export const updateLocation = (vehicleId, locData) =>
  api.post(`/vehicles/${vehicleId}/location`, locData)

export const endTrip = (vehicleId) =>
  api.post(`/vehicles/${vehicleId}/end-trip`)

export const cancelTrip = (vehicleId) =>
  api.post(`/vehicles/${vehicleId}/cancel-trip`)

export const requestAssistance = (vehicleId, payload) =>
  api.post(`/vehicles/${vehicleId}/assistance`, payload)

export const acknowledgeAssistance = (vehicleId) =>
  api.post(`/vehicles/${vehicleId}/acknowledge-assistance`)

export const pingVehicle = (vehicleId) =>
  api.post(`/vehicles/${vehicleId}/ping`)

export const requestVehicleLocation = (vehicleId) =>
  api.post(`/vehicles/${vehicleId}/request-location`)

// Routing
export const getRoute = (originLat, originLon, destLat, destLon) =>
  api.get('/route', {
    params: {
      origin_lat: originLat,
      origin_lon: originLon,
      dest_lat: destLat,
      dest_lon: destLon,
    },
  })

// Stats
export const getStats = () => api.get('/stats')

// Events
export const getEvents = () => api.get('/events')
export const createEvent = (eventData) => api.post('/events', eventData)
export const deleteEvent = (eventId) => api.delete(`/events/${eventId}`)
export const clearAllEvents = () => api.delete('/events')

export default api
