module Prop {

  constant BASE_ID = 0x22000000
  constant STACK_SIZE = 128 * 1024

  instance propI2c: Drv.LinuxI2cDriver base id BASE_ID + 0x00000
  instance igniterGpio: Drv.LinuxGpioDriver base id BASE_ID + 0x01000
  instance valveDrivers: Prop.ValveDriverBank base id BASE_ID + 0x02000
  instance pressureSensors: Prop.PressureSensors base id BASE_ID + 0x03000
  instance mainEngine: Prop.MainEngineController base id BASE_ID + 0x04000 \
    queue size 20 stack size STACK_SIZE priority 69
  instance tankManager: Prop.TankManager base id BASE_ID + 0x05000 \
    queue size 10 stack size STACK_SIZE priority 50
  instance rcs0: Prop.RcsThruster base id BASE_ID + 0x10000
  instance rcs1: Prop.RcsThruster base id BASE_ID + 0x11000
  instance rcs2: Prop.RcsThruster base id BASE_ID + 0x12000
  instance rcs3: Prop.RcsThruster base id BASE_ID + 0x13000
  instance rcs4: Prop.RcsThruster base id BASE_ID + 0x14000
  instance rcs5: Prop.RcsThruster base id BASE_ID + 0x15000
  instance rcs6: Prop.RcsThruster base id BASE_ID + 0x16000
  instance rcs7: Prop.RcsThruster base id BASE_ID + 0x17000

  @ Propulsion: main engine, reaction control thrusters, tanks and valves
  topology Subtopology {

    instance propI2c
    instance igniterGpio
    instance valveDrivers
    instance pressureSensors
    instance mainEngine
    instance tankManager
    instance rcs0
    instance rcs1
    instance rcs2
    instance rcs3
    instance rcs4
    instance rcs5
    instance rcs6
    instance rcs7

    connections Valves {
      rcs0.valveOut -> valveDrivers.valveIn[0]
      rcs1.valveOut -> valveDrivers.valveIn[1]
      rcs2.valveOut -> valveDrivers.valveIn[2]
      rcs3.valveOut -> valveDrivers.valveIn[3]
      rcs4.valveOut -> valveDrivers.valveIn[4]
      rcs5.valveOut -> valveDrivers.valveIn[5]
      rcs6.valveOut -> valveDrivers.valveIn[6]
      rcs7.valveOut -> valveDrivers.valveIn[7]
      mainEngine.valveOut[0] -> valveDrivers.valveIn[8]
      mainEngine.valveOut[1] -> valveDrivers.valveIn[9]
      tankManager.isolationOut[0] -> valveDrivers.valveIn[10]
      tankManager.isolationOut[1] -> valveDrivers.valveIn[11]
      valveDrivers.i2cOut -> propI2c.write
      mainEngine.igniterOut -> igniterGpio.gpioWrite
    }

    connections Pressures {
      pressureSensors.i2cOut -> propI2c.writeRead
      pressureSensors.pressureOut[0] -> mainEngine.pressureIn
      pressureSensors.pressureOut[1] -> tankManager.pressureIn
    }

    @ RCS pulse commands
    port rcs0PulseIn = rcs0.pulseIn
    port rcs1PulseIn = rcs1.pulseIn
    port rcs2PulseIn = rcs2.pulseIn
    port rcs3PulseIn = rcs3.pulseIn
    port rcs4PulseIn = rcs4.pulseIn
    port rcs5PulseIn = rcs5.pulseIn
    port rcs6PulseIn = rcs6.pulseIn
    port rcs7PulseIn = rcs7.pulseIn

    @ Main engine throttle
    port throttleIn = mainEngine.throttleIn

    @ Main engine cutoff at touchdown
    port engineCutoffIn = mainEngine.cutoffIn

    @ Mission phase
    port enginePhaseIn = mainEngine.phaseIn
    port tankPhaseIn = tankManager.phaseIn

    @ Rate group inputs
    port engineSchedIn = mainEngine.schedIn
    port pressureSensorsSchedIn = pressureSensors.schedIn
    port tankManagerSchedIn = tankManager.schedIn

    @ Propellant remaining
    port propStateOut = tankManager.propStateOut

    @ Fault reports
    port engineFaultOut = mainEngine.faultOut
    port tankFaultOut = tankManager.faultOut

  }

}
