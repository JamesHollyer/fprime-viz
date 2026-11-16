@ Thermal control
module Thermal {

  @ Temperature summary from one thermistor bank
  port Temperatures(bank: U8, minC: F32, maxC: F32)

  @ Heater zone command, one bit per heater in the zone
  port HeaterCmd(zoneMask: U8)

  @ Thermistor bank read through an I2C converter
  passive component ThermistorBank {
    include "../Common/StdPorts.fppi"
    sync input port schedIn: Svc.Sched
    output port i2cOut: Drv.I2cWriteRead
    output port temperaturesOut: Thermal.Temperatures
    @ Coldest reading
    telemetry MinTempC: F32
    @ Hottest reading
    telemetry MaxTempC: F32
  }

  @ Thermal controller covering cruise, lunar day and the approach to lunar night
  active component ThermalController {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    include "../Common/PrmPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port phaseIn: Mission.PhaseChange
    async input port temperaturesIn: [2] Thermal.Temperatures
    @ Power budget; heaters are limited when margin is low
    async input port powerStateIn: Eps.PowerState
    @ Heater commands for the avionics, propulsion and payload deck zones
    output port heaterOut: [3] Thermal.HeaterCmd
    @ Ask the EPS to power the heater rail
    output port switchRequestOut: Eps.SwitchCmd
    output port faultOut: Mission.FaultReport
    @ Propellant line set point
    param PROP_LINE_SETPOINT_C: F32 default 10.0
    @ Zone outside its limits
    event OutOfLimits(zone: U8, degC: F32) severity warning high format "Zone {} at {} C"
    @ Override a heater zone
    async command SET_ZONE(zone: U8, zoneMask: U8)
  }

  @ Heaters for one zone
  passive component HeaterBank {
    include "../Common/StdPorts.fppi"
    sync input port heaterIn: Thermal.HeaterCmd
    output port i2cOut: Drv.I2c
    @ Heater duty cycle
    telemetry DutyCycle: F32
  }

}
