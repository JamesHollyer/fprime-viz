// ======================================================================
// \title  PowerManager.cpp
// \brief  cpp file for PowerManager component implementation class
// ======================================================================

#include "Eps/PowerManager.hpp"

#include <cmath>

namespace Eps {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

PowerManager ::PowerManager(const char *const compName)
    : PowerManagerComponentBase(compName) {}

PowerManager ::~PowerManager() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void PowerManager ::arrayIn_handler(FwIndexType portNum, F32 voltage,
                                    F32 currentA) {
  this->m_arrayW = voltage * currentA;
}

void PowerManager ::batteryIn_handler(FwIndexType portNum, F32 voltage,
                                      F32 currentA, F32 stateOfCharge) {
  this->m_soc = stateOfCharge;
}

void PowerManager ::orbitIn_handler(FwIndexType portNum, F64 posX, F64 posY,
                                    F64 posZ, F64 velX, F64 velY, F64 velZ,
                                    bool inEclipse) {
  this->m_inEclipse = inEclipse;
}

void PowerManager ::pingIn_handler(FwIndexType portNum, U32 key) {
  this->pingOut_out(0, key);
}

void PowerManager ::schedIn_handler(FwIndexType portNum, U32 context) {
  const F32 marginW = this->m_arrayW - this->m_loadW;
  for (FwIndexType i = 0; i < this->getNum_powerStateOut_OutputPorts(); i++) {
    if (this->isConnected_powerStateOut_OutputPort(i)) {
      this->powerStateOut_out(i, this->m_soc, marginW, this->m_inEclipse);
    }
  }
  this->tlmWrite_MarginW(marginW);
  Fw::ParamValid valid;
  const F32 threshold = this->paramGet_SHED_THRESHOLD(valid);
  if (this->m_soc < threshold && !this->m_shed) {
    this->m_shed = true;
    this->log_WARNING_HI_LoadShed(Eps::Channel::PAYLOAD);
    this->switchOut_out(0, Eps::Channel::PAYLOAD, false);
  } else if (this->m_soc > threshold + 0.1f) {
    this->m_shed = false;
  }
  if (this->m_soc < 0.15f && !this->m_safeRequested) {
    this->m_safeRequested = true;
    this->modeRequestOut_out(0, Fsw::Mode::SAFE, 0x2100);
  } else if (this->m_soc > 0.3f) {
    this->m_safeRequested = false;
  }
}

void PowerManager ::switchRequestIn_handler(FwIndexType portNum,
                                            const Eps::Channel &channel,
                                            bool enabled) {
  // Refuse to switch loads on while shedding
  if (enabled && this->m_shed) {
    return;
  }
  this->m_loadW += enabled ? 6.0f : -6.0f;
  this->m_loadW = std::fmax(14.0f, this->m_loadW);
  this->switchOut_out(0, channel, enabled);
}

} // namespace Eps
