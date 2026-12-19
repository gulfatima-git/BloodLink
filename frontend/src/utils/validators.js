import { isBloodGroup } from '@/constants/bloodGroups'
import { CONTACT_PREFERENCES } from '@/constants/contactPreference'
import { isUrgency } from '@/constants/urgency'

export function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim())
}

export function isPhone(value) {
  const compact = String(value || '').replace(/[\s-]/g, '')
  return /^(\+92|0)3\d{9}$/.test(compact)
}

export function isStrongPassword(value) {
  return typeof value === 'string' && value.length >= 8 && /[A-Za-z]/.test(value) && /\d/.test(value)
}

export function isGeoPoint(location) {
  if (!location || location.type !== 'Point' || !Array.isArray(location.coordinates)) return false
  const [longitude, latitude] = location.coordinates
  return (
    Number.isFinite(longitude) &&
    Number.isFinite(latitude) &&
    longitude >= -180 &&
    longitude <= 180 &&
    latitude >= -90 &&
    latitude <= 90
  )
}

export function validateDonorRegistration(input) {
  const errors = {}
  if (!input.fullName || input.fullName.trim().length < 3) errors.fullName = 'Enter your full name.'
  if (!isEmail(input.email)) errors.email = 'Enter a valid email address.'
  if (!isStrongPassword(input.password)) {
    errors.password = 'Use at least 8 characters, including a letter and a number.'
  }
  if (input.password !== input.confirmPassword) errors.confirmPassword = 'Passwords do not match.'
  if (!isPhone(input.phone)) errors.phone = 'Use a Pakistani mobile number, such as 03001234567.'
  if (!isBloodGroup(input.bloodGroup)) errors.bloodGroup = 'Select a blood group.'
  if (!input.city) errors.city = 'Select a city.'
  if (!input.area) errors.area = 'Select an approximate area.'
  if (!CONTACT_PREFERENCES.some((item) => item.value === input.contactPreference)) {
    errors.contactPreference = 'Select how hospitals may contact you.'
  }
  return errors
}

export function validateHospitalRegistration(input) {
  const errors = {}
  if (!input.fullName || input.fullName.trim().length < 3) errors.fullName = 'Enter the staff member’s name.'
  if (!input.hospitalName || input.hospitalName.trim().length < 3) {
    errors.hospitalName = 'Enter the hospital name.'
  }
  if (!isEmail(input.email)) errors.email = 'Enter a valid email address.'
  if (!isStrongPassword(input.password)) {
    errors.password = 'Use at least 8 characters, including a letter and a number.'
  }
  if (input.password !== input.confirmPassword) errors.confirmPassword = 'Passwords do not match.'
  if (!isPhone(input.phone)) errors.phone = 'Use a Pakistani mobile number, such as 03001234567.'
  if (!input.licenseNumber || input.licenseNumber.trim().length < 4) {
    errors.licenseNumber = 'Enter the hospital licence or registration number.'
  }
  if (!input.address || input.address.trim().length < 6) errors.address = 'Enter the hospital address.'
  if (!input.city) errors.city = 'Select a city.'
  if (!input.area) errors.area = 'Select an approximate area.'
  return errors
}

export function validateLogin(input) {
  const errors = {}
  if (!isEmail(input.email)) errors.email = 'Enter the email you registered with.'
  if (!input.password) errors.password = 'Enter your password.'
  return errors
}

export function validateDonorProfile(input) {
  const errors = {}
  if (!input.fullName || input.fullName.trim().length < 3) errors.fullName = 'Enter your full name.'
  if (!isPhone(input.phone)) errors.phone = 'Use a Pakistani mobile number, such as 03001234567.'
  if (!isBloodGroup(input.bloodGroup)) errors.bloodGroup = 'Select a blood group.'
  if (!input.city) errors.city = 'Select a city.'
  if (!input.area) errors.area = 'Select an approximate area.'
  if (!isGeoPoint(input.location)) errors.location = 'Choose an area so an approximate location can be saved.'
  if (!CONTACT_PREFERENCES.some((item) => item.value === input.contactPreference)) {
    errors.contactPreference = 'Select a contact preference.'
  }
  return errors
}

export function validateHospitalProfile(input) {
  const errors = {}
  if (!input.fullName || input.fullName.trim().length < 3) errors.fullName = 'Enter the contact name.'
  if (!input.hospitalName || input.hospitalName.trim().length < 3) errors.hospitalName = 'Enter the hospital name.'
  if (!isPhone(input.phone)) errors.phone = 'Use a Pakistani phone number, such as 03001234567.'
  if (!input.address || input.address.trim().length < 6) errors.address = 'Enter the hospital address.'
  if (!input.city) errors.city = 'Select a city.'
  if (!input.area) errors.area = 'Select an approximate area.'
  if (!isGeoPoint(input.location)) errors.location = 'Choose an area so the hospital location can be saved.'
  if (!input.licenseNumber || input.licenseNumber.trim().length < 4) {
    errors.licenseNumber = 'Enter the licence or registration number.'
  }
  return errors
}

export function validateBloodRequest(input, { publishing }) {
  const errors = {}
  if (!isBloodGroup(input.bloodGroup)) errors.bloodGroup = 'Select a blood group.'
  const units = Number(input.units)
  if (!Number.isInteger(units) || units <= 0 || units > 20) {
    errors.units = 'Enter a whole number of units from 1 to 20.'
  }
  if (!isUrgency(input.urgency)) errors.urgency = 'Select an urgency level.'
  if (!input.city) errors.city = 'Select a city.'
  if (!input.area) errors.area = 'Select the request area.'
  if (!isGeoPoint(input.location)) errors.location = 'A GeoJSON location is required.'
  if (!input.expiresAt) {
    errors.expiresAt = 'Choose an expiry date and time.'
  } else {
    const expiry = new Date(input.expiresAt)
    if (Number.isNaN(expiry.getTime())) {
      errors.expiresAt = 'Enter a valid expiry date.'
    } else if (publishing && expiry.getTime() <= Date.now()) {
      errors.expiresAt = 'Expiry must be in the future before a request can be published.'
    } else if (expiry.getTime() > Date.now() + 30 * 24 * 60 * 60 * 1000) {
      errors.expiresAt = 'Keep the deadline within 30 days. This limit is a provisional form rule.'
    }
  }
  if (input.notes && input.notes.length > 300) {
    errors.notes = 'Keep the note under 300 characters. Do not enter a real patient name or medical record.'
  }
  return errors
}

export function validateBloodRequestEdit(input) {
  const errors = {}
  if ('units' in input && (!Number.isInteger(input.units) || input.units < 1 || input.units > 100)) {
    errors.units = 'Enter a whole number of units from 1 to 100.'
  }
  if ('urgency' in input && !isUrgency(input.urgency)) errors.urgency = 'Select an urgency level.'
  if ('expiresAt' in input && !(Date.parse(input.expiresAt) > Date.now())) {
    errors.expiresAt = 'Enter an expiry date and time in the future.'
  }
  return errors
}
