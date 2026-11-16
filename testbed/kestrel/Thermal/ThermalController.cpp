// ======================================================================
// \title  ThermalController.cpp
// \brief  cpp file for ThermalController component implementation class
// ======================================================================

#include "Thermal/ThermalController.hpp"

#include <cmath>

namespace Thermal {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

ThermalController ::ThermalController(const char *const compName)
    : ThermalControllerComponentBase(compName) {}

ThermalController ::~ThermalController() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void ThermalController ::modeIn_handler(FwIndexType portNum,
                                        const Fsw::Mode &newMode,
                                        const Fsw::Mode &previousMode) {
}

void ThermalController ::pingIn_handler(FwIndexType portNum, U32 key) {
  this->pingOut_out(0, key);
}

void ThermalController ::powerStateIn_handler(FwIndexType portNum,
                                              F32 stateOfCharge, F32 marginW,
                                              bool inEclipse) {
  this->m_inhibit = stateOfCharge < 0.2f;
}

void ThermalController ::schedIn_handler(FwIndexType portNum, U32 context) {
  Fw::ParamValid valid;
  const F32 setPoint[4] = {this->paramGet_BATTERY_SETPOINT_C(valid), 5.0f, 0.0f, 2.0f};
  bool anyOn = false;
  for (FwIndexType i = 0; i < 4; i++) {
    if (!this->m_override[i]) {
      // Bang-bang with one degree of hysteresis either side of the set point
      if (this->m_degC[i] < setPoint[i] - 1.0f) {
        this->m_heater[i] = !this->m_inhibit;
      } else if (this->m_degC[i] > setPoint[i] + 1.0f) {
        this->m_heater[i] = false;
      }
    }
    anyOn = anyOn || this->m_heater[i];
    if (this->isConnected_heaterOut_OutputPort(i)) {
      this->heaterOut_out(i, this->m_heater[i]);
    }
    const bool hot = this->m_degC[i] > 45.0f;
    if (hot && !this->m_hot[i]) {
      this->log_WARNING_HI_OverTemperature(static_cast<Thermal::Zone::T>(i), this->m_degC[i]);
      this->faultOut_out(0, 0x3200U + static_cast<U32>(i), Fsw::FaultSeverity::DEGRADED);
    }
    this->m_hot[i] = hot;
  }
  if (anyOn != this->m_railOn) {
    this->m_railOn = anyOn;
    this->switchRequestOut_out(0, Eps::Channel::HEATERS, anyOn);
  }
}

void ThermalController ::temperatureIn_handler(FwIndexType portNum,
                                               const Thermal::Zone &zone,
                                               F32 degC) {
  this->m_degC[zone.e] = degC;
}

// ----------------------------------------------------------------------
// Handler implementations for commands
// ----------------------------------------------------------------------

void ThermalController ::SET_HEATER_cmdHandler(FwOpcodeType opCode, U32 cmdSeq,
                                               const Thermal::Zone &zone,
                                               bool enabled) {
  this->m_override[zone.e] = true;
  this->m_heater[zone.e] = enabled;
  this->cmdResponse_out(opCode, cmdSeq, Fw::CmdResponse::OK);
}

} // namespace Thermal
