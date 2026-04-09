export interface UserProfile {
  uid: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  createdAt: any;
  role?: string;
}

export interface TripPoint {
  lat: number;
  lng: number;
  timestamp: number;
}

export interface Trip {
  id?: string;
  userId: string;
  startTime: any;
  endTime?: any;
  distance: number;
  avgSpeed: number;
  maxSpeed: number;
  path: TripPoint[];
}

export interface ScooterData {
  speed: number;
  battery: number;
  connected: boolean;
  deviceName?: string;
}
