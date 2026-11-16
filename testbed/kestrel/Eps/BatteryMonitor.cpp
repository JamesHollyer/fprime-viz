// ======================================================================
// \title  BatteryMonitor.cpp
// \brief  cpp file for BatteryMonitor component implementation class
// ======================================================================

#include "Eps/BatteryMonitor.hpp"

#include <cmath>

namespace Eps {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

BatteryMonitor ::BatteryMonitor(const char *const compName)
    : BatteryMonitorComponentBase(compName) {}

BatteryMonitor ::~BatteryMonitor() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void BatteryMonitor ::schedIn_handler(FwIndexType portNum, U32 context) {
  this->m_ticks++;
  // Simulated battery: charges in sunlight (62% of a 5677 s orbit), discharges in eclipse
  const bool sunlit = (this->m_ticks % 5677) < 3520;
  const F32 currentA = sunlit ? 1.1f : -1.9f;
  this->m_soc += currentA * 0.00008f;
  this->m_soc = std::fmin(1.0f, std::fmax(0.0f, this->m_soc));
  const F32 volts = 6.2f + 2.1f * this->m_soc;
  this->batteryOut_out(0, volts, currentA, this->m_soc);
  this->tlmWrite_StateOfCharge(this->m_soc);
  const bool low = volts < 6.6f;
  if (low && !this->m_low) {
    this->log_WARNING_HI_VoltageLow(volts);
    this->faultOut_out(0, 0x2101, Fsw::FaultSeverity::CRITICAL);
  }
  this->m_low = low;
}

} // namespace Eps
