@ Electrical power subsystem
module Eps {

  @ Switched loads
  enum Channel {
    PAYLOADS
    SBAND
    XBAND
    HEATERS
    DESCENT_SENSORS
    PROPULSION
  }

  @ Request to switch a load
  port SwitchCmd(channel: Eps.Channel, enabled: bool)

  port BatteryState(voltage: F32, currentA: F32, stateOfCharge: F32)

  port ArrayState(voltage: F32, currentA: F32)

  @ Power budget broadcast
  port PowerState(stateOfCharge: F32, marginW: F32, sunlit: bool)

  @ Battery fuel gauge
  passive component BatteryMonitor {
    include "../Common/StdPorts.fppi"
    sync input port schedIn: Svc.Sched
    output port i2cOut: Drv.I2cWriteRead
    output port batteryOut: Eps.BatteryState
    output port faultOut: Mission.FaultReport
    @ State of charge
    telemetry StateOfCharge: F32
    @ Battery voltage below limit
    event VoltageLow(volts: F32) severity warning high format "Battery voltage {} V"
  }

  @ Peak power tracker for one solar panel
  passive component SolarArrayRegulator {
    include "../Common/StdPorts.fppi"
    sync input port schedIn: Svc.Sched
    output port i2cOut: Drv.I2cWriteRead
    output port arrayOut: Eps.ArrayState
    @ Panel power
    telemetry PowerW: F32
  }

  @ Power distribution unit with switched outputs
  passive component PowerDistribution {
    include "../Common/StdPorts.fppi"
    guarded input port switchIn: Eps.SwitchCmd
    output port i2cOut: Drv.I2c
    output port faultOut: Mission.FaultReport
    @ Switch states
    telemetry SwitchStates: U8
    @ Overcurrent trip
    event OvercurrentTrip(channel: Eps.Channel) severity warning high format "Overcurrent trip on {}"
    @ Switch a channel by hand
    guarded command SET_SWITCH(channel: Eps.Channel, enabled: bool)
  }

  @ Power budget, load shedding and lunar night survival
  active component PowerManager {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    include "../Common/PrmPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port phaseIn: Mission.PhaseChange
    async input port stringSelectIn: Mission.StringSelect
    async input port batteryIn: Eps.BatteryState
    async input port arrayIn: [3] Eps.ArrayState
    @ Load switch requests from other subsystems
    async input port switchRequestIn: [6] Eps.SwitchCmd
    @ Switch commands to PDU A and PDU B
    output port switchOut: [2] Eps.SwitchCmd
    @ Power budget broadcast
    output port powerStateOut: [4] Eps.PowerState
    @ Request safe phase when the battery is critically low
    output port phaseRequestOut: Mission.PhaseRequest
    @ State of charge below which loads are shed
    param SHED_THRESHOLD: F32 default 0.3
    @ Power margin
    telemetry MarginW: F32
    @ Load shed
    event LoadShed(channel: Eps.Channel) severity warning high format "Shed load {}"
  }

}
