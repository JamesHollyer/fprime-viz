@ Propulsion: main engine, reaction control thrusters, tanks and valves
module Prop {

  @ Pulse command for one RCS thruster
  port ThrusterPulse(onTimeMs: U16)

  @ Main engine throttle setting
  port Throttle(percent: F32)

  @ Open or close a valve
  port ValveCmd(opened: bool)

  @ Tank and chamber pressures
  port Pressure(fuelKpa: F32, oxidizerKpa: F32, chamberKpa: F32)

  @ Propellant remaining
  port PropState(fuelKg: F32, oxidizerKg: F32, pressurantKpa: F32)

  @ Immediate main engine shutdown
  port EngineCutoff(reasonCode: U8)

  @ Main engine controller
  active component MainEngineController {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    include "../Common/PrmPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port phaseIn: Mission.PhaseChange
    @ Throttle command from the thrust allocator
    async input port throttleIn: Prop.Throttle
    @ Cutoff at touchdown; handled ahead of everything else in the queue
    async input port cutoffIn: Prop.EngineCutoff priority 10
    async input port pressureIn: Prop.Pressure
    @ Fuel and oxidizer main valves
    output port valveOut: [2] Prop.ValveCmd
    @ Igniter
    output port igniterOut: Drv.GpioWrite
    output port faultOut: Mission.FaultReport
    @ Minimum throttle
    param MIN_THROTTLE: F32 default 0.2
    @ Chamber pressure
    telemetry ChamberPressureKpa: F32
    @ Engine started
    event Ignition severity activity high format "Main engine ignition"
    @ Engine shut down
    event Shutdown(reasonCode: U8) severity activity high format "Main engine shutdown, reason {}"
    @ Arm the engine
    async command ARM
  }

  @ One reaction control thruster
  passive component RcsThruster {
    include "../Common/StdPorts.fppi"
    sync input port pulseIn: Prop.ThrusterPulse
    @ Thruster valve
    output port valveOut: Prop.ValveCmd
    @ Pulses fired
    telemetry PulseCount: U32
  }

  @ Valve driver electronics for all propulsion valves
  passive component ValveDriverBank {
    include "../Common/StdPorts.fppi"
    @ 0-7 RCS thrusters, 8-9 main engine, 10-11 tank isolation
    guarded input port valveIn: [12] Prop.ValveCmd
    output port i2cOut: Drv.I2c
    @ Valve states as a bit mask
    telemetry ValveStates: U16
  }

  @ Pressure transducers
  passive component PressureSensors {
    include "../Common/StdPorts.fppi"
    sync input port schedIn: Svc.Sched
    output port i2cOut: Drv.I2cWriteRead
    output port pressureOut: [2] Prop.Pressure
  }

  @ Tank pressurisation and propellant gauging
  active component TankManager {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port phaseIn: Mission.PhaseChange
    async input port pressureIn: Prop.Pressure
    @ Tank isolation valves
    output port isolationOut: [2] Prop.ValveCmd
    @ Propellant remaining
    output port propStateOut: Prop.PropState
    output port faultOut: Mission.FaultReport
    @ Fuel remaining
    telemetry FuelKg: F32
    @ Tank pressure out of range
    event PressureOutOfRange(kpa: F32) severity warning high format "Tank pressure {} kPa"
    @ Open or close the isolation valves
    async command SET_ISOLATION(opened: bool)
  }

}
