module Kestrel {

  # ----------------------------------------------------------------------
  # Base ID convention: 0xDSSCCxxx
  #   D = deployment, SS = subsystem, CC = component
  #   0x01-0x05 are the F Prime core subtopologies, 0x20 Gnc, 0x21 Eps
  # ----------------------------------------------------------------------

  module Default {
    constant QUEUE_SIZE = 10
    constant STACK_SIZE = 64 * 1024
  }

  # ----------------------------------------------------------------------
  # Core services
  # ----------------------------------------------------------------------

  instance linuxTimer: Svc.LinuxTimer base id 0x30000000
  instance rateGroupDriver: Svc.RateGroupDriver base id 0x30001000
  instance rg1Hz: Svc.ActiveRateGroup base id 0x30002000 \
    queue size Default.QUEUE_SIZE stack size Default.STACK_SIZE priority 43
  instance rgSlow: Svc.ActiveRateGroup base id 0x30003000 \
    queue size Default.QUEUE_SIZE stack size Default.STACK_SIZE priority 41
  instance posixTime: Svc.PosixTime base id 0x30004000
  instance systemResources: Svc.SystemResources base id 0x30005000
  instance cmdSeq: Svc.CmdSequencer base id 0x30006000 \
    queue size Default.QUEUE_SIZE stack size Default.STACK_SIZE priority 30
  instance safingSeq: Svc.CmdSequencer base id 0x30007000 \
    queue size Default.QUEUE_SIZE stack size Default.STACK_SIZE priority 48

  # ----------------------------------------------------------------------
  # Mode management and fault protection
  # ----------------------------------------------------------------------

  instance modeManager: Fsw.ModeManager base id 0x31000000 \
    queue size Default.QUEUE_SIZE stack size Default.STACK_SIZE priority 50
  instance faultMonitor: Fsw.FaultMonitor base id 0x31001000 \
    queue size 30
  instance watchdog: Fsw.Watchdog base id 0x31002000
  instance watchdogGpio: Drv.LinuxGpioDriver base id 0x31003000

  # ----------------------------------------------------------------------
  # Thermal control
  # ----------------------------------------------------------------------

  instance thermalI2c: Drv.LinuxI2cDriver base id 0x32000000
  instance thermistorBank: Thermal.ThermistorBank base id 0x32001000
  instance thermalController: Thermal.ThermalController base id 0x32002000 \
    queue size Default.QUEUE_SIZE stack size Default.STACK_SIZE priority 35
  instance heaterBattery: Thermal.Heater base id 0x32003000
  instance heaterPayload: Thermal.Heater base id 0x32004000
  instance heaterAvionics: Thermal.Heater base id 0x32005000
  instance heaterPropulsion: Thermal.Heater base id 0x32006000
  instance heaterBatteryGpio: Drv.LinuxGpioDriver base id 0x32007000
  instance heaterPayloadGpio: Drv.LinuxGpioDriver base id 0x32008000
  instance heaterAvionicsGpio: Drv.LinuxGpioDriver base id 0x32009000
  instance heaterPropulsionGpio: Drv.LinuxGpioDriver base id 0x3200A000

  # ----------------------------------------------------------------------
  # Payload
  # ----------------------------------------------------------------------

  instance payloadSpi: Drv.LinuxSpiDriver base id 0x33000000
  instance imager: Payload.Imager base id 0x33001000 \
    queue size Default.QUEUE_SIZE stack size 256 * 1024 priority 32
  instance imageCompressor: Payload.ImageCompressor base id 0x33002000 \
    queue size Default.QUEUE_SIZE stack size 256 * 1024 priority 25
  instance payloadManager: Payload.PayloadManager base id 0x33003000 \
    queue size Default.QUEUE_SIZE stack size Default.STACK_SIZE priority 33
  instance frameBufferManager: Svc.BufferManager base id 0x33004000

  # ----------------------------------------------------------------------
  # Radios
  # ----------------------------------------------------------------------

  instance radioSpi: Drv.LinuxSpiDriver base id 0x34000000
  instance sband: Comms.SBandRadio base id 0x34001000
  instance xband: Comms.XBandTransmitter base id 0x34002000 \
    queue size Default.QUEUE_SIZE
  instance linkManager: Comms.LinkManager base id 0x34003000 \
    queue size Default.QUEUE_SIZE stack size Default.STACK_SIZE priority 38
  instance antennaDeployer: Comms.AntennaDeployer base id 0x34004000
  instance antennaGpio: Drv.LinuxGpioDriver base id 0x34005000

}
