@ Radio hardware and link management
module Comms {

  @ Radio link status
  port LinkStatus(locked: bool, rssiDbm: F32)

  @ S-band transceiver for command and telemetry
  passive component SBandRadio {
    include "../Common/StdPorts.fppi"
    @ Byte stream driver interface used by the framing stack
    import Drv.ByteStreamDriver
    @ Buffer allocation for received data
    output port allocate: Fw.BufferGet
    @ Buffer return
    output port deallocate: Fw.BufferSend
    output port spiOut: Drv.SpiWriteRead
    @ Link status
    output port linkStatusOut: Comms.LinkStatus
    @ Received signal strength
    telemetry RssiDbm: F32
  }

  @ X-band transmitter for payload data downlink
  queued component XBandTransmitter {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    sync input port schedIn: Svc.Sched
    async input port modeIn: Fsw.ModeChange
    output port spiOut: Drv.SpiWriteRead
    output port faultOut: Fsw.FaultReport
    @ Transmitter temperature
    telemetry PaTempC: F32
    @ Set the transmit power
    async command SET_POWER(dBm: F32)
  }

  @ Manages ground contacts and radio power
  active component LinkManager {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port linkStatusIn: Comms.LinkStatus
    async input port modeIn: Fsw.ModeChange
    @ Attitude, used to check antenna pointing
    async input port attitudeIn: Gnc.AttitudeState
    async input port powerStateIn: Eps.PowerState
    @ Ask the EPS to power the radios
    output port switchRequestOut: [2] Eps.SwitchCmd
    @ Seconds since the last ground contact
    telemetry SecondsSinceContact: U32
    @ Contact started
    event ContactStarted severity activity high format "Ground contact started"
    @ Loss of contact timeout
    event ContactTimeout(seconds: U32) severity warning high format "No contact for {} s"
  }

  @ One-shot antenna deployment
  passive component AntennaDeployer {
    include "../Common/StdPorts.fppi"
    sync input port schedIn: Svc.Sched
    @ Burn wire enable
    output port burnWireOut: Drv.GpioWrite
    @ Deployment state
    telemetry Deployed: bool
    @ Fire the burn wire
    sync command DEPLOY
  }

}
