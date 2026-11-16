@ Imaging payload
module Payload {

  @ Request an image capture
  port CaptureRequest(exposureMs: U32, imageId: U32)

  @ Multispectral imager
  active component Imager {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    @ Capture request from the payload manager
    async input port captureIn: Payload.CaptureRequest
    output port spiOut: Drv.SpiWriteRead
    @ Raw frame to the compressor
    output port frameOut: Fw.BufferSend
    @ Frame buffer allocation
    output port allocate: Fw.BufferGet
    output port faultOut: Fsw.FaultReport
    @ Frames captured
    telemetry FramesCaptured: U32
    @ Capture failed
    event CaptureFailed(imageId: U32) severity warning high format "Capture {} failed"
  }

  @ Compresses frames and stores them as data products
  active component ImageCompressor {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    async input port frameIn: Fw.BufferSend
    @ Frame buffer return
    output port deallocate: Fw.BufferSend
    @ Data product ports
    product get port productGetOut
    product request port productRequestOut
    async product recv port productRecvIn
    product send port productSendOut
    @ Compression ratio achieved
    telemetry CompressionRatio: F32
    @ Compressed image
    product record ImageData: U8 array id 0
    @ Image container
    product container Image id 0 default priority 10
  }

  @ Plans and runs imaging passes
  active component PayloadManager {
    include "../Common/StdPorts.fppi"
    include "../Common/PingPorts.fppi"
    include "../Common/PrmPorts.fppi"
    async input port schedIn: Svc.Sched drop
    async input port modeIn: Fsw.ModeChange
    @ Attitude, used to confirm pointing before capture
    async input port attitudeIn: Gnc.AttitudeState
    @ Orbit state, used to schedule passes over targets
    async input port orbitIn: Gnc.OrbitState
    async input port powerStateIn: Eps.PowerState
    @ Capture requests to the imager
    output port captureOut: Payload.CaptureRequest
    @ Ask the EPS to power the payload
    output port switchRequestOut: Eps.SwitchCmd
    @ Default exposure
    param EXPOSURE_MS: U32 default 4
    @ Images taken this pass
    telemetry ImagesThisPass: U16
    @ Imaging pass started
    event PassStarted(targetId: U32) severity activity high format "Imaging pass over target {}"
    @ Take an image now
    async command CAPTURE_NOW(exposureMs: U32)
  }

}
