module Eps {

  constant BASE_ID = 0x23000000

  instance epsI2c: Drv.LinuxI2cDriver base id BASE_ID + 0x00000
  instance batteryMonitor: Eps.BatteryMonitor base id BASE_ID + 0x01000
  instance solarArrayTop: Eps.SolarArrayRegulator base id BASE_ID + 0x02000
  instance solarArrayEast: Eps.SolarArrayRegulator base id BASE_ID + 0x03000
  instance solarArrayWest: Eps.SolarArrayRegulator base id BASE_ID + 0x04000
  instance pduA: Eps.PowerDistribution base id BASE_ID + 0x05000
  instance pduB: Eps.PowerDistribution base id BASE_ID + 0x06000
  instance powerManager: Eps.PowerManager base id BASE_ID + 0x07000 \
    queue size 30 stack size 128 * 1024 priority 56

  @ Electrical power subsystem
  topology Subtopology {

    instance epsI2c
    instance batteryMonitor
    instance solarArrayTop
    instance solarArrayEast
    instance solarArrayWest
    instance pduA
    instance pduB
    instance powerManager

    connections Power {
      batteryMonitor.i2cOut -> epsI2c.writeRead
      solarArrayTop.i2cOut -> epsI2c.writeRead
      solarArrayEast.i2cOut -> epsI2c.writeRead
      solarArrayWest.i2cOut -> epsI2c.writeRead
      pduA.i2cOut -> epsI2c.write
      pduB.i2cOut -> epsI2c.write
      batteryMonitor.batteryOut -> powerManager.batteryIn
      solarArrayTop.arrayOut -> powerManager.arrayIn[0]
      solarArrayEast.arrayOut -> powerManager.arrayIn[1]
      solarArrayWest.arrayOut -> powerManager.arrayIn[2]
      powerManager.switchOut[0] -> pduA.switchIn
      powerManager.switchOut[1] -> pduB.switchIn
    }

    @ Rate group inputs
    port batteryMonitorSchedIn = batteryMonitor.schedIn
    port solarArrayTopSchedIn = solarArrayTop.schedIn
    port solarArrayEastSchedIn = solarArrayEast.schedIn
    port solarArrayWestSchedIn = solarArrayWest.schedIn
    port powerManagerSchedIn = powerManager.schedIn

    @ Mission phase
    port phaseIn = powerManager.phaseIn

    @ Avionics string selection
    port stringSelectIn = powerManager.stringSelectIn

    @ Load switch requests
    port switchRequestIn = powerManager.switchRequestIn

    @ Power budget broadcast
    port powerStateOut = powerManager.powerStateOut

    @ Request for safe phase on low battery
    port phaseRequestOut = powerManager.phaseRequestOut

    @ Fault reports
    port batteryFaultOut = batteryMonitor.faultOut
    port pduAFaultOut = pduA.faultOut
    port pduBFaultOut = pduB.faultOut

  }

}
