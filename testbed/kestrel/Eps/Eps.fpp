@ Electrical power subsystem
module Eps {

  @ Power switch channels
  enum Channel {
    PAYLOAD
    SBAND
    XBAND
    HEATERS
    STAR_TRACKER
    WHEELS
  }

  @ Request to switch a load on or off
  port SwitchCmd(channel: Eps.Channel, enabled: bool)

  @ Battery state
  port BatteryState(voltage: F32, currentA: F32, stateOfCharge: F32)

  @ Solar array state
  port ArrayState(voltage: F32, currentA: F32)

  @ Power budget broadcast
  port PowerState(stateOfCharge: F32, marginW: F32, inEclipse: bool)

  @ Battery fuel gauge on the EPS I2C bus
  passive component BatteryMonitor {
    include "../Common/StdPorts.fppi"
    sync input port schedIn: Svc.Sched
    output port i2cOut: Drv.I2cWriteRead
    @ Battery state
    output port batteryOut: Eps.BatteryState
    output port faultOut: Fsw.FaultReport
    @ Battery state of charge
    telemetry StateOfCharge: F32
    @ Battery voltage low
    event VoltageLow(volts: F32) severity warning high format "Battery voltage low: {} V"
  }

  @ Solar array current and voltage monitor
  passive component SolarArrayMonitor {
    include "../Common/StdPorts.fppi"
    sync input port schedIn: Svc.Sched
    output port i2cOut: Drv.I2cWriteRead
    @ Array state
    output port arrayOut: Eps.ArrayState
  }

  @ Power distribution unit with switched outputs
  passive component PowerDistribution {
    include "../Common/StdPorts.fppi"
    @ Switch commands
    guarded input port switchIn: [2] Eps.SwitchCmd
    output port i2cOut: Drv.I2c
    output port faultOut: Fsw.FaultReport
    @ Switch states as a bit mask
    telemetry SwitchStates: U8
    @ Overcurrent trip
    event OvercurrentTrip(channel: Eps.Channel) severity warning high format "Overcurrent trip on {}"
    @ Manually switch a channel
    guarded command SET_SWITCH(channel: Eps.Channel, enabled: bool)
  }

  @ Power budget management and load shedding
  active component PowerManager {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    include "../Common/PrmPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port batteryIn: Eps.BatteryState
    async input port arrayIn: Eps.ArrayState
    @ Orbit state for eclipse prediction
    async input port orbitIn: Gnc.OrbitState
    @ Load switch requests from other subsystems
    async input port switchRequestIn: [4] Eps.SwitchCmd
    @ Approved switch commands to the PDU
    output port switchOut: Eps.SwitchCmd
    @ Power budget broadcast
    output port powerStateOut: [3] Eps.PowerState
    @ Request safe mode when the battery is critically low
    output port modeRequestOut: Fsw.ModeRequest
    @ State of charge below which loads are shed
    param SHED_THRESHOLD: F32 default 0.3
    @ Power margin
    telemetry MarginW: F32
    @ Load shed
    event LoadShed(channel: Eps.Channel) severity warning high format "Shed load {}"
  }

}
