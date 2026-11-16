// ======================================================================
// \title  Magnetometer.cpp
// \brief  cpp file for Magnetometer component implementation class
// ======================================================================

#include "Gnc/Magnetometer.hpp"

#include <cmath>

namespace Gnc {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

Magnetometer ::Magnetometer(const char *const compName)
    : MagnetometerComponentBase(compName) {}

Magnetometer ::~Magnetometer() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void Magnetometer ::schedIn_handler(FwIndexType portNum, U32 context) {
  this->m_ticks++;
  // Simulated field in microtesla, rotating once per orbit
  const F64 a = static_cast<F64>(this->m_ticks) * 0.1 * 2.0 * 3.141592653589793 / 5677.0;
  const F64 x = 30.0 * std::cos(a);
  const F64 y = 12.0 * std::sin(a);
  const F64 z = -25.0 * std::sin(a);
  for (FwIndexType i = 0; i < this->getNum_fieldOut_OutputPorts(); i++) {
    if (this->isConnected_fieldOut_OutputPort(i)) {
      this->fieldOut_out(i, x, y, z);
    }
  }
}

} // namespace Gnc
