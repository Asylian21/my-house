import { buffer, catchmentM2, gardenTank, roomForRain, runs, stormEnvelope } from "./rainwater-site";

// The 8.5 m³ designation belongs to the original IO 01 proposal. The nominal
// diameter is an envelope. Treating it as a clear cylinder gives an optimistic
// illustration until a tank supplier confirms net volumes at these levels.
const intake = runs.find(r => r.kind === "irrigation")!.points[0][2];
const floor = gardenTank.top - gardenTank.height;
const cylinder = (hMm: number) => Math.PI * gardenTank.radius ** 2 * hMm / 1e9;
export const storageAtOutletM3 = cylinder(gardenTank.spill - floor);
export const irrigationCapacityM3 = Math.min(gardenTank.volume, cylinder(gardenTank.spill - intake));

// Sensitivity check only. No credit for hidden infiltration, a dry tank or
// a free outfall. Compare the same project rainfall series with and without lift.
export const exampleRateLps = .04;
export const withLift = stormEnvelope(exampleRateLps);
export const noLift = stormEnvelope(0);
export const drainHours = buffer.reserve * 1000 / exampleRateLps / 3600;
export const peakShortfallM3 = Math.max(0, noLift.stored - buffer.reserve);

// V1 goes directly to RN, even if AN is completely empty. Use the same
// IO 01 driveway assumption as the duration envelope, only in the outage case.
export function rainBalance(depthMm: number, storedPercent: number, outage: boolean) {
  const rain = outage ? noLift.rain : depthMm;
  const roofM3 = rain * catchmentM2 / 1000;
  const driveM3 = outage ? noLift.incoming - roofM3 : 0;
  const availableM3 = irrigationCapacityM3 * (1 - storedPercent / 100);
  const toBufferM3 = roomForRain(rain, availableM3) + driveM3;
  return { roofM3, driveM3, availableM3, toBufferM3, remainingM3: buffer.reserve - toBufferM3 };
}
