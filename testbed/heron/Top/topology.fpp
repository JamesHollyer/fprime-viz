module Heron {

  @ Rate group driver outputs
  enum Ports_RateGroups {
    nav50Hz
    gnc25Hz
    rg10Hz
    rg1Hz
    rgSlow
    payloads1Hz
  }

  @ Heron: a fictional lunar lander with ten science payloads. A test system, not a real vehicle.
  deployment topology Heron {

    # ----------------------------------------------------------------------
    # Subtopologies
    # ----------------------------------------------------------------------

    instance CdhCore.Subtopology
    instance ComCcsds.Subtopology
    instance FileHandling.Subtopology
    instance DataProducts.Subtopology
    instance Gnc.Subtopology
    instance Prop.Subtopology
    instance Eps.Subtopology
    instance Thermal.Subtopology
    instance Payloads.Subtopology

    # ----------------------------------------------------------------------
    # Instances declared in the deployment
    # ----------------------------------------------------------------------

    instance linuxTimer
    instance rateGroupDriver
    instance rg10Hz
    instance rg1Hz
    instance rgSlow
    instance posixTime
    instance systemResources
    instance cmdSeq
    instance safingSeq
    instance descentSeq

    instance phaseManager
    instance faultProtection
    instance watchdog
    instance watchdogGpio

    instance radioSpi
    instance gimbalI2c
    instance sband
    instance xband
    instance antennaGimbal
    instance linkManager

    instance legDeployer
    instance legReleaseGpio
    instance footpadGpio
    instance touchdownSensor0
    instance touchdownSensor1
    instance touchdownSensor2
    instance touchdownSensor3
    instance touchdownMonitor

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

      # Subsystems that own their rate group
      rateGroupDriver.CycleOut[Ports_RateGroups.nav50Hz]     -> Gnc.Subtopology.navCycleIn
      rateGroupDriver.CycleOut[Ports_RateGroups.gnc25Hz]     -> Gnc.Subtopology.cycleIn
      rateGroupDriver.CycleOut[Ports_RateGroups.payloads1Hz] -> Payloads.Subtopology.cycleIn

      # 10 Hz
      rateGroupDriver.CycleOut[Ports_RateGroups.rg10Hz] -> rg10Hz.CycleIn
      rg10Hz.RateGroupMemberOut[0] -> Prop.Subtopology.engineSchedIn
      rg10Hz.RateGroupMemberOut[1] -> Prop.Subtopology.pressureSensorsSchedIn
      rg10Hz.RateGroupMemberOut[2] -> Prop.Subtopology.tankManagerSchedIn
      rg10Hz.RateGroupMemberOut[3] -> touchdownSensor0.schedIn
      rg10Hz.RateGroupMemberOut[4] -> touchdownSensor1.schedIn
      rg10Hz.RateGroupMemberOut[5] -> touchdownSensor2.schedIn
      rg10Hz.RateGroupMemberOut[6] -> touchdownSensor3.schedIn
      rg10Hz.RateGroupMemberOut[7] -> legDeployer.schedIn
      rg10Hz.RateGroupMemberOut[8] -> antennaGimbal.schedIn
      rg10Hz.RateGroupMemberOut[9] -> phaseManager.schedIn
      rg10Hz.RateGroupMemberOut[10] -> faultProtection.schedIn
      rg10Hz.RateGroupMemberOut[11] -> descentSeq.schedIn

      # 1 Hz
      rateGroupDriver.CycleOut[Ports_RateGroups.rg1Hz] -> rg1Hz.CycleIn
      rg1Hz.RateGroupMemberOut[0] -> CdhCore.Subtopology.tlmSendRun
      rg1Hz.RateGroupMemberOut[1] -> CdhCore.Subtopology.cmdDispRun
      rg1Hz.RateGroupMemberOut[2] -> ComCcsds.Subtopology.comQueueRun
      rg1Hz.RateGroupMemberOut[3] -> ComCcsds.Subtopology.aggregatorTimeout
      rg1Hz.RateGroupMemberOut[4] -> FileHandling.Subtopology.fileDownlinkRun
      rg1Hz.RateGroupMemberOut[5] -> Eps.Subtopology.batteryMonitorSchedIn
      rg1Hz.RateGroupMemberOut[6] -> Eps.Subtopology.solarArrayTopSchedIn
      rg1Hz.RateGroupMemberOut[7] -> Eps.Subtopology.solarArrayEastSchedIn
      rg1Hz.RateGroupMemberOut[8] -> Eps.Subtopology.solarArrayWestSchedIn
      rg1Hz.RateGroupMemberOut[9] -> Eps.Subtopology.powerManagerSchedIn
      rg1Hz.RateGroupMemberOut[10] -> Thermal.Subtopology.thermistorsASchedIn
      rg1Hz.RateGroupMemberOut[11] -> Thermal.Subtopology.thermistorsBSchedIn
      rg1Hz.RateGroupMemberOut[12] -> Thermal.Subtopology.controllerSchedIn
      rg1Hz.RateGroupMemberOut[13] -> watchdog.schedIn
      rg1Hz.RateGroupMemberOut[14] -> linkManager.schedIn
      rg1Hz.RateGroupMemberOut[15] -> cmdSeq.schedIn
      rg1Hz.RateGroupMemberOut[16] -> safingSeq.schedIn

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
      rgSlow.RateGroupMemberOut[9] -> Nav.cameraBufferManager.schedIn
    }

    connections Communications {
      sband.allocate   -> ComCcsds.Subtopology.commsBufferGetCallee
      sband.deallocate -> ComCcsds.Subtopology.commsBufferSendIn
      sband.$recv                              -> ComCcsds.Subtopology.drvReceiveIn
      ComCcsds.Subtopology.drvReceiveReturnOut -> sband.recvReturnIn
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
      descentSeq.comCmdOut             -> CdhCore.Subtopology.seqCmdBuff
      CdhCore.Subtopology.seqCmdStatus -> descentSeq.cmdResponseIn
      phaseManager.descentSeqRunOut    -> descentSeq.seqRunIn
      faultProtection.safingSeqRunOut  -> safingSeq.seqRunIn
    }

    connections MissionPhase {
      phaseManager.phaseOut[0]  -> Gnc.Subtopology.guidancePhaseIn
      phaseManager.phaseOut[1]  -> Gnc.Subtopology.descentPhaseIn
      phaseManager.phaseOut[2]  -> Nav.altimeter.phaseIn
      phaseManager.phaseOut[3]  -> Nav.lidar.phaseIn
      phaseManager.phaseOut[4]  -> Nav.trnCamera.phaseIn
      phaseManager.phaseOut[5]  -> Nav.hazardCamera.phaseIn
      phaseManager.phaseOut[6]  -> Nav.navFilter.phaseIn
      phaseManager.phaseOut[7]  -> Prop.Subtopology.enginePhaseIn
      phaseManager.phaseOut[8]  -> Prop.Subtopology.tankPhaseIn
      phaseManager.phaseOut[9]  -> Eps.Subtopology.phaseIn
      phaseManager.phaseOut[10] -> Thermal.Subtopology.phaseIn
      phaseManager.phaseOut[11] -> Payloads.Subtopology.phaseIn
      phaseManager.phaseOut[12] -> linkManager.phaseIn
      phaseManager.phaseOut[13] -> legDeployer.phaseIn
      phaseManager.phaseOut[14] -> xband.phaseIn
      faultProtection.phaseRequestOut -> phaseManager.phaseRequestIn[0]
      Eps.Subtopology.phaseRequestOut -> phaseManager.phaseRequestIn[1]
    }

    connections FaultProtection {
      Nav.imuA.faultOut                  -> faultProtection.faultIn[0]
      Nav.imuB.faultOut                  -> faultProtection.faultIn[1]
      Nav.starTrackerA.faultOut          -> faultProtection.faultIn[2]
      Nav.starTrackerB.faultOut          -> faultProtection.faultIn[3]
      Nav.altimeter.faultOut             -> faultProtection.faultIn[4]
      Nav.lidar.faultOut                 -> faultProtection.faultIn[5]
      Nav.trn.faultOut                   -> faultProtection.faultIn[6]
      Nav.navFilter.faultOut             -> faultProtection.faultIn[7]
      Gnc.Subtopology.descentFaultOut    -> faultProtection.faultIn[8]
      Gnc.Subtopology.controllerFaultOut -> faultProtection.faultIn[9]
      Prop.Subtopology.engineFaultOut    -> faultProtection.faultIn[10]
      Prop.Subtopology.tankFaultOut      -> faultProtection.faultIn[11]
      Eps.Subtopology.batteryFaultOut    -> faultProtection.faultIn[12]
      Eps.Subtopology.pduAFaultOut       -> faultProtection.faultIn[13]
      Eps.Subtopology.pduBFaultOut       -> faultProtection.faultIn[14]
      Thermal.Subtopology.faultOut       -> faultProtection.faultIn[15]
      Payloads.Subtopology.faultOut      -> faultProtection.faultIn[16]
      xband.faultOut                     -> faultProtection.faultIn[17]
      touchdownMonitor.faultOut          -> faultProtection.faultIn[18]
      faultProtection.stringSelectOut[0] -> Nav.imuSelector.selectIn
      faultProtection.stringSelectOut[1] -> Eps.Subtopology.stringSelectIn
      watchdog.kickOut                   -> watchdogGpio.gpioWrite
    }

    connections Propulsion {
      Gnc.Subtopology.pulseOut[0] -> Prop.Subtopology.rcs0PulseIn
      Gnc.Subtopology.pulseOut[1] -> Prop.Subtopology.rcs1PulseIn
      Gnc.Subtopology.pulseOut[2] -> Prop.Subtopology.rcs2PulseIn
      Gnc.Subtopology.pulseOut[3] -> Prop.Subtopology.rcs3PulseIn
      Gnc.Subtopology.pulseOut[4] -> Prop.Subtopology.rcs4PulseIn
      Gnc.Subtopology.pulseOut[5] -> Prop.Subtopology.rcs5PulseIn
      Gnc.Subtopology.pulseOut[6] -> Prop.Subtopology.rcs6PulseIn
      Gnc.Subtopology.pulseOut[7] -> Prop.Subtopology.rcs7PulseIn
      Gnc.Subtopology.throttleOut -> Prop.Subtopology.throttleIn
      Prop.Subtopology.propStateOut -> Gnc.Subtopology.propStateIn
    }

    connections Touchdown {
      touchdownSensor0.gpioReadOut -> footpadGpio.gpioRead
      touchdownSensor1.gpioReadOut -> footpadGpio.gpioRead
      touchdownSensor2.gpioReadOut -> footpadGpio.gpioRead
      touchdownSensor3.gpioReadOut -> footpadGpio.gpioRead
      touchdownSensor0.contactOut -> touchdownMonitor.contactIn[0]
      touchdownSensor1.contactOut -> touchdownMonitor.contactIn[1]
      touchdownSensor2.contactOut -> touchdownMonitor.contactIn[2]
      touchdownSensor3.contactOut -> touchdownMonitor.contactIn[3]
      Gnc.Subtopology.navStateOut[5]   -> touchdownMonitor.stateIn
      touchdownMonitor.engineCutoffOut -> Prop.Subtopology.engineCutoffIn
      touchdownMonitor.touchdownOut    -> phaseManager.touchdownIn
      legDeployer.releaseOut[0] -> legReleaseGpio.gpioWrite
      legDeployer.releaseOut[1] -> legReleaseGpio.gpioWrite
      legDeployer.releaseOut[2] -> legReleaseGpio.gpioWrite
      legDeployer.releaseOut[3] -> legReleaseGpio.gpioWrite
    }

    connections PowerManagement {
      Eps.Subtopology.powerStateOut[0] -> Thermal.Subtopology.powerStateIn
      Eps.Subtopology.powerStateOut[1] -> Payloads.Subtopology.powerStateIn
      Eps.Subtopology.powerStateOut[2] -> linkManager.powerStateIn
      Thermal.Subtopology.switchRequestOut  -> Eps.Subtopology.switchRequestIn[0]
      Payloads.Subtopology.switchRequestOut -> Eps.Subtopology.switchRequestIn[1]
      linkManager.switchRequestOut[0]       -> Eps.Subtopology.switchRequestIn[2]
      linkManager.switchRequestOut[1]       -> Eps.Subtopology.switchRequestIn[3]
    }

    connections PayloadDownlink {
      # Payload data is stored as data products
      Payloads.dataRouter.productGetOut     -> DataProducts.Subtopology.productGetIn
      Payloads.dataRouter.productRequestOut -> DataProducts.Subtopology.productRequestIn
      DataProducts.Subtopology.productResponseOut -> Payloads.dataRouter.productRecvIn
      Payloads.dataRouter.productSendOut    -> DataProducts.Subtopology.productSendIn
    }

    connections RadioLinks {
      sband.spiOut -> radioSpi.SpiWriteRead
      xband.spiOut -> radioSpi.SpiWriteRead
      sband.linkStatusOut -> linkManager.linkStatusIn
      Gnc.Subtopology.navStateOut[6] -> antennaGimbal.stateIn
      antennaGimbal.i2cOut -> gimbalI2c.write
    }

  }

}
