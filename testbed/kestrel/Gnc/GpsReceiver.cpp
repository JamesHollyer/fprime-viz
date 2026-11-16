// ======================================================================
// \title  GpsReceiver.cpp
// \brief  cpp file for GpsReceiver component implementation class
// ======================================================================

#include "Gnc/GpsReceiver.hpp"

#include <cmath>

namespace Gnc {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

GpsReceiver ::GpsReceiver(const char *const compName)
    : GpsReceiverComponentBase(compName) {}

GpsReceiver ::~GpsReceiver() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void GpsReceiver ::pingIn_handler(FwIndexType portNum, U32 key) {
  this->pingOut_out(0, key);
}

void GpsReceiver ::schedIn_handler(FwIndexType portNum, U32 context) {
  this->m_ticks++;
  if (this->m_ticks % 10 != 0) {
    return;
  }
  // Simulated fix: circular 500 km orbit, positions in km and velocities in km/s
  const F64 r = 6878.0;
  const F64 w = 2.0 * 3.141592653589793 / 5677.0;
  const F64 a = w * static_cast<F64>(this->m_ticks) * 0.1;
  this->fixOut_out(0, r * std::cos(a), r * std::sin(a), 0.0, -r * w * std::sin(a), r * w * std::cos(a), 0.0, 9);
}

} // namespace Gnc
