@ Mission-level flight software: modes, fault protection, watchdog
module Fsw {

  @ Mission modes
  enum Mode {
    SAFE
    DETUMBLE
    NOMINAL
    IMAGING
    DOWNLINK
  }

  @ Fault severity
  enum FaultSeverity {
    ADVISORY
    DEGRADED
    CRITICAL
  }

  @ Mission mode change broadcast
  port ModeChange(newMode: Fsw.Mode, previousMode: Fsw.Mode)

  @ Fault report from a subsystem
  port FaultReport(faultId: U32, faultSeverity: Fsw.FaultSeverity)

  @ Request to enter a mode, with the reason
  port ModeRequest(requestedMode: Fsw.Mode, reasonCode: U32)

  @ Owns the mission mode and broadcasts mode changes
  active component ModeManager {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port schedIn: Svc.Sched drop
    @ Mode requests from fault protection and power management
    async input port modeRequestIn: [3] Fsw.ModeRequest
    @ Mode change broadcast
    output port modeOut: [8] Fsw.ModeChange
    @ Current mission mode
    telemetry CurrentMode: Fsw.Mode
    @ Mode changed
    event ModeChanged(newMode: Fsw.Mode) severity activity high format "Mode changed to {}"
    @ Command a mode change
    async command SET_MODE(newMode: Fsw.Mode)
  }

  @ Collects fault reports and decides the response
  queued component FaultMonitor {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    include "../Common/PrmPorts.fppi"
    sync input port schedIn: Svc.Sched
    @ Fault reports from the subsystems
    async input port faultIn: [12] Fsw.FaultReport
    @ Mode request in response to a fault
    output port modeRequestOut: Fsw.ModeRequest
    @ Start the safing sequence
    output port safingSeqRunOut: Svc.CmdSeqIn
    @ Number of consecutive faults before safing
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
    @ Watchdog kick line
    output port kickOut: Drv.GpioWrite
    @ Stop kicking, forcing a reset
    sync command FORCE_RESET
  }

}
