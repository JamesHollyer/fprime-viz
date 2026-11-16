// ======================================================================
// \title  Imager.cpp
// \brief  cpp file for Imager component implementation class
// ======================================================================

#include "Payload/Imager.hpp"

#include <cmath>

namespace Payload {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

Imager ::Imager(const char *const compName) : ImagerComponentBase(compName) {}

Imager ::~Imager() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void Imager ::captureIn_handler(FwIndexType portNum, U32 exposureMs,
                                U32 imageId) {
  const FwSizeType frameSize = 2048;
  Fw::Buffer frame = this->allocate_out(0, frameSize);
  if (!frame.isValid() || frame.getSize() < frameSize) {
    this->log_WARNING_HI_CaptureFailed(imageId);
    this->faultOut_out(0, 0x3301, Fsw::FaultSeverity::ADVISORY);
    return;
  }
  // Simulated sensor readout: a gradient that depends on the exposure
  U8* const data = frame.getData();
  for (FwSizeType i = 0; i < frameSize; i++) {
    data[i] = static_cast<U8>((i * (exposureMs + 1U) + imageId) & 0xFFU);
  }
  frame.setSize(frameSize);
  this->m_frames++;
  this->tlmWrite_FramesCaptured(this->m_frames);
  this->frameOut_out(0, frame);
}

void Imager ::pingIn_handler(FwIndexType portNum, U32 key) {
  this->pingOut_out(0, key);
}

} // namespace Payload
