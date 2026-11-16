module Thermal {

  constant BASE_ID = 0x24000000

  instance thermalI2c: Drv.LinuxI2cDriver base id BASE_ID + 0x00000
  instance thermistorsA: Thermal.ThermistorBank base id BASE_ID + 0x01000
  instance thermistorsB: Thermal.ThermistorBank base id BASE_ID + 0x02000
  instance thermalController: Thermal.ThermalController base id BASE_ID + 0x03000 \
    queue size 10 stack size 128 * 1024 priority 40
  instance avionicsHeaters: Thermal.HeaterBank base id BASE_ID + 0x04000
  instance propHeaters: Thermal.HeaterBank base id BASE_ID + 0x05000
  instance payloadDeckHeaters: Thermal.HeaterBank base id BASE_ID + 0x06000

  @ Thermal control
  topology Subtopology {

    instance thermalI2c
    instance thermistorsA
    instance thermistorsB
    instance thermalController
    instance avionicsHeaters
    instance propHeaters
    instance payloadDeckHeaters

    connections ThermalControl {
      thermistorsA.i2cOut -> thermalI2c.writeRead
      thermistorsB.i2cOut -> thermalI2c.writeRead
      thermistorsA.temperaturesOut -> thermalController.temperaturesIn[0]
      thermistorsB.temperaturesOut -> thermalController.temperaturesIn[1]
      thermalController.heaterOut[0] -> avionicsHeaters.heaterIn
      thermalController.heaterOut[1] -> propHeaters.heaterIn
      thermalController.heaterOut[2] -> payloadDeckHeaters.heaterIn
      avionicsHeaters.i2cOut -> thermalI2c.write
      propHeaters.i2cOut -> thermalI2c.write
      payloadDeckHeaters.i2cOut -> thermalI2c.write
    }

    port thermistorsASchedIn = thermistorsA.schedIn
    port thermistorsBSchedIn = thermistorsB.schedIn
    port controllerSchedIn = thermalController.schedIn
    port phaseIn = thermalController.phaseIn
    port powerStateIn = thermalController.powerStateIn
    port switchRequestOut = thermalController.switchRequestOut
    port faultOut = thermalController.faultOut

  }

}
