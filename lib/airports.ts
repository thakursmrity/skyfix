// Major airports: [latitude, longitude, city, region]. "eu" covers EU261 and UK261 countries, Switzerland included.
export type Airport = { code: string; lat: number; lon: number; city: string; eu: boolean };

const RAW: Record<string, [number, number, string, 0 | 1]> = {
  DEL: [28.56, 77.1, "Delhi", 0], BOM: [19.09, 72.87, "Mumbai", 0], BLR: [13.2, 77.71, "Bengaluru", 0],
  MAA: [12.99, 80.17, "Chennai", 0], HYD: [17.23, 78.43, "Hyderabad", 0], CCU: [22.65, 88.45, "Kolkata", 0],
  ATQ: [31.71, 74.8, "Amritsar", 0], IXC: [30.67, 76.79, "Chandigarh", 0], GOI: [15.38, 73.83, "Goa", 0],
  DXB: [25.25, 55.36, "Dubai", 0], AUH: [24.44, 54.65, "Abu Dhabi", 0], DOH: [25.27, 51.61, "Doha", 0],
  SIN: [1.36, 103.99, "Singapore", 0], BKK: [13.69, 100.75, "Bangkok", 0], KUL: [2.74, 101.7, "Kuala Lumpur", 0],
  HKG: [22.31, 113.92, "Hong Kong", 0], NRT: [35.77, 140.39, "Tokyo", 0], HND: [35.55, 139.78, "Tokyo", 0],
  ICN: [37.46, 126.44, "Seoul", 0], PEK: [40.08, 116.58, "Beijing", 0], PVG: [31.14, 121.81, "Shanghai", 0],
  SYD: [-33.95, 151.18, "Sydney", 0], MEL: [-37.67, 144.84, "Melbourne", 0], AKL: [-37.01, 174.79, "Auckland", 0],
  LHR: [51.47, -0.45, "London", 1], LGW: [51.15, -0.19, "London", 1], EDI: [55.95, -3.37, "Edinburgh", 1],
  MAN: [53.35, -2.27, "Manchester", 1], DUB: [53.42, -6.27, "Dublin", 1], CDG: [49.01, 2.55, "Paris", 1],
  AMS: [52.31, 4.76, "Amsterdam", 1], FRA: [50.04, 8.56, "Frankfurt", 1], MUC: [48.35, 11.79, "Munich", 1],
  MAD: [40.47, -3.56, "Madrid", 1], BCN: [41.3, 2.08, "Barcelona", 1], FCO: [41.8, 12.25, "Rome", 1],
  MXP: [45.63, 8.72, "Milan", 1], VIE: [48.11, 16.57, "Vienna", 1], CPH: [55.62, 12.66, "Copenhagen", 1],
  ARN: [59.65, 17.92, "Stockholm", 1], HEL: [60.32, 24.96, "Helsinki", 1], LIS: [38.77, -9.13, "Lisbon", 1],
  ATH: [37.94, 23.94, "Athens", 1], WAW: [52.17, 20.97, "Warsaw", 1], ZRH: [47.46, 8.55, "Zurich", 1],
  IST: [41.26, 28.74, "Istanbul", 0], CAI: [30.12, 31.41, "Cairo", 0], JNB: [-26.14, 28.25, "Johannesburg", 0],
  NBO: [-1.32, 36.93, "Nairobi", 0], JFK: [40.64, -73.78, "New York", 0], EWR: [40.69, -74.17, "Newark", 0],
  BOS: [42.37, -71.01, "Boston", 0], ORD: [41.97, -87.9, "Chicago", 0], SFO: [37.62, -122.38, "San Francisco", 0],
  LAX: [33.94, -118.41, "Los Angeles", 0], SEA: [47.45, -122.31, "Seattle", 0], MIA: [25.8, -80.29, "Miami", 0],
  YYZ: [43.68, -79.63, "Toronto", 0], YVR: [49.19, -123.18, "Vancouver", 0], GRU: [-23.44, -46.47, "Sao Paulo", 0],
  MEX: [19.44, -99.07, "Mexico City", 0],
};

export function airport(code?: string): Airport | null {
  const key = (code ?? "").trim().toUpperCase();
  const a = RAW[key];
  return a ? { code: key, lat: a[0], lon: a[1], city: a[2], eu: a[3] === 1 } : null;
}

export function distanceKm(a: Airport, b: Airport): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(h)));
}

/** Quick guess of the route from the message, so the map can show before the agent answers. */
export function guessRoute(text: string): { from?: string; to?: string } {
  const codes = [...text.matchAll(/\(([A-Z]{3})\)|\b([A-Z]{3})(?= to [A-Z]{3}\b)|(?<=\b[A-Z]{3} to )([A-Z]{3})\b/g)]
    .map((m) => m[1] ?? m[2] ?? m[3])
    .filter((c) => airport(c));
  return { from: codes[0], to: codes.find((c) => c !== codes[0]) };
}
