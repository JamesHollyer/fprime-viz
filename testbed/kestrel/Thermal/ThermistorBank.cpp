// ======================================================================
// \title  ThermistorBank.cpp
// \brief  cpp file for ThermistorBank component implementation class
// ======================================================================

#include "Thermal/ThermistorBank.hpp"

#include <cmath>

namespace Thermal {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

ThermistorBank ::ThermistorBank(const char *const compName)
    : ThermistorBankComponentBase(compName) {}

ThermistorBank ::~ThermistorBank() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void ThermistorBank ::schedIn_handler(FwIndexType portNum, U32 context) {
  this->m_ticks++;
  // Simulated zone temperatures: a slow swing over the orbit around each zone's mean
  const F32 phase = static_cast<F32>(this->m_ticks) * 2.0f * 3.1415927f / 600.0f;
  const F32 mean[4] = {6.0f, 12.0f, 24.0f, 3.0f};
  const F32 swing[4] = {3.5f, 8.0f, 4.0f, 5.0f};
  F32 degC[4];
  for (FwIndexType i = 0; i < 4; i++) {
    degC[i] = mean[i] + swing[i] * std::sin(phase + static_cast<F32>(i));
    if (i < this->getNum_temperatureOut_OutputPorts() && this->isConnected_temperatureOut_OutputPort(i)) {
      this->temperatureOut_out(i, static_cast<Thermal::Zone::T>(i), degC[i]);
    }
  }
  this->tlmWrite_BatteryTempC(degC[0]);
  this->tlmWrite_PayloadTempC(degC[1]);
}

} // namespace Thermal
