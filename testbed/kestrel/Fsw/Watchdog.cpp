// ======================================================================
// \title  Watchdog.cpp
// \brief  cpp file for Watchdog component implementation class
// ======================================================================

#include "Fsw/Watchdog.hpp"

#include <cmath>

namespace Fsw {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

Watchdog ::Watchdog(const char *const compName)
    : WatchdogComponentBase(compName) {}

Watchdog ::~Watchdog() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void Watchdog ::schedIn_handler(FwIndexType portNum, U32 context) {
  if (this->m_forceReset) {
    return;
  }
  this->m_level = !this->m_level;
  (void)this->kickOut_out(0, this->m_level ? Fw::Logic::HIGH : Fw::Logic::LOW);
}

// ----------------------------------------------------------------------
// Handler implementations for commands
// ----------------------------------------------------------------------

void Watchdog ::FORCE_RESET_cmdHandler(FwOpcodeType opCode, U32 cmdSeq) {
  this->m_forceReset = true;
  this->cmdResponse_out(opCode, cmdSeq, Fw::CmdResponse::OK);
}

} // namespace Fsw
