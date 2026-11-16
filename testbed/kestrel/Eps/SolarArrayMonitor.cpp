// ======================================================================
// \title  SolarArrayMonitor.cpp
// \brief  cpp file for SolarArrayMonitor component implementation class
// ======================================================================

#include "Eps/SolarArrayMonitor.hpp"

#include <cmath>

namespace Eps {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

SolarArrayMonitor ::SolarArrayMonitor(const char *const compName)
    : SolarArrayMonitorComponentBase(compName) {}

SolarArrayMonitor ::~SolarArrayMonitor() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void SolarArrayMonitor ::schedIn_handler(FwIndexType portNum, U32 context) {
  this->m_ticks++;
  const bool sunlit = (this->m_ticks % 5677) < 3520;
  this->arrayOut_out(0, sunlit ? 16.4f : 0.3f, sunlit ? 2.6f : 0.0f);
}

} // namespace Eps
