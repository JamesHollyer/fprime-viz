@ Thermal control
module Thermal {

  @ Heater zones
  enum Zone {
    BATTERY
    PAYLOAD
    AVIONICS
    PROPULSION
  }

  @ One temperature reading
  port Temperature(zone: Thermal.Zone, degC: F32)

  @ Heater on/off command
  port HeaterCmd(enabled: bool)

  @ Thermistor bank read through an I2C ADC
  passive component ThermistorBank {
    include "../Common/StdPorts.fppi"
    sync input port schedIn: Svc.Sched
    output port i2cOut: Drv.I2cWriteRead
    @ Temperature per zone
    output port temperatureOut: [4] Thermal.Temperature
    @ Zone temperatures
    telemetry BatteryTempC: F32
    telemetry PayloadTempC: F32
  }

  @ Bang-bang thermal controller with per-zone set points
  active component ThermalController {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    include "../Common/PrmPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port temperatureIn: [4] Thermal.Temperature
    @ Power budget, heaters are inhibited when margin is low
    async input port powerStateIn: Eps.PowerState
    async input port modeIn: Fsw.ModeChange
    @ Heater commands per zone
    output port heaterOut: [4] Thermal.HeaterCmd
    @ Ask the EPS to power the heater rail
    output port switchRequestOut: Eps.SwitchCmd
    output port faultOut: Fsw.FaultReport
    @ Battery zone lower set point
    param BATTERY_SETPOINT_C: F32 default 5.0
    @ Zone over temperature
    event OverTemperature(zone: Thermal.Zone, degC: F32) severity warning high format "Zone {} at {} C"
    @ Override a heater
    async command SET_HEATER(zone: Thermal.Zone, enabled: bool)
  }

  @ One heater circuit switched through a GPIO
  passive component Heater {
    include "../Common/StdPorts.fppi"
    sync input port heaterIn: Thermal.HeaterCmd
    output port gpioOut: Drv.GpioWrite
    @ Heater duty cycle
    telemetry DutyCycle: F32
  }

}
