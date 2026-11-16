@ Payload accommodation: power, commanding and data for the hosted payloads
module Payloads {

  @ Enable or disable a payload
  port PayloadEnable(enabled: bool)

  @ One block of payload data
  port PayloadData(payloadIndex: U8, data: Fw.Buffer)

  @ Standard interface to one hosted payload
  queued component PayloadInterface {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    sync input port schedIn: Svc.Sched
    @ Enable from the payload manager
    async input port enableIn: Payloads.PayloadEnable
    @ Data to the router
    output port dataOut: Payloads.PayloadData
    @ Power request to the payload manager
    output port powerRequestOut: Payloads.PayloadEnable
    @ Bytes received from the payload
    telemetry BytesReceived: U32
    @ Payload stopped responding
    event Unresponsive severity warning low format "Payload unresponsive"
    @ Send a raw command to the payload
    async command SEND_RAW(data: string size 80)
  }

  @ Schedules payload operations around power and mission phase
  active component PayloadManager {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    include "../Common/PrmPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port phaseIn: Mission.PhaseChange
    async input port powerStateIn: Eps.PowerState
    @ Power requests from the payloads
    async input port powerRequestIn: [10] Payloads.PayloadEnable
    @ Enables to the payloads
    output port enableOut: [10] Payloads.PayloadEnable
    @ Ask the EPS to power the payload rail
    output port switchRequestOut: Eps.SwitchCmd
    output port faultOut: Mission.FaultReport
    @ Payload power budget
    param POWER_BUDGET_W: F32 default 150.0
    @ Enabled payloads, as a bit mask
    telemetry EnabledMask: U16
    @ Enable or disable a payload
    async command SET_ENABLED(payloadIndex: U8, enabled: bool)
  }

  @ Stores payload data as data products for downlink
  active component PayloadDataRouter {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port dataIn: [10] Payloads.PayloadData
    product get port productGetOut
    product request port productRequestOut
    async product recv port productRecvIn
    product send port productSendOut
    @ Bytes stored
    telemetry BytesStored: U64
    @ Payload data block
    product record Block: U8 array id 0
    @ One container per payload pass
    product container PayloadPass id 0 default priority 20
  }

}
