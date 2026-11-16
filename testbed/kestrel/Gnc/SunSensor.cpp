// ======================================================================
// \title  SunSensor.cpp
// \brief  cpp file for SunSensor component implementation class
// ======================================================================

#include "Gnc/SunSensor.hpp"

#include <cmath>

namespace Gnc {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

SunSensor ::SunSensor(const char *const compName)
    : SunSensorComponentBase(compName) {}

SunSensor ::~SunSensor() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void SunSensor ::schedIn_handler(FwIndexType portNum, U32 context) {
  this->m_ticks++;
  const F64 a = static_cast<F64>(this->m_ticks) * 0.1 * 2.0 * 3.141592653589793 / 5677.0;
  this->sunOut_out(0, std::cos(a), std::sin(a), 0.1);
}

} // namespace Gnc
