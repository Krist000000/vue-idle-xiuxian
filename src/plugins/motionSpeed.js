export const MOTION_SPEED = 0.5

// Convert animation time to real time. Gameplay timers use their own clock.
export const motionDuration = milliseconds => milliseconds / MOTION_SPEED
