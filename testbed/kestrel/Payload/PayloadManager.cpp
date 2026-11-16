// ======================================================================
// \title  PayloadManager.cpp
// \brief  cpp file for PayloadManager component implementation class
// ======================================================================

#include "Payload/PayloadManager.hpp"

#include <cmath>

namespace Payload {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

PayloadManager ::PayloadManager(const char *const compName)
    : PayloadManagerComponentBase(compName) {}

PayloadManager ::~PayloadManager() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void PayloadManager ::attitudeIn_handler(FwIndexType portNum, F64 q0, F64 q1,
                                         F64 q2, F64 q3, F32 rateX, F32 rateY,
                                         F32 rateZ, bool converged) {
}

void PayloadManager ::modeIn_handler(FwIndexType portNum,
                                     const Fsw::Mode &newMode,
                                     const Fsw::Mode &previousMode) {
  const bool wasImaging = (this->m_mode == Fsw::Mode::IMAGING);
  const bool imaging = (newMode == Fsw::Mode::IMAGING);
  this->m_mode = newMode;
  if (imaging && !wasImaging) {
    this->m_images = 0;
    this->m_targetId++;
    this->switchRequestOut_out(0, Eps::Channel::PAYLOAD, true);
    this->log_ACTIVITY_HI_PassStarted(this->m_targetId);
  } else if (!imaging && wasImaging) {
    this->switchRequestOut_out(0, Eps::Channel::PAYLOAD, false);
  }
}

void PayloadManager ::orbitIn_handler(FwIndexType portNum, F64 posX, F64 posY,
                                      F64 posZ, F64 velX, F64 velY, F64 velZ,
                                      bool inEclipse) {
}

void PayloadManager ::pingIn_handler(FwIndexType portNum, U32 key) {
  this->pingOut_out(0, key);
}

void PayloadManager ::powerStateIn_handler(FwIndexType portNum,
                                           F32 stateOfCharge, F32 marginW,
                                           bool inEclipse) {
  this->m_powerOk = stateOfCharge > 0.35f;
}

void PayloadManager ::schedIn_handler(FwIndexType portNum, U32 context) {
  this->m_ticks++;
  if (this->m_mode == Fsw::Mode::IMAGING && this->m_powerOk && this->m_ticks % 5 == 0) {
    Fw::ParamValid valid;
    this->capture(this->paramGet_EXPOSURE_MS(valid));
  }
  this->tlmWrite_ImagesThisPass(this->m_images);
}

// ----------------------------------------------------------------------
// Handler implementations for commands
// ----------------------------------------------------------------------

void PayloadManager ::CAPTURE_NOW_cmdHandler(FwOpcodeType opCode, U32 cmdSeq,
                                             U32 exposureMs) {
  this->capture(exposureMs);
  this->cmdResponse_out(opCode, cmdSeq, Fw::CmdResponse::OK);
}

void PayloadManager ::capture(U32 exposureMs) {
  this->m_imageId++;
  this->m_images++;
  this->captureOut_out(0, exposureMs, this->m_imageId);
}

} // namespace Payload
