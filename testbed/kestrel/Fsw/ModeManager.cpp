// ======================================================================
// \title  ModeManager.cpp
// \brief  cpp file for ModeManager component implementation class
// ======================================================================

#include "Fsw/ModeManager.hpp"

#include <cmath>

namespace Fsw {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

ModeManager ::ModeManager(const char *const compName)
    : ModeManagerComponentBase(compName) {}

ModeManager ::~ModeManager() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void ModeManager ::modeRequestIn_handler(FwIndexType portNum,
                                         const Fsw::Mode &requestedMode,
                                         U32 reasonCode) {
  this->m_commanded = true;
  this->setMode(requestedMode);
}

void ModeManager ::pingIn_handler(FwIndexType portNum, U32 key) {
  this->pingOut_out(0, key);
}

void ModeManager ::schedIn_handler(FwIndexType portNum, U32 context) {
  this->m_ticks++;
  // Simulated boot timeline: detumble shortly after separation, then nominal operations
  if (!this->m_commanded) {
    if (this->m_ticks == 5) {
      this->setMode(Fsw::Mode::DETUMBLE);
    } else if (this->m_ticks == 20) {
      this->setMode(Fsw::Mode::NOMINAL);
    }
  }
  this->tlmWrite_CurrentMode(this->m_mode);
}

// ----------------------------------------------------------------------
// Handler implementations for commands
// ----------------------------------------------------------------------

void ModeManager ::SET_MODE_cmdHandler(FwOpcodeType opCode, U32 cmdSeq,
                                       const Fsw::Mode &newMode) {
  this->m_commanded = true;
  this->setMode(newMode);
  this->cmdResponse_out(opCode, cmdSeq, Fw::CmdResponse::OK);
}

void ModeManager ::setMode(const Fsw::Mode& newMode) {
  if (newMode == this->m_mode) {
    return;
  }
  const Fsw::Mode previous = this->m_mode;
  this->m_mode = newMode;
  this->log_ACTIVITY_HI_ModeChanged(newMode);
  for (FwIndexType i = 0; i < this->getNum_modeOut_OutputPorts(); i++) {
    if (this->isConnected_modeOut_OutputPort(i)) {
      this->modeOut_out(i, newMode, previous);
    }
  }
}

} // namespace Fsw
