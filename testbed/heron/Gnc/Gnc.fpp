@ Guidance and control
module Gnc {

  @ Commanded attitude
  port AttitudeTarget(q0: F64, q1: F64, q2: F64, q3: F64, rateLimit: F32)

  @ Commanded thrust along the vehicle axis
  port ThrustCommand(forceN: F32)

  @ Commanded body torque
  port TorqueCommand(x: F32, y: F32, z: F32)

  @ Attitude targets for cruise and lunar orbit
  active component GuidanceManager {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port stateIn: Nav.NavState
    async input port phaseIn: Mission.PhaseChange
    @ Attitude target from descent guidance, used during powered descent
    async input port descentTargetIn: Gnc.AttitudeTarget
    @ Attitude target for the controller
    output port targetOut: Gnc.AttitudeTarget
    @ Guidance mode
    telemetry GuidanceMode: U8
    @ Point the vehicle at an inertial target
    async command POINT_INERTIAL(raDeg: F64, decDeg: F64)
  }

  @ Powered descent guidance with landing site retargeting
  active component DescentGuidance {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    include "../Common/PrmPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port stateIn: Nav.NavState
    async input port phaseIn: Mission.PhaseChange
    @ Safe landing site from hazard detection
    async input port hazardMapIn: Nav.HazardMap
    @ Propellant state, for the mass estimate
    async input port propStateIn: Prop.PropState
    @ Attitude target for the guidance manager
    output port attitudeTargetOut: Gnc.AttitudeTarget
    @ Thrust command
    output port thrustOut: Gnc.ThrustCommand
    output port faultOut: Mission.FaultReport
    @ Target descent rate at touchdown
    param TOUCHDOWN_RATE_MPS: F32 default 1.0
    @ Distance to the landing site
    telemetry RangeToSiteM: F32
    @ Landing site moved to avoid a hazard
    event SiteRetargeted(dxM: F32, dyM: F32) severity activity high format "Landing site moved by ({}, {}) m"
  }

  @ Attitude controller
  active component AttitudeController {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    include "../Common/PrmPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port stateIn: Nav.NavState
    async input port targetIn: Gnc.AttitudeTarget
    @ Body torque command
    output port torqueOut: Gnc.TorqueCommand
    output port faultOut: Mission.FaultReport
    @ Proportional gain
    param KP: F32 default 0.8
    @ Derivative gain
    param KD: F32 default 0.15
    @ Attitude error
    telemetry AttitudeErrorDeg: F32
    @ Attitude error above limit
    event AttitudeErrorHigh(errDeg: F32) severity warning high format "Attitude error {} deg"
  }

  @ Turns thrust and torque commands into main engine throttle and RCS pulses
  passive component ThrustAllocator {
    include "../Common/StdPorts.fppi"
    sync input port torqueIn: Gnc.TorqueCommand
    sync input port thrustIn: Gnc.ThrustCommand
    @ Pulse commands, one per RCS thruster
    output port pulseOut: [8] Prop.ThrusterPulse
    @ Main engine throttle
    output port throttleOut: Prop.Throttle
    @ Thrusters fired this cycle, as a bit mask
    telemetry ThrusterMask: U8
  }

}
