module Kestrel {

  @ Rate group driver outputs
  enum Ports_RateGroups {
    gnc10Hz
    rg1Hz
    rgSlow
  }

  @ Kestrel: a 12U Earth-observation smallsat
  deployment topology Kestrel {

    # ----------------------------------------------------------------------
    # Subtopologies
    # ----------------------------------------------------------------------

    instance CdhCore.Subtopology
    instance ComCcsds.Subtopology
    instance FileHandling.Subtopology
    instance DataProducts.Subtopology
    instance Gnc.Subtopology
    instance Eps.Subtopology

    # ----------------------------------------------------------------------
    # Deployment-level instances
    # ----------------------------------------------------------------------

    instance linuxTimer
    instance rateGroupDriver
    instance rg1Hz
    instance rgSlow
    instance posixTime
    instance systemResources
    instance cmdSeq
    instance safingSeq

    instance modeManager
    instance faultMonitor
    instance watchdog
    instance watchdogGpio

    instance thermalI2c
    instance thermistorBank
    instance thermalController
    instance heaterBattery
    instance heaterPayload
    instance heaterAvionics
    instance heaterPropulsion
    instance heaterBatteryGpio
    instance heaterPayloadGpio
    instance heaterAvionicsGpio
    instance heaterPropulsionGpio

    instance payloadSpi
    instance imager
    instance imageCompressor
    instance payloadManager
    instance frameBufferManager

    instance radioSpi
    instance sband
    instance xband
    instance linkManager
    instance antennaDeployer
    instance antennaGpio

    # ----------------------------------------------------------------------
    # Pattern graph specifiers
    # ----------------------------------------------------------------------

    command connections instance CdhCore.cmdDisp
    event connections instance CdhCore.events
    telemetry connections instance CdhCore.tlmSend
    text event connections instance CdhCore.textLogger
    health connections instance CdhCore.$health
    param connections instance FileHandling.prmDb
    time connections instance posixTime

    # ----------------------------------------------------------------------
    # Direct graph specifiers
    # ----------------------------------------------------------------------

    connections RateGroups {
      linuxTimer.CycleOut -> rateGroupDriver.CycleIn

      # 10 Hz: the GNC subsystem owns its own rate group
      rateGroupDriver.CycleOut[Ports_RateGroups.gnc10Hz] -> Gnc.Subtopology.cycleIn

      # 1 Hz
      rateGroupDriver.CycleOut[Ports_RateGroups.rg1Hz] -> rg1Hz.CycleIn
      rg1Hz.RateGroupMemberOut[0] -> CdhCore.Subtopology.tlmSendRun
      rg1Hz.RateGroupMemberOut[1] -> CdhCore.Subtopology.cmdDispRun
      rg1Hz.RateGroupMemberOut[2] -> ComCcsds.Subtopology.comQueueRun
      rg1Hz.RateGroupMemberOut[3] -> ComCcsds.Subtopology.aggregatorTimeout
      rg1Hz.RateGroupMemberOut[4] -> FileHandling.Subtopology.fileDownlinkRun
      rg1Hz.RateGroupMemberOut[5] -> Eps.Subtopology.batteryMonitorSchedIn
      rg1Hz.RateGroupMemberOut[6] -> Eps.Subtopology.solarArrayMonitorSchedIn
      rg1Hz.RateGroupMemberOut[7] -> Eps.Subtopology.powerManagerSchedIn
      rg1Hz.RateGroupMemberOut[8] -> thermistorBank.schedIn
      rg1Hz.RateGroupMemberOut[9] -> thermalController.schedIn
      rg1Hz.RateGroupMemberOut[10] -> modeManager.schedIn
      rg1Hz.RateGroupMemberOut[11] -> faultMonitor.schedIn
      rg1Hz.RateGroupMemberOut[12] -> watchdog.schedIn
      rg1Hz.RateGroupMemberOut[13] -> payloadManager.schedIn
      rg1Hz.RateGroupMemberOut[14] -> linkManager.schedIn
      rg1Hz.RateGroupMemberOut[15] -> cmdSeq.schedIn

      # 0.1 Hz housekeeping
      rateGroupDriver.CycleOut[Ports_RateGroups.rgSlow] -> rgSlow.CycleIn
      rgSlow.RateGroupMemberOut[0] -> CdhCore.Subtopology.healthRun
      rgSlow.RateGroupMemberOut[1] -> CdhCore.Subtopology.eventsRun
      rgSlow.RateGroupMemberOut[2] -> ComCcsds.Subtopology.bufferManagerSchedIn
      rgSlow.RateGroupMemberOut[3] -> DataProducts.Subtopology.dpBufferManagerSchedIn
      rgSlow.RateGroupMemberOut[4] -> DataProducts.Subtopology.dpWriterSchedIn
      rgSlow.RateGroupMemberOut[5] -> DataProducts.Subtopology.dpMgrSchedIn
      rgSlow.RateGroupMemberOut[6] -> FileHandling.Subtopology.fileManagerSchedIn
      rgSlow.RateGroupMemberOut[7] -> systemResources.run
      rgSlow.RateGroupMemberOut[8] -> xband.schedIn
      rgSlow.RateGroupMemberOut[9] -> antennaDeployer.schedIn
      rgSlow.RateGroupMemberOut[10] -> safingSeq.schedIn
      rgSlow.RateGroupMemberOut[11] -> frameBufferManager.schedIn
    }

    connections Communications {
      # S-band radio buffer allocations
      sband.allocate   -> ComCcsds.Subtopology.commsBufferGetCallee
      sband.deallocate -> ComCcsds.Subtopology.commsBufferSendIn

      # Uplink
      sband.$recv                              -> ComCcsds.Subtopology.drvReceiveIn
      ComCcsds.Subtopology.drvReceiveReturnOut -> sband.recvReturnIn

      # Downlink
      ComCcsds.Subtopology.drvSendOut -> sband.$send
      sband.ready                     -> ComCcsds.Subtopology.drvConnected
    }

    connections ComCcsds_CdhCore {
      CdhCore.Subtopology.eventsPktSend  -> ComCcsds.Subtopology.comPacketQueueIn[ComCcsds.Ports_ComPacketQueue.EVENTS]
      CdhCore.Subtopology.tlmSendPktSend -> ComCcsds.Subtopology.comPacketQueueIn[ComCcsds.Ports_ComPacketQueue.TELEMETRY]
      ComCcsds.Subtopology.commandOut    -> CdhCore.Subtopology.seqCmdBuff
      CdhCore.Subtopology.seqCmdStatus   -> ComCcsds.Subtopology.cmdResponseIn
    }

    connections ComCcsds_FileHandling {
      FileHandling.Subtopology.fileDownlinkBufferSendOut -> ComCcsds.Subtopology.bufferQueueIn[ComCcsds.Ports_ComBufferQueue.FILE]
      ComCcsds.Subtopology.bufferReturnOut[ComCcsds.Ports_ComBufferQueue.FILE] -> FileHandling.Subtopology.fileDownlinkBufferReturn
      ComCcsds.Subtopology.fileUplinkOut               -> FileHandling.Subtopology.fileUplinkBufferSendIn
      FileHandling.Subtopology.fileUplinkBufferSendOut -> ComCcsds.Subtopology.fileUplinkReturnIn
    }

    connections FileHandling_DataProducts {
      DataProducts.Subtopology.dpCatFileOut             -> FileHandling.Subtopology.fileDownlinkSendFile
      FileHandling.Subtopology.fileDownlinkFileComplete -> DataProducts.Subtopology.dpCatFileDone
    }

    connections Sequencing {
      cmdSeq.comCmdOut                 -> CdhCore.Subtopology.seqCmdBuff
      CdhCore.Subtopology.seqCmdStatus -> cmdSeq.cmdResponseIn
      safingSeq.comCmdOut              -> CdhCore.Subtopology.seqCmdBuff
      CdhCore.Subtopology.seqCmdStatus -> safingSeq.cmdResponseIn
    }

    connections Modes {
      modeManager.modeOut[0] -> Gnc.Subtopology.guidanceModeIn
      modeManager.modeOut[1] -> Gnc.Subtopology.starTrackerModeIn
      modeManager.modeOut[2] -> thermalController.modeIn
      modeManager.modeOut[3] -> payloadManager.modeIn
      modeManager.modeOut[4] -> xband.modeIn
      modeManager.modeOut[5] -> linkManager.modeIn
      faultMonitor.modeRequestOut      -> modeManager.modeRequestIn[0]
      Eps.Subtopology.modeRequestOut   -> modeManager.modeRequestIn[1]
    }

    connections FaultProtection {
      Gnc.Subtopology.imuFaultOut         -> faultMonitor.faultIn[0]
      Gnc.Subtopology.starTrackerFaultOut -> faultMonitor.faultIn[1]
      Gnc.Subtopology.estimatorFaultOut   -> faultMonitor.faultIn[2]
      Gnc.Subtopology.controllerFaultOut  -> faultMonitor.faultIn[3]
      Eps.Subtopology.batteryFaultOut     -> faultMonitor.faultIn[4]
      Eps.Subtopology.pduFaultOut         -> faultMonitor.faultIn[5]
      thermalController.faultOut          -> faultMonitor.faultIn[6]
      imager.faultOut                     -> faultMonitor.faultIn[7]
      xband.faultOut                      -> faultMonitor.faultIn[8]
      faultMonitor.safingSeqRunOut        -> safingSeq.seqRunIn
      watchdog.kickOut                    -> watchdogGpio.gpioWrite
    }

    connections PowerManagement {
      Gnc.Subtopology.orbitOut[2] -> Eps.Subtopology.orbitIn
      Eps.Subtopology.powerStateOut[0] -> thermalController.powerStateIn
      Eps.Subtopology.powerStateOut[1] -> payloadManager.powerStateIn
      Eps.Subtopology.powerStateOut[2] -> linkManager.powerStateIn
      thermalController.switchRequestOut -> Eps.Subtopology.switchRequestIn[0]
      payloadManager.switchRequestOut    -> Eps.Subtopology.switchRequestIn[1]
      linkManager.switchRequestOut[0]    -> Eps.Subtopology.switchRequestIn[2]
      linkManager.switchRequestOut[1]    -> Eps.Subtopology.switchRequestIn[3]
    }

    connections ThermalControl {
      thermistorBank.i2cOut -> thermalI2c.writeRead
      thermistorBank.temperatureOut[0] -> thermalController.temperatureIn[0]
      thermistorBank.temperatureOut[1] -> thermalController.temperatureIn[1]
      thermistorBank.temperatureOut[2] -> thermalController.temperatureIn[2]
      thermistorBank.temperatureOut[3] -> thermalController.temperatureIn[3]
      thermalController.heaterOut[0] -> heaterBattery.heaterIn
      thermalController.heaterOut[1] -> heaterPayload.heaterIn
      thermalController.heaterOut[2] -> heaterAvionics.heaterIn
      thermalController.heaterOut[3] -> heaterPropulsion.heaterIn
      heaterBattery.gpioOut    -> heaterBatteryGpio.gpioWrite
      heaterPayload.gpioOut    -> heaterPayloadGpio.gpioWrite
      heaterAvionics.gpioOut   -> heaterAvionicsGpio.gpioWrite
      heaterPropulsion.gpioOut -> heaterPropulsionGpio.gpioWrite
    }

    connections Imaging {
      Gnc.Subtopology.attitudeOut[2] -> payloadManager.attitudeIn
      Gnc.Subtopology.orbitOut[3] -> payloadManager.orbitIn
      payloadManager.captureOut -> imager.captureIn
      imager.spiOut   -> payloadSpi.SpiWriteRead
      imager.allocate -> frameBufferManager.bufferGetCallee
      imager.frameOut -> imageCompressor.frameIn
      imageCompressor.deallocate -> frameBufferManager.bufferSendIn

      # Compressed images are stored as data products
      imageCompressor.productGetOut     -> DataProducts.Subtopology.productGetIn
      imageCompressor.productRequestOut -> DataProducts.Subtopology.productRequestIn
      DataProducts.Subtopology.productResponseOut -> imageCompressor.productRecvIn
      imageCompressor.productSendOut    -> DataProducts.Subtopology.productSendIn
    }

    connections RadioLinks {
      sband.spiOut -> radioSpi.SpiWriteRead
      xband.spiOut -> radioSpi.SpiWriteRead
      sband.linkStatusOut -> linkManager.linkStatusIn
      Gnc.Subtopology.attitudeOut[3] -> linkManager.attitudeIn
      antennaDeployer.burnWireOut -> antennaGpio.gpioWrite
    }

  }

}
