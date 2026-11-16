module Eps {

  constant BASE_ID = 0x21000000

  instance epsI2c: Drv.LinuxI2cDriver base id BASE_ID + 0x00000
  instance batteryMonitor: Eps.BatteryMonitor base id BASE_ID + 0x01000
  instance solarArrayMonitor: Eps.SolarArrayMonitor base id BASE_ID + 0x02000
  instance pdu: Eps.PowerDistribution base id BASE_ID + 0x03000
  instance powerManager: Eps.PowerManager base id BASE_ID + 0x04000 \
    queue size 20 stack size 64 * 1024 priority 55

  @ Electrical power subsystem
  topology Subtopology {

    instance epsI2c
    instance batteryMonitor
    instance solarArrayMonitor
    instance pdu
    instance powerManager

    connections Power {
      batteryMonitor.i2cOut -> epsI2c.writeRead
      solarArrayMonitor.i2cOut -> epsI2c.writeRead
      pdu.i2cOut -> epsI2c.write
      batteryMonitor.batteryOut -> powerManager.batteryIn
      solarArrayMonitor.arrayOut -> powerManager.arrayIn
      powerManager.switchOut -> pdu.switchIn[0]
    }

    @ Rate group inputs
    port batteryMonitorSchedIn = batteryMonitor.schedIn
    port solarArrayMonitorSchedIn = solarArrayMonitor.schedIn
    port powerManagerSchedIn = powerManager.schedIn

    @ Orbit state for eclipse prediction
    port orbitIn = powerManager.orbitIn

    @ Load switch requests
    port switchRequestIn = powerManager.switchRequestIn

    @ Direct PDU switching for fault protection
    port pduSwitchIn = pdu.switchIn

    @ Power budget broadcast
    port powerStateOut = powerManager.powerStateOut

    @ Request for safe mode on low battery
    port modeRequestOut = powerManager.modeRequestOut

    @ Fault reports
    port batteryFaultOut = batteryMonitor.faultOut
    port pduFaultOut = pdu.faultOut

  }

}
