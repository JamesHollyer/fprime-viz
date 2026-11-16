// ======================================================================
// \title  StarTracker.cpp
// \brief  cpp file for StarTracker component implementation class
// ======================================================================

#include "Gnc/StarTracker.hpp"

#include <cmath>

namespace Gnc {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

StarTracker ::StarTracker(const char *const compName)
    : StarTrackerComponentBase(compName) {}

StarTracker ::~StarTracker() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void StarTracker ::modeIn_handler(FwIndexType portNum, const Fsw::Mode &newMode,
                                  const Fsw::Mode &previousMode) {
  const bool enabled = (newMode != Fsw::Mode::SAFE);
  if (this->m_enabled && !enabled) {
    this->log_WARNING_LO_LostLock();
  }
  this->m_enabled = enabled;
}

void StarTracker ::pingIn_handler(FwIndexType portNum, U32 key) {
  this->pingOut_out(0, key);
}

void StarTracker ::schedIn_handler(FwIndexType portNum, U32 context) {
  this->m_ticks++;
  if (this->m_enabled) {
    const F64 yaw = static_cast<F64>(this->m_ticks) * 0.1 * 0.0011;
    this->attitudeOut_out(0, std::cos(yaw / 2.0), 0.0, 0.0, std::sin(yaw / 2.0), true);
  }
  if (this->m_ticks % 10 == 0) {
    this->tlmWrite_StarsTracked(this->m_enabled ? static_cast<U8>(9 + (this->m_ticks / 10) % 5) : 0);
  }
}

// ----------------------------------------------------------------------
// Handler implementations for commands
// ----------------------------------------------------------------------

void StarTracker ::CAPTURE_DIAGNOSTIC_cmdHandler(FwOpcodeType opCode,
                                                 U32 cmdSeq) {
  this->cmdResponse_out(opCode, cmdSeq, Fw::CmdResponse::OK);
}

} // namespace Gnc
