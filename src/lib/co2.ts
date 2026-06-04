/**
 * CO2 saved by riding instead of driving an average passenger car.
 * ~0.17 kg CO2/km reflects real-world average car emissions the rider avoided.
 */
export const CO2_KG_PER_KM = 0.17; // easy to tune

/** Estimated CO2 saved (in kg) for a ride of the given distance in meters. */
export function estimateCo2SavedKg(distanceMeters: number): number {
  return (distanceMeters / 1000) * CO2_KG_PER_KM;
}

/** Human-readable CO2 saved: "Xg" under 1 kg, otherwise "X.X kg". */
export function formatCo2Saved(distanceMeters: number): string {
  const kg = estimateCo2SavedKg(distanceMeters);
  if (kg < 1) return `${Math.round(kg * 1000)} g`;
  return `${kg.toFixed(1)} kg`;
}
