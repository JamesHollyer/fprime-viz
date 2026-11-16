module Payloads {

  constant BASE_ID = 0x25000000
  constant QUEUE_SIZE = 10

  instance payloadRateGroup: Svc.ActiveRateGroup base id BASE_ID + 0x00000 \
    queue size QUEUE_SIZE stack size 64 * 1024 priority 30
  instance payloadManager: Payloads.PayloadManager base id BASE_ID + 0x01000 \
    queue size 30 stack size 128 * 1024 priority 34
  instance dataRouter: Payloads.PayloadDataRouter base id BASE_ID + 0x02000 \
    queue size 40 stack size 256 * 1024 priority 28

  # Ten science payloads, each behind the same payload interface component
  instance heatProbe: Payloads.PayloadInterface base id BASE_ID + 0x10000 queue size QUEUE_SIZE
  instance regolithSampler: Payloads.PayloadInterface base id BASE_ID + 0x11000 queue size QUEUE_SIZE
  instance retroreflector: Payloads.PayloadInterface base id BASE_ID + 0x12000 queue size QUEUE_SIZE
  instance adhesionExperiment: Payloads.PayloadInterface base id BASE_ID + 0x13000 queue size QUEUE_SIZE
  instance radHardComputer: Payloads.PayloadInterface base id BASE_ID + 0x14000 queue size QUEUE_SIZE
  instance dustShield: Payloads.PayloadInterface base id BASE_ID + 0x15000 queue size QUEUE_SIZE
  instance xrayImager: Payloads.PayloadInterface base id BASE_ID + 0x16000 queue size QUEUE_SIZE
  instance magneticSounder: Payloads.PayloadInterface base id BASE_ID + 0x17000 queue size QUEUE_SIZE
  instance gnssReceiver: Payloads.PayloadInterface base id BASE_ID + 0x18000 queue size QUEUE_SIZE
  instance plumeCameras: Payloads.PayloadInterface base id BASE_ID + 0x19000 queue size QUEUE_SIZE

  @ Payload accommodation: power, commanding and data for the hosted payloads
  topology Subtopology {

    instance payloadRateGroup
    instance payloadManager
    instance dataRouter
    instance heatProbe
    instance regolithSampler
    instance retroreflector
    instance adhesionExperiment
    instance radHardComputer
    instance dustShield
    instance xrayImager
    instance magneticSounder
    instance gnssReceiver
    instance plumeCameras

    connections PayloadScheduling {
      payloadRateGroup.RateGroupMemberOut[0] -> payloadManager.schedIn
      payloadRateGroup.RateGroupMemberOut[1] -> heatProbe.schedIn
      payloadRateGroup.RateGroupMemberOut[2] -> regolithSampler.schedIn
      payloadRateGroup.RateGroupMemberOut[3] -> retroreflector.schedIn
      payloadRateGroup.RateGroupMemberOut[4] -> adhesionExperiment.schedIn
      payloadRateGroup.RateGroupMemberOut[5] -> radHardComputer.schedIn
      payloadRateGroup.RateGroupMemberOut[6] -> dustShield.schedIn
      payloadRateGroup.RateGroupMemberOut[7] -> xrayImager.schedIn
      payloadRateGroup.RateGroupMemberOut[8] -> magneticSounder.schedIn
      payloadRateGroup.RateGroupMemberOut[9] -> gnssReceiver.schedIn
      payloadRateGroup.RateGroupMemberOut[10] -> plumeCameras.schedIn
    }

    connections PayloadControl {
      payloadManager.enableOut[0] -> heatProbe.enableIn
      payloadManager.enableOut[1] -> regolithSampler.enableIn
      payloadManager.enableOut[2] -> retroreflector.enableIn
      payloadManager.enableOut[3] -> adhesionExperiment.enableIn
      payloadManager.enableOut[4] -> radHardComputer.enableIn
      payloadManager.enableOut[5] -> dustShield.enableIn
      payloadManager.enableOut[6] -> xrayImager.enableIn
      payloadManager.enableOut[7] -> magneticSounder.enableIn
      payloadManager.enableOut[8] -> gnssReceiver.enableIn
      payloadManager.enableOut[9] -> plumeCameras.enableIn
      heatProbe.powerRequestOut -> payloadManager.powerRequestIn[0]
      regolithSampler.powerRequestOut -> payloadManager.powerRequestIn[1]
      retroreflector.powerRequestOut -> payloadManager.powerRequestIn[2]
      adhesionExperiment.powerRequestOut -> payloadManager.powerRequestIn[3]
      radHardComputer.powerRequestOut -> payloadManager.powerRequestIn[4]
      dustShield.powerRequestOut -> payloadManager.powerRequestIn[5]
      xrayImager.powerRequestOut -> payloadManager.powerRequestIn[6]
      magneticSounder.powerRequestOut -> payloadManager.powerRequestIn[7]
      gnssReceiver.powerRequestOut -> payloadManager.powerRequestIn[8]
      plumeCameras.powerRequestOut -> payloadManager.powerRequestIn[9]
    }

    connections PayloadData {
      heatProbe.dataOut -> dataRouter.dataIn[0]
      regolithSampler.dataOut -> dataRouter.dataIn[1]
      retroreflector.dataOut -> dataRouter.dataIn[2]
      adhesionExperiment.dataOut -> dataRouter.dataIn[3]
      radHardComputer.dataOut -> dataRouter.dataIn[4]
      dustShield.dataOut -> dataRouter.dataIn[5]
      xrayImager.dataOut -> dataRouter.dataIn[6]
      magneticSounder.dataOut -> dataRouter.dataIn[7]
      gnssReceiver.dataOut -> dataRouter.dataIn[8]
      plumeCameras.dataOut -> dataRouter.dataIn[9]
    }

    @ 1 Hz cycle
    port cycleIn = payloadRateGroup.CycleIn
    port phaseIn = payloadManager.phaseIn
    port powerStateIn = payloadManager.powerStateIn
    port switchRequestOut = payloadManager.switchRequestOut
    port faultOut = payloadManager.faultOut

  }

}
