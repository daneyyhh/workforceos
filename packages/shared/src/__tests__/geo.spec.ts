import { isWithinGeofence, haversineDistanceMeters } from '../utils/geo';

describe('Shared Geo Haversine Utilities', () => {
  it('computes distance between two Bengaluru coordinates and checks geofence radius', () => {
    const hqLat = 12.9718915;
    const hqLon = 77.6411545;
    const samePoint = haversineDistanceMeters(hqLat, hqLon, hqLat, hqLon);
    expect(samePoint).toBe(0);

    const nearby = isWithinGeofence(12.9722, 77.6413, hqLat, hqLon, 150);
    expect(nearby.within).toBe(true);

    const farAway = isWithinGeofence(12.985, 77.66, hqLat, hqLon, 150);
    expect(farAway.within).toBe(false);
    expect(farAway.distanceMeters).toBeGreaterThan(1000);
  });
});
