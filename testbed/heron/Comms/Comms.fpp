@ Radio hardware and link management
module Comms {

  @ Radio link status
  port LinkStatus(locked: bool, rssiDbm: F32)

  @ S-band transceiver for command and telemetry
  passive component SBandTransceiver {
    include "../Common/StdPorts.fppi"
    @ Byte stream driver interface used by the framing stack
    import Drv.ByteStreamDriver
    output port allocate: Fw.BufferGet
    output port deallocate: Fw.BufferSend
    output port spiOut: Drv.SpiWriteRead
    output port linkStatusOut: Comms.LinkStatus
    @ Received signal strength
    telemetry RssiDbm: F32
  }

  @ X-band transmitter for payload data downlink
  queued component XBandTransmitter {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    sync input port schedIn: Svc.Sched
    async input port phaseIn: Mission.PhaseChange
    output port spiOut: Drv.SpiWriteRead
    output port faultOut: Mission.FaultReport
    @ Amplifier temperature
    telemetry PaTempC: F32
    @ Set the transmit power
    async command SET_POWER(dBm: F32)
  }

  @ Points the high-gain antenna at Earth
  active component AntennaGimbal {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port schedIn: Svc.Sched drop
    @ Navigation state, used to compute the Earth vector
    async input port stateIn: Nav.NavState
    output port i2cOut: Drv.I2c
    @ Pointing error
    telemetry PointingErrorDeg: F32
    @ Stow the antenna
    async command STOW
  }

  @ Manages ground contacts and radio power
  active component LinkManager {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port phaseIn: Mission.PhaseChange
    async input port linkStatusIn: Comms.LinkStatus
    async input port powerStateIn: Eps.PowerState
    @ Ask the EPS to power the radios
    output port switchRequestOut: [2] Eps.SwitchCmd
    @ Seconds since the last ground contact
    telemetry SecondsSinceContact: U32
    @ No contact for too long
    event ContactTimeout(seconds: U32) severity warning high format "No contact for {} s"
  }

}
