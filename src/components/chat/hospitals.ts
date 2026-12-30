// Hospitals in Nepal with a dermatology (skin) department or dermatologist, checked against published
// sources in December 2026 (hospital websites, Wikipedia, and journal articles naming each hospital's
// Department of Dermatology). Phone numbers are left out because they change often; the map links
// always open the current listing.
//
// Coordinates are only used to put the list in order of distance. Where a hospital's own coordinates
// were not published, the coordinates of its town or neighbourhood are used (marked approx: true), so
// distances are straight-line and approximate.

export interface Hospital {
  name: string;
  area: string;
  lat: number;
  lng: number;
  approx?: boolean;
  note?: string;
}

export const HOSPITALS: Hospital[] = [
  // Kathmandu valley
  { name: 'DI Skin Hospital & Referral Center', area: 'Golfutar, Budhanilkantha, Kathmandu', lat: 27.767, lng: 85.367, approx: true, note: 'Dedicated skin hospital' },
  { name: 'Tribhuvan University Teaching Hospital', area: 'Maharajgunj, Kathmandu', lat: 27.71, lng: 85.32, approx: true, note: 'Department of Dermatology (Institute of Medicine)' },
  { name: 'Bir Hospital (National Academy of Medical Sciences)', area: 'Mahaboudha, Kathmandu', lat: 27.705053, lng: 85.313608, note: 'Department of Dermatology and Venereology' },
  { name: 'Civil Service Hospital', area: 'Minbhawan, Kathmandu', lat: 27.71, lng: 85.32, approx: true, note: 'Department of Dermatology' },
  { name: 'Kathmandu Medical College Teaching Hospital', area: 'Sinamangal, Kathmandu', lat: 27.71, lng: 85.32, approx: true, note: 'Department of Dermatology and Venereology' },
  { name: 'Nepal Medical College Teaching Hospital', area: 'Attarkhel, Jorpati, Kathmandu', lat: 27.73333, lng: 85.38333, approx: true, note: 'Department of Dermatology and Venereology' },
  { name: 'Shree Birendra Hospital (Nepalese Army Institute of Health Sciences)', area: 'Chhauni, Kathmandu', lat: 27.71, lng: 85.32, approx: true, note: 'Department of Dermatology' },
  { name: 'Nepal Police Hospital', area: 'Maharajgunj, Kathmandu', lat: 27.71, lng: 85.32, approx: true, note: 'Dermatology and Venereology department' },
  { name: 'Patan Hospital (Patan Academy of Health Sciences)', area: 'Lagankhel, Lalitpur', lat: 27.66845, lng: 85.320551, note: 'Dermatology services' },
  { name: 'Nepal Mediciti Hospital', area: 'Bhaisepati, Lalitpur', lat: 27.67639, lng: 85.31667, approx: true, note: 'Dermato-Venereology & Cosmetology department' },
  { name: 'Alka Hospital', area: 'Jawalakhel, Lalitpur', lat: 27.67639, lng: 85.31667, approx: true, note: 'Dermatology clinic inside the hospital' },
  { name: 'Anandaban Hospital', area: 'Tika Bhairab, Lele, Lalitpur', lat: 27.67639, lng: 85.31667, approx: true, note: 'Dermatology outpatient services' },
  { name: 'Kathmandu Medical College Teaching Hospital (Duwakot)', area: 'Duwakot, Bhaktapur', lat: 27.67222, lng: 85.42778, approx: true, note: 'Dermatology outpatient department' },
  { name: 'Dhulikhel Hospital (Kathmandu University Hospital)', area: 'Dhulikhel, Kavrepalanchok', lat: 27.616778, lng: 85.547083, note: 'Department of Dermatology' },
  // Gandaki
  { name: 'Manipal Teaching Hospital', area: 'Phulbari, Pokhara', lat: 28.20833, lng: 83.98889, approx: true, note: 'Department of Dermatology' },
  { name: 'Gandaki Medical College Teaching Hospital', area: 'Pokhara', lat: 28.20833, lng: 83.98889, approx: true, note: 'Department of Dermatology and Venereology' },
  { name: 'Fishtail Hospital', area: 'Pokhara', lat: 28.20833, lng: 83.98889, approx: true, note: 'Consultant dermatologist' },
  // Bagmati (Chitwan) and Madhesh
  { name: 'Chitwan Medical College Teaching Hospital', area: 'Bharatpur-10, Chitwan', lat: 27.683, lng: 84.433, approx: true, note: 'Department of Dermatology, Venereology and Leprology' },
  { name: 'College of Medical Sciences Teaching Hospital', area: 'Bharatpur, Chitwan', lat: 27.683, lng: 84.433, approx: true, note: 'Department of Dermatology' },
  { name: 'National Medical College Teaching Hospital', area: 'Birgunj, Parsa', lat: 27.0, lng: 84.867, approx: true, note: 'Department of Dermatology' },
  // Koshi
  { name: 'B.P. Koirala Institute of Health Sciences', area: 'Dharan, Sunsari', lat: 26.808291, lng: 87.26655, note: 'Department of Dermatology, Venereology and Leprology' },
  { name: 'Nobel Medical College Teaching Hospital', area: 'Kanchanbari, Biratnagar', lat: 26.45417, lng: 87.27972, approx: true, note: 'Dermatology department' },
  { name: 'Birat Medical College Teaching Hospital', area: 'Tankisinuwari, Biratnagar', lat: 26.45417, lng: 87.27972, approx: true, note: 'Department of Dermatology, Venereology and Leprology' },
  // Lumbini
  { name: 'Universal College of Medical Sciences Teaching Hospital', area: 'Bhairahawa, Rupandehi', lat: 27.5, lng: 83.45, approx: true, note: 'Department of Dermatology' },
  { name: 'Lumbini Medical College Teaching Hospital', area: 'Palpa', lat: 27.86667, lng: 83.55, approx: true, note: 'Department of Dermatology and Venereology' },
  { name: 'Rapti Academy of Health Sciences', area: 'Ghorahi, Dang', lat: 28.03944, lng: 82.48583, approx: true, note: 'Department of Dermatology' },
  { name: 'Nepalgunj Medical College Teaching Hospital', area: 'Kohalpur, Banke', lat: 28.19861, lng: 81.69111, approx: true, note: 'Department of Dermatology, Venereology and Leprology' },
  // Karnali and Sudurpashchim
  { name: 'Karnali Province Hospital', area: 'Birendranagar, Surkhet', lat: 28.6, lng: 81.633, approx: true, note: 'Consultant dermatologist' },
  { name: 'Maya Metro Hospital', area: 'Dhangadhi, Kailali', lat: 28.71361, lng: 80.56917, approx: true, note: 'Consultant dermatologist' },
];

/** Towns people can pick when they don't want to share their location. */
export const CITIES: { name: string; lat: number; lng: number }[] = [
  { name: 'Kathmandu', lat: 27.71, lng: 85.32 },
  { name: 'Lalitpur', lat: 27.67639, lng: 85.31667 },
  { name: 'Bhaktapur', lat: 27.67222, lng: 85.42778 },
  { name: 'Pokhara', lat: 28.20833, lng: 83.98889 },
  { name: 'Bharatpur (Chitwan)', lat: 27.683, lng: 84.433 },
  { name: 'Biratnagar', lat: 26.45417, lng: 87.27972 },
  { name: 'Dharan', lat: 26.81667, lng: 87.28333 },
  { name: 'Birgunj', lat: 27.0, lng: 84.867 },
  { name: 'Bhairahawa', lat: 27.5, lng: 83.45 },
  { name: 'Nepalgunj / Kohalpur', lat: 28.19861, lng: 81.69111 },
  { name: 'Surkhet', lat: 28.6, lng: 81.633 },
  { name: 'Dhangadhi', lat: 28.71361, lng: 80.56917 },
];

export interface HospitalHit extends Hospital {
  km: number;
  mapUrl: string;
  directionsUrl: string;
}

const toRad = (d: number) => (d * Math.PI) / 180;

/** Straight-line distance in km (haversine). */
export const distanceKm = (aLat: number, aLng: number, bLat: number, bLng: number) => {
  const R = 6371;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

export const nearestHospitals = (lat: number, lng: number, count = 4): HospitalHit[] =>
  HOSPITALS.map((h) => {
    const query = encodeURIComponent(`${h.name}, ${h.area}, Nepal`);
    return {
      ...h,
      km: distanceKm(lat, lng, h.lat, h.lng),
      mapUrl: `https://www.google.com/maps/search/?api=1&query=${query}`,
      directionsUrl: `https://www.google.com/maps/dir/?api=1&origin=${lat},${lng}&destination=${query}`,
    };
  })
    .sort((a, b) => a.km - b.km)
    .slice(0, count);

/** Google Maps search for skin specialists around a point, for anything not in the list above. */
export const mapsSearchNear = (lat: number, lng: number) =>
  `https://www.google.com/maps/search/dermatologist/@${lat},${lng},13z`;
