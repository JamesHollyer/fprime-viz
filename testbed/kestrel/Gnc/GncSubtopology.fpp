module Gnc {

  constant BASE_ID = 0x20000000
  constant QUEUE_SIZE = 10
  constant STACK_SIZE = 64 * 1024

  # Scheduling
  instance gncRateGroup: Svc.ActiveRateGroup base id BASE_ID + 0x00000 \
    queue size QUEUE_SIZE stack size STACK_SIZE priority 60

  # Buses
  instance sensorSpi: Drv.LinuxSpiDriver base id BASE_ID + 0x01000
  instance sensorI2c: Drv.LinuxI2cDriver base id BASE_ID + 0x02000
  instance actuatorI2c: Drv.LinuxI2cDriver base id BASE_ID + 0x03000

  # Sensors
  instance imu: Gnc.ImuDriver base id BASE_ID + 0x10000
  instance magnetometer: Gnc.Magnetometer base id BASE_ID + 0x11000
  instance sunSensor: Gnc.SunSensor base id BASE_ID + 0x12000
  instance starTracker: Gnc.StarTracker base id BASE_ID + 0x13000 \
    queue size QUEUE_SIZE stack size STACK_SIZE priority 52
  instance gps: Gnc.GpsReceiver base id BASE_ID + 0x14000 \
    queue size QUEUE_SIZE stack size STACK_SIZE priority 45

  # Estimation and guidance
  instance attitudeEstimator: Gnc.AttitudeEstimator base id BASE_ID + 0x20000 \
    queue size 20 stack size STACK_SIZE priority 58
  instance orbitPropagator: Gnc.OrbitPropagator base id BASE_ID + 0x21000 \
    queue size QUEUE_SIZE
  instance guidance: Gnc.GuidanceManager base id BASE_ID + 0x22000 \
    queue size QUEUE_SIZE stack size STACK_SIZE priority 50

  # Control and actuators
  instance attitudeController: Gnc.AttitudeController base id BASE_ID + 0x30000 \
    queue size 20 stack size STACK_SIZE priority 57
  instance rw0: Gnc.ReactionWheel base id BASE_ID + 0x31000
  instance rw1: Gnc.ReactionWheel base id BASE_ID + 0x32000
  instance rw2: Gnc.ReactionWheel base id BASE_ID + 0x33000
  instance rw3: Gnc.ReactionWheel base id BASE_ID + 0x34000
  instance magnetorquers: Gnc.MagnetorquerDriver base id BASE_ID + 0x35000
  instance momentumManager: Gnc.MomentumManager base id BASE_ID + 0x36000 \
    queue size QUEUE_SIZE

  @ Guidance, navigation and control subsystem
  topology Subtopology {

    instance gncRateGroup
    instance sensorSpi
    instance sensorI2c
    instance actuatorI2c
    instance imu
    instance magnetometer
    instance sunSensor
    instance starTracker
    instance gps
    instance attitudeEstimator
    instance orbitPropagator
    instance guidance
    instance attitudeController
    instance rw0
    instance rw1
    instance rw2
    instance rw3
    instance magnetorquers
    instance momentumManager

    connections GncScheduling {
      gncRateGroup.RateGroupMemberOut[0] -> imu.schedIn
      gncRateGroup.RateGroupMemberOut[1] -> magnetometer.schedIn
      gncRateGroup.RateGroupMemberOut[2] -> sunSensor.schedIn
      gncRateGroup.RateGroupMemberOut[3] -> starTracker.schedIn
      gncRateGroup.RateGroupMemberOut[4] -> gps.schedIn
      gncRateGroup.RateGroupMemberOut[5] -> orbitPropagator.schedIn
      gncRateGroup.RateGroupMemberOut[6] -> attitudeEstimator.schedIn
      gncRateGroup.RateGroupMemberOut[7] -> guidance.schedIn
      gncRateGroup.RateGroupMemberOut[8] -> attitudeController.schedIn
      gncRateGroup.RateGroupMemberOut[9] -> momentumManager.schedIn
    }

    connections GncBuses {
      imu.spiOut -> sensorSpi.SpiWriteRead
      starTracker.spiOut -> sensorSpi.SpiWriteRead
      magnetometer.i2cOut -> sensorI2c.writeRead
      sunSensor.i2cOut -> sensorI2c.writeRead
      gps.i2cOut -> sensorI2c.writeRead
      rw0.i2cOut -> actuatorI2c.writeRead
      rw1.i2cOut -> actuatorI2c.writeRead
      rw2.i2cOut -> actuatorI2c.writeRead
      rw3.i2cOut -> actuatorI2c.writeRead
      magnetorquers.i2cOut -> actuatorI2c.write
    }

    connections Estimation {
      imu.imuOut -> attitudeEstimator.imuIn
      magnetometer.fieldOut[0] -> attitudeEstimator.fieldIn
      sunSensor.sunOut -> attitudeEstimator.sunIn
      starTracker.attitudeOut -> attitudeEstimator.starIn
      gps.fixOut -> orbitPropagator.fixIn
      orbitPropagator.orbitOut[0] -> attitudeEstimator.orbitIn
      orbitPropagator.orbitOut[1] -> guidance.orbitIn
      attitudeEstimator.attitudeOut[0] -> guidance.attitudeIn
    }

    connections Control {
      attitudeEstimator.attitudeOut[1] -> attitudeController.attitudeIn
      guidance.targetOut -> attitudeController.targetIn
      attitudeController.torqueOut[0] -> rw0.torqueIn
      attitudeController.torqueOut[1] -> rw1.torqueIn
      attitudeController.torqueOut[2] -> rw2.torqueIn
      attitudeController.torqueOut[3] -> rw3.torqueIn
      attitudeController.dipoleOut[0] -> magnetorquers.dipoleIn[0]
      attitudeController.dipoleOut[1] -> magnetorquers.dipoleIn[1]
      attitudeController.dipoleOut[2] -> magnetorquers.dipoleIn[2]
      rw0.speedOut -> momentumManager.speedIn[0]
      rw1.speedOut -> momentumManager.speedIn[1]
      rw2.speedOut -> momentumManager.speedIn[2]
      rw3.speedOut -> momentumManager.speedIn[3]
      magnetometer.fieldOut[1] -> momentumManager.fieldIn
      momentumManager.momentumDumpOut -> attitudeController.momentumDumpIn
    }

    # ----------------------------------------------------------------------
    # Subsystem interface
    # ----------------------------------------------------------------------

    @ 10 Hz cycle from the rate group driver
    port cycleIn = gncRateGroup.CycleIn

    @ Mission mode for guidance
    port guidanceModeIn = guidance.modeIn

    @ Mission mode for the star tracker
    port starTrackerModeIn = starTracker.modeIn

    @ Estimated attitude for other subsystems (indices 2 and 3 are free)
    port attitudeOut = attitudeEstimator.attitudeOut

    @ Orbit state for other subsystems (indices 2 and 3 are free)
    port orbitOut = orbitPropagator.orbitOut

    @ Fault reports
    port imuFaultOut = imu.faultOut
    port starTrackerFaultOut = starTracker.faultOut
    port estimatorFaultOut = attitudeEstimator.faultOut
    port controllerFaultOut = attitudeController.faultOut

  }

}
