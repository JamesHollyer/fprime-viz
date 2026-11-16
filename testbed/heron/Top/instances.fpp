module Heron {

  # ----------------------------------------------------------------------
  # Base ID convention: 0xDSSCCxxx
  #   0x01-0x05 F Prime core subtopologies
  #   0x20 Nav, 0x21 Gnc, 0x22 Prop, 0x23 Eps, 0x24 Thermal, 0x25 Payloads
  #   0x30 and up: instances declared here
  # ----------------------------------------------------------------------

  module Default {
    constant QUEUE_SIZE = 10
    constant STACK_SIZE = 128 * 1024
  }

  # ----------------------------------------------------------------------
  # Core services
  # ----------------------------------------------------------------------

  instance linuxTimer: Svc.LinuxTimer base id 0x30000000
  instance rateGroupDriver: Svc.RateGroupDriver base id 0x30001000
  instance rg10Hz: Svc.ActiveRateGroup base id 0x30002000 \
    queue size Default.QUEUE_SIZE stack size Default.STACK_SIZE priority 54
  instance rg1Hz: Svc.ActiveRateGroup base id 0x30003000 \
    queue size Default.QUEUE_SIZE stack size Default.STACK_SIZE priority 43
  instance rgSlow: Svc.ActiveRateGroup base id 0x30004000 \
    queue size Default.QUEUE_SIZE stack size Default.STACK_SIZE priority 41
  instance posixTime: Svc.PosixTime base id 0x30005000
  instance systemResources: Svc.SystemResources base id 0x30006000
  instance cmdSeq: Svc.CmdSequencer base id 0x30007000 \
    queue size Default.QUEUE_SIZE stack size Default.STACK_SIZE priority 30
  instance safingSeq: Svc.CmdSequencer base id 0x30008000 \
    queue size Default.QUEUE_SIZE stack size Default.STACK_SIZE priority 52
  instance descentSeq: Svc.CmdSequencer base id 0x30009000 \
    queue size Default.QUEUE_SIZE stack size Default.STACK_SIZE priority 63

  # ----------------------------------------------------------------------
  # Mission phase and fault protection
  # ----------------------------------------------------------------------

  instance phaseManager: Mission.PhaseManager base id 0x31000000 \
    queue size 20 stack size Default.STACK_SIZE priority 61
  instance faultProtection: Mission.FaultProtection base id 0x31001000 \
    queue size 40 stack size Default.STACK_SIZE priority 59
  instance watchdog: Mission.Watchdog base id 0x31002000
  instance watchdogGpio: Drv.LinuxGpioDriver base id 0x31003000

  # ----------------------------------------------------------------------
  # Radios
  # ----------------------------------------------------------------------

  instance radioSpi: Drv.LinuxSpiDriver base id 0x32000000
  instance gimbalI2c: Drv.LinuxI2cDriver base id 0x32001000
  instance sband: Comms.SBandTransceiver base id 0x32002000
  instance xband: Comms.XBandTransmitter base id 0x32003000 \
    queue size Default.QUEUE_SIZE
  instance antennaGimbal: Comms.AntennaGimbal base id 0x32004000 \
    queue size Default.QUEUE_SIZE stack size Default.STACK_SIZE priority 36
  instance linkManager: Comms.LinkManager base id 0x32005000 \
    queue size Default.QUEUE_SIZE stack size Default.STACK_SIZE priority 38

  # ----------------------------------------------------------------------
  # Landing gear
  # ----------------------------------------------------------------------

  instance legDeployer: Landing.LegDeployer base id 0x33000000
  instance legReleaseGpio: Drv.LinuxGpioDriver base id 0x33001000
  instance footpadGpio: Drv.LinuxGpioDriver base id 0x33002000
  instance touchdownSensor0: Landing.TouchdownSensor base id 0x33003000
  instance touchdownSensor1: Landing.TouchdownSensor base id 0x33004000
  instance touchdownSensor2: Landing.TouchdownSensor base id 0x33005000
  instance touchdownSensor3: Landing.TouchdownSensor base id 0x33006000
  instance touchdownMonitor: Landing.TouchdownMonitor base id 0x33007000 \
    queue size 20 stack size Default.STACK_SIZE priority 68

}
