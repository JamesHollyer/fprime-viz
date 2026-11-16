// ======================================================================
// \title  OrbitPropagator.cpp
// \brief  cpp file for OrbitPropagator component implementation class
// ======================================================================

#include "Gnc/OrbitPropagator.hpp"

#include <cmath>

namespace Gnc {

// ----------------------------------------------------------------------
// Component construction and destruction
// ----------------------------------------------------------------------

OrbitPropagator ::OrbitPropagator(const char *const compName)
    : OrbitPropagatorComponentBase(compName) {}

OrbitPropagator ::~OrbitPropagator() {}

// ----------------------------------------------------------------------
// Handler implementations for typed input ports
// ----------------------------------------------------------------------

void OrbitPropagator ::fixIn_handler(FwIndexType portNum, F64 posX, F64 posY,
                                     F64 posZ, F64 velX, F64 velY, F64 velZ,
                                     U8 numSats) {
  this->m_angle = std::atan2(posY, posX);
}

void OrbitPropagator ::pingIn_handler(FwIndexType portNum, U32 key) {
  this->pingOut_out(0, key);
}

void OrbitPropagator ::schedIn_handler(FwIndexType portNum, U32 context) {
  while (this->doDispatch() == Fw::QueuedComponentBase::MSG_DISPATCH_OK) {
  }
  const F64 r = 6878.0;
  const F64 w = 2.0 * 3.141592653589793 / 5677.0;
  this->m_angle += w * 0.1;
  const F64 a = this->m_angle;
  // In shadow for roughly 38% of the orbit, on the far side from the sun
  const bool inEclipse = std::cos(a) < -0.37;
  for (FwIndexType i = 0; i < this->getNum_orbitOut_OutputPorts(); i++) {
    if (this->isConnected_orbitOut_OutputPort(i)) {
      this->orbitOut_out(i, r * std::cos(a), r * std::sin(a), 0.0, -r * w * std::sin(a), r * w * std::cos(a), 0.0, inEclipse);
    }
  }
}

// ----------------------------------------------------------------------
// Handler implementations for commands
// ----------------------------------------------------------------------

void OrbitPropagator ::LOAD_TLE_cmdHandler(FwOpcodeType opCode, U32 cmdSeq,
                                           const Fw::CmdStringArg &line1,
                                           const Fw::CmdStringArg &line2) {
  this->cmdResponse_out(opCode, cmdSeq, Fw::CmdResponse::OK);
}

} // namespace Gnc
