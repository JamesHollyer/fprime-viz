// ======================================================================
// \title  LinkManager.cpp
// \brief  cpp file for LinkManager component implementation class
// ======================================================================

#include "Comms/LinkManager.hpp"

#include <cmath>

namespace Comms {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

LinkManager ::LinkManager(const char *const compName)
    : LinkManagerComponentBase(compName) {}

LinkManager ::~LinkManager() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void LinkManager ::attitudeIn_handler(FwIndexType portNum, F64 q0, F64 q1,
                                      F64 q2, F64 q3, F32 rateX, F32 rateY,
                                      F32 rateZ, bool converged) {
}

void LinkManager ::linkStatusIn_handler(FwIndexType portNum, bool locked,
                                        F32 rssiDbm) {
  if (locked && !this->m_locked) {
    this->log_ACTIVITY_HI_ContactStarted();
  }
  this->m_locked = locked;
}

void LinkManager ::modeIn_handler(FwIndexType portNum, const Fsw::Mode &newMode,
                                  const Fsw::Mode &previousMode) {
  this->switchRequestOut_out(1, Eps::Channel::XBAND, newMode == Fsw::Mode::DOWNLINK);
}

void LinkManager ::pingIn_handler(FwIndexType portNum, U32 key) {
  this->pingOut_out(0, key);
}

void LinkManager ::powerStateIn_handler(FwIndexType portNum, F32 stateOfCharge,
                                        F32 marginW, bool inEclipse) {
}

void LinkManager ::schedIn_handler(FwIndexType portNum, U32 context) {
  if (!this->m_started) {
    this->m_started = true;
    this->switchRequestOut_out(0, Eps::Channel::SBAND, true);
  }
  if (this->m_locked) {
    this->m_sinceContact = 0;
  } else {
    this->m_sinceContact++;
    if (this->m_sinceContact % 600 == 0) {
      this->log_WARNING_HI_ContactTimeout(this->m_sinceContact);
    }
  }
  this->tlmWrite_SecondsSinceContact(this->m_sinceContact);
}

} // namespace Comms
