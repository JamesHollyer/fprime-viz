// ======================================================================
// \title  Heater.cpp
// \brief  cpp file for Heater component implementation class
// ======================================================================

#include "Thermal/Heater.hpp"

#include <cmath>

namespace Thermal {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

Heater ::Heater(const char *const compName) : HeaterComponentBase(compName) {}

Heater ::~Heater() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void Heater ::heaterIn_handler(FwIndexType portNum, bool enabled) {
  this->m_total++;
  if (enabled) {
    this->m_on++;
  }
  (void)this->gpioOut_out(0, enabled ? Fw::Logic::HIGH : Fw::Logic::LOW);
  this->tlmWrite_DutyCycle(static_cast<F32>(this->m_on) / static_cast<F32>(this->m_total));
}

} // namespace Thermal
