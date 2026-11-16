// ======================================================================
// \title  ReactionWheel.cpp
// \brief  cpp file for ReactionWheel component implementation class
// ======================================================================

#include "Gnc/ReactionWheel.hpp"

#include <cmath>

namespace Gnc {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

ReactionWheel ::ReactionWheel(const char *const compName)
    : ReactionWheelComponentBase(compName) {}

ReactionWheel ::~ReactionWheel() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void ReactionWheel ::torqueIn_handler(FwIndexType portNum, F32 torqueNm) {
  this->m_ticks++;
  this->m_rpm += torqueNm * 4000.0f;
  this->speedOut_out(0, this->m_rpm);
  if (this->m_ticks % 10 == 0) {
    this->tlmWrite_SpeedRpm(this->m_rpm);
  }
  const bool saturated = std::fabs(this->m_rpm) > 6000.0f;
  if (saturated && !this->m_saturated) {
    this->log_WARNING_HI_Saturated();
    this->faultOut_out(0, 0x3100, Fsw::FaultSeverity::DEGRADED);
  }
  this->m_saturated = saturated;
}

} // namespace Gnc
