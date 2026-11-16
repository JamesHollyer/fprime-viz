@ Mission-level flight software: mission phases, fault protection, watchdog
module Mission {

  @ Mission phases from launch to surface operations
  enum Phase {
    LAUNCH
    CRUISE
    LUNAR_ORBIT
    DESCENT
    TERMINAL_DESCENT
    SURFACE
    SAFE
  }

  enum FaultSeverity {
    ADVISORY
    DEGRADED
    CRITICAL
  }

  @ Redundant avionics strings
  enum AvionicsString {
    A
    B
  }

  @ Mission phase change broadcast
  port PhaseChange(newPhase: Mission.Phase, previousPhase: Mission.Phase)

  @ Request to enter a phase, with the reason
  port PhaseRequest(requestedPhase: Mission.Phase, reasonCode: U32)

  @ Fault report from a subsystem
  port FaultReport(faultId: U32, faultSeverity: Mission.FaultSeverity)

  @ Selects the active avionics string
  port StringSelect(selected: Mission.AvionicsString)

  @ Owns the mission phase and broadcasts phase changes
  active component PhaseManager {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port schedIn: Svc.Sched drop
    @ Phase requests from fault protection and power management
    async input port phaseRequestIn: [4] Mission.PhaseRequest
    @ Touchdown detection ends the descent
    async input port touchdownIn: Landing.Touchdown
    @ Phase change broadcast
    output port phaseOut: [16] Mission.PhaseChange
    @ Starts the powered descent sequence
    output port descentSeqRunOut: Svc.CmdSeqIn
    @ Current mission phase
    telemetry CurrentPhase: Mission.Phase
    @ Phase changed
    event PhaseChanged(newPhase: Mission.Phase) severity activity high format "Mission phase is now {}"
    @ Command a phase change
    async command SET_PHASE(newPhase: Mission.Phase)
  }

  @ Collects fault reports and decides the response
  active component FaultProtection {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    include "../Common/PrmPorts.fppi"
    async input port schedIn: Svc.Sched drop
    @ Fault reports from the subsystems
    async input port faultIn: [24] Mission.FaultReport
    @ Phase request in response to a fault
    output port phaseRequestOut: Mission.PhaseRequest
    @ Swap to the redundant avionics string
    output port stringSelectOut: [2] Mission.StringSelect
    @ Start the safing sequence
    output port safingSeqRunOut: Svc.CmdSeqIn
    @ Consecutive faults before a response
    param PERSISTENCE: U8 default 3
    @ Faults seen since boot
    telemetry FaultCount: U32
    @ Fault response taken
    event ResponseTaken(faultId: U32) severity warning high format "Fault response for fault {}"
    @ Clear latched faults
    async command CLEAR_FAULTS
  }

  @ Kicks the hardware watchdog
  passive component Watchdog {
    include "../Common/StdPorts.fppi"
    sync input port schedIn: Svc.Sched
    output port kickOut: Drv.GpioWrite
    @ Stop kicking, forcing a reset
    sync command FORCE_RESET
  }

}
