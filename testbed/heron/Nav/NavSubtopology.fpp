module Nav {

  constant BASE_ID = 0x20000000
  constant QUEUE_SIZE = 10
  constant STACK_SIZE = 128 * 1024

  instance navRateGroup: Svc.ActiveRateGroup base id BASE_ID + 0x00000 \
    queue size QUEUE_SIZE stack size STACK_SIZE priority 70
  instance navSpi: Drv.LinuxSpiDriver base id BASE_ID + 0x01000
  instance navI2c: Drv.LinuxI2cDriver base id BASE_ID + 0x02000
  instance cameraBufferManager: Svc.BufferManager base id BASE_ID + 0x03000

  instance imuA: Nav.ImuDriver base id BASE_ID + 0x10000
  instance imuB: Nav.ImuDriver base id BASE_ID + 0x11000
  instance imuSelector: Nav.ImuSelector base id BASE_ID + 0x12000
  instance starTrackerA: Nav.StarTracker base id BASE_ID + 0x13000 \
    queue size QUEUE_SIZE stack size STACK_SIZE priority 55
  instance starTrackerB: Nav.StarTracker base id BASE_ID + 0x14000 \
    queue size QUEUE_SIZE stack size STACK_SIZE priority 55
  instance sunSensor: Nav.SunSensor base id BASE_ID + 0x15000
  instance altimeter: Nav.LaserAltimeter base id BASE_ID + 0x16000 \
    queue size QUEUE_SIZE stack size STACK_SIZE priority 64
  instance lidar: Nav.DopplerLidar base id BASE_ID + 0x17000 \
    queue size QUEUE_SIZE stack size STACK_SIZE priority 64
  instance trnCamera: Nav.NavCamera base id BASE_ID + 0x18000 \
    queue size QUEUE_SIZE stack size STACK_SIZE priority 60
  instance hazardCamera: Nav.NavCamera base id BASE_ID + 0x19000 \
    queue size QUEUE_SIZE stack size STACK_SIZE priority 60

  instance trn: Nav.TerrainRelativeNav base id BASE_ID + 0x20000 \
    queue size 4 stack size 1024 * 1024 priority 58
  instance hazardDetection: Nav.HazardDetection base id BASE_ID + 0x21000 \
    queue size 4 stack size 1024 * 1024 priority 58
  instance navFilter: Nav.NavFilter base id BASE_ID + 0x22000 \
    queue size 40 stack size STACK_SIZE priority 68

  @ Navigation: sensors, terrain-relative navigation, hazard detection and the navigation filter
  topology Subtopology {

    instance navRateGroup
    instance navSpi
    instance navI2c
    instance cameraBufferManager
    instance imuA
    instance imuB
    instance imuSelector
    instance starTrackerA
    instance starTrackerB
    instance sunSensor
    instance altimeter
    instance lidar
    instance trnCamera
    instance hazardCamera
    instance trn
    instance hazardDetection
    instance navFilter

    connections NavScheduling {
      navRateGroup.RateGroupMemberOut[0] -> imuA.schedIn
      navRateGroup.RateGroupMemberOut[1] -> imuB.schedIn
      navRateGroup.RateGroupMemberOut[2] -> starTrackerA.schedIn
      navRateGroup.RateGroupMemberOut[3] -> starTrackerB.schedIn
      navRateGroup.RateGroupMemberOut[4] -> sunSensor.schedIn
      navRateGroup.RateGroupMemberOut[5] -> altimeter.schedIn
      navRateGroup.RateGroupMemberOut[6] -> lidar.schedIn
      navRateGroup.RateGroupMemberOut[7] -> trnCamera.schedIn
      navRateGroup.RateGroupMemberOut[8] -> hazardCamera.schedIn
      navRateGroup.RateGroupMemberOut[9] -> navFilter.schedIn
    }

    connections NavBuses {
      imuA.spiOut -> navSpi.SpiWriteRead
      imuB.spiOut -> navSpi.SpiWriteRead
      starTrackerA.spiOut -> navSpi.SpiWriteRead
      starTrackerB.spiOut -> navSpi.SpiWriteRead
      lidar.spiOut -> navSpi.SpiWriteRead
      trnCamera.spiOut -> navSpi.SpiWriteRead
      hazardCamera.spiOut -> navSpi.SpiWriteRead
      sunSensor.i2cOut -> navI2c.writeRead
      altimeter.i2cOut -> navI2c.writeRead
    }

    connections InertialSensing {
      imuA.imuOut -> imuSelector.imuIn[0]
      imuB.imuOut -> imuSelector.imuIn[1]
      imuSelector.imuOut -> navFilter.imuIn
      starTrackerA.attitudeOut -> navFilter.starIn[0]
      starTrackerB.attitudeOut -> navFilter.starIn[1]
      sunSensor.sunOut -> navFilter.sunIn
    }

    connections DescentSensing {
      altimeter.rangeOut[0] -> navFilter.rangeIn
      altimeter.rangeOut[1] -> hazardDetection.rangeIn
      lidar.velocityOut -> navFilter.velocityIn
    }

    connections TerrainNavigation {
      trnCamera.allocate -> cameraBufferManager.bufferGetCallee
      trnCamera.frameOut -> trn.frameIn
      trn.deallocate -> cameraBufferManager.bufferSendIn
      navFilter.stateOut[0] -> trn.stateIn
      trn.fixOut -> navFilter.terrainFixIn
    }

    connections HazardAvoidance {
      hazardCamera.allocate -> cameraBufferManager.bufferGetCallee
      hazardCamera.frameOut -> hazardDetection.frameIn
      hazardDetection.deallocate -> cameraBufferManager.bufferSendIn
      navFilter.stateOut[1] -> hazardDetection.stateIn
    }

    @ 50 Hz cycle
    port cycleIn = navRateGroup.CycleIn

    @ Navigation state for the rest of the vehicle (indices 2 and up are free)
    port stateOut = navFilter.stateOut

    @ Safe landing site for descent guidance
    port hazardMapOut = hazardDetection.hazardMapOut

  }

}
