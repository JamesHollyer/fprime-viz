@ Navigation: sensors, terrain-relative navigation, hazard detection and the navigation filter
module Nav {

  @ Raw inertial sample
  port ImuSample(gyroX: F32, gyroY: F32, gyroZ: F32, accelX: F32, accelY: F32, accelZ: F32)

  @ Generic three-axis vector in the body frame
  port Vector3(x: F64, y: F64, z: F64)

  @ Attitude quaternion from a star tracker
  port Quaternion(q0: F64, q1: F64, q2: F64, q3: F64, valid: bool)

  @ Slant range to the surface
  port Range(rangeM: F32, valid: bool)

  @ Surface-relative velocity
  port Velocity(vx: F32, vy: F32, vz: F32, valid: bool)

  @ Position fix from terrain-relative navigation
  port TerrainFix(latDeg: F64, lonDeg: F64, altitudeM: F64, confidence: F32)

  @ Safe landing site chosen by hazard detection
  port HazardMap(safeSiteX: F32, safeSiteY: F32, hazardCount: U16)

  @ Full navigation state
  port NavState(
    posX: F64, posY: F64, posZ: F64, velX: F64, velY: F64, velZ: F64,
    q0: F64, q1: F64, q2: F64, q3: F64, altitudeM: F64, valid: bool
  )

  @ Inertial measurement unit on the navigation SPI bus
  passive component ImuDriver {
    include "../Common/StdPorts.fppi"
    sync input port schedIn: Svc.Sched
    output port spiOut: Drv.SpiWriteRead
    @ Inertial sample
    output port imuOut: Nav.ImuSample
    output port faultOut: Mission.FaultReport
    @ Samples taken
    telemetry SampleCount: U32
    @ Read failed
    event ReadFailed(status: U32) severity warning high format "IMU read failed with status {}"
  }

  @ Chooses between the redundant IMUs
  passive component ImuSelector {
    include "../Common/StdPorts.fppi"
    @ Samples from IMU A and IMU B
    sync input port imuIn: [2] Nav.ImuSample
    @ Avionics string selection from fault protection
    sync input port selectIn: Mission.StringSelect
    @ Samples from the selected IMU
    output port imuOut: Nav.ImuSample
    @ IMU in use
    telemetry ActiveImu: Mission.AvionicsString
  }

  @ Star tracker
  active component StarTracker {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port schedIn: Svc.Sched drop
    output port spiOut: Drv.SpiWriteRead
    @ Inertial attitude solution
    output port attitudeOut: Nav.Quaternion
    output port faultOut: Mission.FaultReport
    @ Stars in the last solution
    telemetry StarsTracked: U8
    @ Lost lock
    event LostLock severity warning low format "Star tracker lost lock"
  }

  @ Coarse sun sensors
  passive component SunSensor {
    include "../Common/StdPorts.fppi"
    sync input port schedIn: Svc.Sched
    output port i2cOut: Drv.I2cWriteRead
    output port sunOut: Nav.Vector3
  }

  @ Laser altimeter used during descent
  active component LaserAltimeter {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port schedIn: Svc.Sched drop
    @ Powered on for descent only
    async input port phaseIn: Mission.PhaseChange
    output port i2cOut: Drv.I2cWriteRead
    @ Range to the surface
    output port rangeOut: [2] Nav.Range
    output port faultOut: Mission.FaultReport
    @ Last range
    telemetry RangeM: F32
  }

  @ Doppler lidar measuring surface-relative velocity
  active component DopplerLidar {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port phaseIn: Mission.PhaseChange
    output port spiOut: Drv.SpiWriteRead
    @ Surface-relative velocity
    output port velocityOut: Nav.Velocity
    output port faultOut: Mission.FaultReport
  }

  @ Descent camera; one instance feeds terrain-relative navigation, the other hazard detection
  active component NavCamera {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port phaseIn: Mission.PhaseChange
    output port spiOut: Drv.SpiWriteRead
    @ Frame buffer allocation
    output port allocate: Fw.BufferGet
    @ Captured frame
    output port frameOut: Fw.BufferSend
    @ Frames captured
    telemetry FramesCaptured: U32
    @ Set the exposure
    async command SET_EXPOSURE(exposureUs: U32)
  }

  @ Matches descent images against an onboard crater map
  active component TerrainRelativeNav {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port frameIn: Fw.BufferSend
    @ Navigation state used to seed the map search
    async input port stateIn: Nav.NavState
    @ Frame buffer return
    output port deallocate: Fw.BufferSend
    @ Position fix
    output port fixOut: Nav.TerrainFix
    output port faultOut: Mission.FaultReport
    @ Craters matched in the last frame
    telemetry CratersMatched: U16
    @ No match found
    event NoMatch severity warning low format "Terrain match failed"
  }

  @ Finds a safe landing site in the last kilometre of descent
  active component HazardDetection {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port frameIn: Fw.BufferSend
    async input port rangeIn: Nav.Range
    async input port stateIn: Nav.NavState
    output port deallocate: Fw.BufferSend
    @ Safe landing site
    output port hazardMapOut: Nav.HazardMap
    @ Hazards in view
    telemetry HazardCount: U16
  }

  @ Navigation filter fusing all sensors
  active component NavFilter {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    include "../Common/PrmPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port phaseIn: Mission.PhaseChange
    async input port imuIn: Nav.ImuSample
    async input port starIn: [2] Nav.Quaternion
    async input port sunIn: Nav.Vector3
    async input port rangeIn: Nav.Range
    async input port velocityIn: Nav.Velocity
    async input port terrainFixIn: Nav.TerrainFix
    @ Navigation state
    output port stateOut: [8] Nav.NavState
    output port faultOut: Mission.FaultReport
    @ Process noise
    param PROCESS_NOISE: F32 default 0.001
    @ Filter converged
    telemetry Converged: bool
    @ Filter diverged
    event Diverged severity warning high format "Navigation filter diverged"
    @ Reinitialise the filter
    async command REINIT
  }

}
