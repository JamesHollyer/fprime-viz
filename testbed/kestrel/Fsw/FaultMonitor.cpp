// ======================================================================
// \title  FaultMonitor.cpp
// \brief  cpp file for FaultMonitor component implementation class
// ======================================================================

#include "Fsw/FaultMonitor.hpp"

#include <cmath>

namespace Fsw {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

FaultMonitor ::FaultMonitor(const char *const compName)
    : FaultMonitorComponentBase(compName) {}

FaultMonitor ::~FaultMonitor() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void FaultMonitor ::faultIn_handler(FwIndexType portNum, U32 faultId,
                                    const Fsw::FaultSeverity &faultSeverity) {
  this->m_faultCount++;
  if (faultSeverity != Fsw::FaultSeverity::CRITICAL) {
    return;
  }
  this->m_critical++;
  Fw::ParamValid valid;
  const U8 persistence = this->paramGet_PERSISTENCE(valid);
  if (!this->m_responded && this->m_critical >= persistence) {
    this->m_responded = true;
    this->log_WARNING_HI_ResponseTaken(faultId);
    this->modeRequestOut_out(0, Fsw::Mode::SAFE, faultId);
  }
}

void FaultMonitor ::pingIn_handler(FwIndexType portNum, U32 key) {
  this->pingOut_out(0, key);
}

void FaultMonitor ::schedIn_handler(FwIndexType portNum, U32 context) {
  while (this->doDispatch() == Fw::QueuedComponentBase::MSG_DISPATCH_OK) {
  }
  this->tlmWrite_FaultCount(this->m_faultCount);
}

// ----------------------------------------------------------------------
// Handler implementations for commands
// ----------------------------------------------------------------------

void FaultMonitor ::CLEAR_FAULTS_cmdHandler(FwOpcodeType opCode, U32 cmdSeq) {
  this->m_critical = 0;
  this->m_responded = false;
  this->cmdResponse_out(opCode, cmdSeq, Fw::CmdResponse::OK);
}

} // namespace Fsw
