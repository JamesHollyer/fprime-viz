@ Landing gear and touchdown detection
module Landing {

  @ Contact state of one footpad
  port LegContact(leg: U8, contact: bool)

  @ Touchdown declared
  port Touchdown(legMask: U8)

  @ Releases the landing legs after launch
  passive component LegDeployer {
    include "../Common/StdPorts.fppi"
    sync input port schedIn: Svc.Sched
    sync input port phaseIn: Mission.PhaseChange
    @ Release mechanisms, one per leg
    output port releaseOut: [4] Drv.GpioWrite
    @ Legs deployed, as a bit mask
    telemetry DeployedMask: U8
    @ Release the legs
    sync command DEPLOY
  }

  @ Footpad contact sensor
  passive component TouchdownSensor {
    include "../Common/StdPorts.fppi"
    sync input port schedIn: Svc.Sched
    output port gpioReadOut: Drv.GpioRead
    output port contactOut: Landing.LegContact
  }

  @ Declares touchdown and cuts the main engine
  active component TouchdownMonitor {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port contactIn: [4] Landing.LegContact
    @ Navigation state, used to reject contact signals at altitude
    async input port stateIn: Nav.NavState
    @ Touchdown to the phase manager
    output port touchdownOut: Landing.Touchdown
    @ Main engine cutoff
    output port engineCutoffOut: Prop.EngineCutoff
    output port faultOut: Mission.FaultReport
    @ Legs in contact, as a bit mask
    telemetry ContactMask: U8
    @ Touchdown declared
    event TouchdownDeclared(legMask: U8) severity activity high format "Touchdown, legs {}"
  }

}
