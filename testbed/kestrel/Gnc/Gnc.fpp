@ Guidance, navigation and control
module Gnc {

  # ----------------------------------------------------------------------
  # Port types
  # ----------------------------------------------------------------------

  @ Raw inertial sample
  port ImuSample(gyroX: F32, gyroY: F32, gyroZ: F32, accelX: F32, accelY: F32, accelZ: F32)

  @ Generic three-axis vector in the body frame
  port Vector3(x: F64, y: F64, z: F64)

  @ Attitude quaternion from a sensor
  port Quaternion(q0: F64, q1: F64, q2: F64, q3: F64, valid: bool)

  @ Estimated attitude and body rates
  port AttitudeState(q0: F64, q1: F64, q2: F64, q3: F64, rateX: F32, rateY: F32, rateZ: F32, converged: bool)

  @ GPS position and velocity fix
  port GpsFix(posX: F64, posY: F64, posZ: F64, velX: F64, velY: F64, velZ: F64, numSats: U8)

  @ Propagated orbit state
  port OrbitState(posX: F64, posY: F64, posZ: F64, velX: F64, velY: F64, velZ: F64, inEclipse: bool)

  @ Commanded attitude target
  port AttitudeTarget(q0: F64, q1: F64, q2: F64, q3: F64, slewRate: F32)

  @ Torque command for one reaction wheel
  port TorqueCmd(torqueNm: F32)

  @ Dipole command for one magnetorquer axis
  port DipoleCmd(dipoleAm2: F32)

  @ Measured wheel speed
  port WheelSpeed(rpm: F32)

  @ Momentum to dump through the magnetorquers
  port MomentumDump(x: F32, y: F32, z: F32)

  # ----------------------------------------------------------------------
  # Sensors
  # ----------------------------------------------------------------------

  @ Driver for the MEMS inertial measurement unit on the sensor SPI bus
  passive component ImuDriver {
    include "../Common/StdPorts.fppi"
    @ Rate group input
    sync input port schedIn: Svc.Sched
    @ SPI transfer to the IMU
    output port spiOut: Drv.SpiWriteRead
    @ Inertial sample to the estimator
    output port imuOut: Gnc.ImuSample
    @ Fault report
    output port faultOut: Fsw.FaultReport
    @ Number of samples taken
    telemetry SampleCount: U32
    @ IMU read failed
    event ReadFailed(status: U32) severity warning high format "IMU read failed with status {}"
    @ Reset the IMU
    sync command RESET
  }

  @ Three-axis magnetometer on the sensor I2C bus
  passive component Magnetometer {
    include "../Common/StdPorts.fppi"
    sync input port schedIn: Svc.Sched
    output port i2cOut: Drv.I2cWriteRead
    @ Magnetic field vector
    output port fieldOut: [2] Gnc.Vector3
  }

  @ Coarse sun sensor array on the sensor I2C bus
  passive component SunSensor {
    include "../Common/StdPorts.fppi"
    sync input port schedIn: Svc.Sched
    output port i2cOut: Drv.I2cWriteRead
    @ Sun vector in the body frame
    output port sunOut: Gnc.Vector3
  }

  @ Star tracker providing an inertial attitude fix
  active component StarTracker {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port schedIn: Svc.Sched drop
    output port spiOut: Drv.SpiWriteRead
    @ Inertial attitude solution
    output port attitudeOut: Gnc.Quaternion
    output port faultOut: Fsw.FaultReport
    @ Mode from the mode manager (tracker is off in safe mode)
    async input port modeIn: Fsw.ModeChange
    @ Number of stars in the last solution
    telemetry StarsTracked: U8
    @ Lost lock
    event LostLock severity warning low format "Star tracker lost lock"
    @ Take a full-frame diagnostic image
    async command CAPTURE_DIAGNOSTIC
  }

  @ GPS receiver
  active component GpsReceiver {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port schedIn: Svc.Sched drop
    output port i2cOut: Drv.I2cWriteRead
    @ Position and velocity fix
    output port fixOut: Gnc.GpsFix
  }

  # ----------------------------------------------------------------------
  # Estimation and guidance
  # ----------------------------------------------------------------------

  @ Attitude estimator (multiplicative EKF)
  active component AttitudeEstimator {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    include "../Common/PrmPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port imuIn: Gnc.ImuSample
    async input port fieldIn: Gnc.Vector3
    async input port sunIn: Gnc.Vector3
    async input port starIn: Gnc.Quaternion
    @ Orbit state for the field and sun models
    async input port orbitIn: Gnc.OrbitState
    @ Estimated attitude
    output port attitudeOut: [4] Gnc.AttitudeState
    output port faultOut: Fsw.FaultReport
    @ Filter process noise
    param PROCESS_NOISE: F32 default 0.001
    @ Filter converged flag
    telemetry Converged: bool
    @ Filter diverged
    event Diverged severity warning high format "Attitude filter diverged"
    @ Reinitialise the filter
    async command REINIT
  }

  @ Orbit propagator fed by GPS fixes
  queued component OrbitPropagator {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    sync input port schedIn: Svc.Sched
    async input port fixIn: Gnc.GpsFix
    @ Propagated orbit
    output port orbitOut: [4] Gnc.OrbitState
    @ Upload a two-line element set
    async command LOAD_TLE(line1: string size 70, line2: string size 70)
  }

  @ Selects the attitude target for the current mission mode
  active component GuidanceManager {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port attitudeIn: Gnc.AttitudeState
    async input port orbitIn: Gnc.OrbitState
    @ Mission mode from the mode manager
    async input port modeIn: Fsw.ModeChange
    @ Attitude target for the controller
    output port targetOut: Gnc.AttitudeTarget
    @ Point at a ground target
    async command POINT_AT(latDeg: F64, lonDeg: F64)
    @ Current guidance mode
    telemetry GuidanceMode: U8
  }

  # ----------------------------------------------------------------------
  # Control and actuators
  # ----------------------------------------------------------------------

  @ Attitude controller driving wheels and magnetorquers
  active component AttitudeController {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    include "../Common/PrmPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port attitudeIn: Gnc.AttitudeState
    async input port targetIn: Gnc.AttitudeTarget
    async input port momentumDumpIn: Gnc.MomentumDump
    @ Torque commands, one per wheel
    output port torqueOut: [4] Gnc.TorqueCmd
    @ Dipole commands, one per axis
    output port dipoleOut: [3] Gnc.DipoleCmd
    output port faultOut: Fsw.FaultReport
    @ Proportional gain
    param KP: F32 default 0.8
    @ Derivative gain
    param KD: F32 default 0.15
    @ Pointing error magnitude
    telemetry PointingErrorDeg: F32
    @ Pointing error above limit
    event PointingErrorHigh(errDeg: F32) severity warning low format "Pointing error {} deg"
    @ Enable or disable closed-loop control
    async command SET_ENABLED(enabled: bool)
  }

  @ One reaction wheel assembly
  passive component ReactionWheel {
    include "../Common/StdPorts.fppi"
    @ Torque command
    sync input port torqueIn: Gnc.TorqueCmd
    output port i2cOut: Drv.I2cWriteRead
    @ Measured speed
    output port speedOut: Gnc.WheelSpeed
    output port faultOut: Fsw.FaultReport
    @ Wheel speed
    telemetry SpeedRpm: F32
    @ Wheel speed saturated
    event Saturated severity warning high format "Reaction wheel saturated"
  }

  @ Three-axis magnetorquer driver
  passive component MagnetorquerDriver {
    include "../Common/StdPorts.fppi"
    @ Dipole command per axis
    sync input port dipoleIn: [3] Gnc.DipoleCmd
    output port i2cOut: Drv.I2c
  }

  @ Wheel momentum management
  queued component MomentumManager {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    sync input port schedIn: Svc.Sched
    async input port speedIn: [4] Gnc.WheelSpeed
    async input port fieldIn: Gnc.Vector3
    @ Momentum to dump
    output port momentumDumpOut: Gnc.MomentumDump
    @ Total stored momentum
    telemetry StoredMomentum: F32
  }

}
